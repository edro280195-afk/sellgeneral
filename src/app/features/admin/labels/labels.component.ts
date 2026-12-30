import { CommonModule, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
    AvailableLabelPackageDto,
    LabelPrintJobDto,
    LabelTemplateSummaryDto
} from '../../../core/models';
import { ApiService } from '../../../core/services/api.service';
import { ToastService } from '../../../core/services/toast.service';
import { ThemeService } from '../../../core/services/theme.service';
import {
    OutputRotation,
    PaperMode,
    computeSheetGrid,
    getSampleData
} from '../../../core/services/labels/label-presets.util';
import { ThermalProtocol } from '../../../core/services/labels/label-thermal-encoder';
import {
    UniversalLabelPrinterService,
    UniversalOutputAction
} from '../../../core/services/labels/universal-label-printer.service';
import { LabelStudioComponent } from './label-studio.component';

type LabelsTab = 'queue' | 'studio' | 'printer';

@Component({
    selector: 'app-labels',
    standalone: true,
    imports: [CommonModule, DatePipe, FormsModule, LabelStudioComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './labels.component.html',
    styleUrl: './labels.component.css'
})
export class LabelsComponent implements OnInit {
    private readonly api = inject(ApiService);
    private readonly toast = inject(ToastService);
    private readonly theme = inject(ThemeService);
    readonly printer = inject(UniversalLabelPrinterService);

    readonly activeTab = signal<LabelsTab>('queue');

    // Cola de bolsas
    readonly packages = signal<AvailableLabelPackageDto[]>([]);
    readonly selected = signal<Set<string>>(new Set());
    readonly loadingPackages = signal(true);
    readonly searchQuery = signal('');
    readonly statusFilter = signal<'ALL' | 'Packed' | 'Loaded'>('ALL');
    readonly copies = signal(1);
    readonly busyAction = signal<string | null>(null);

    // Plantillas disponibles para bolsas
    readonly orderTemplates = signal<LabelTemplateSummaryDto[]>([]);
    readonly selectedTemplateId = signal<string>('');
    readonly recentJobs = signal<LabelPrintJobDto[]>([]);
    readonly showHistory = signal(false);

    // Vista previa de calibración
    readonly calibrationPreviewUrl = signal<string | null>(null);
    readonly loadingCalibrationPreview = signal(false);

    readonly filteredPackages = computed(() => {
        const q = this.searchQuery().trim().toLowerCase();
        const st = this.statusFilter();
        return this.packages().filter(p => {
            if (st !== 'ALL' && p.status !== st) return false;
            if (!q) return true;
            return (
                p.clientName.toLowerCase().includes(q) ||
                String(p.orderId).includes(q)
            );
        });
    });

    readonly allFilteredSelected = computed(() => {
        const list = this.filteredPackages();
        const sel = this.selected();
        return list.length > 0 && list.every(item => sel.has(item.id));
    });

    readonly activeTemplate = computed<LabelTemplateSummaryDto | null>(() => {
        const id = this.selectedTemplateId();
        const list = this.orderTemplates();
        return list.find(t => t.id === id) ?? list[0] ?? null;
    });

    readonly sheetEstimate = computed(() => {
        const tpl = this.activeTemplate();
        const widthMm = tpl?.widthMm ?? 101.6;
        const heightMm = tpl?.heightMm ?? 152.4;
        const settings = this.printer.settings();
        const totalLabels = Math.max(1, this.selected().size) * Math.max(1, this.copies());

        if (settings.paperMode === 'roll') {
            return {
                mode: 'roll' as const,
                summary: `${totalLabels} ${totalLabels === 1 ? 'etiqueta' : 'etiquetas'} en rollo (${widthMm} × ${heightMm} mm)`,
                perPage: 1,
                pages: totalLabels,
                cols: 1,
                rows: 1
            };
        }

        const grid = computeSheetGrid(
            widthMm,
            heightMm,
            settings.paperMode,
            settings.sheetMarginMm,
            settings.sheetGapMm,
            settings.autoRotateOnSheet
        );
        const pages = Math.ceil(totalLabels / grid.perPage);
        const sheetName = settings.paperMode === 'letter' ? 'Carta' : 'A4';
        return {
            mode: settings.paperMode,
            summary: `${totalLabels} ${totalLabels === 1 ? 'etiqueta' : 'etiquetas'} → ${pages} ${pages === 1 ? 'hoja' : 'hojas'} ${sheetName} (${grid.cols}×${grid.rows} = ${grid.perPage}/hoja)`,
            perPage: grid.perPage,
            pages,
            cols: grid.cols,
            rows: grid.rows
        };
    });

    readonly supportsWebBluetooth = this.printer.supportsWebBluetooth();

    ngOnInit(): void {
        this.loadPackages();
        this.loadTemplates();
        this.loadRecentJobs();
    }

    loadPackages(): void {
        this.loadingPackages.set(true);
        this.api.getAvailableLabelPackages(100).subscribe({
            next: list => {
                this.packages.set(list);
                this.loadingPackages.set(false);
            },
            error: () => {
                this.loadingPackages.set(false);
                this.toast.error('No pudimos cargar las bolsas pendientes.');
            }
        });
    }

    async loadTemplates(): Promise<void> {
        try {
            let list = await firstValueFrom(this.api.getLabelTemplates('OrderPackage'));
            if (!list.length) {
                // Aseguramos la plantilla inicial de la tienda para que siempre exista al menos una
                await firstValueFrom(this.api.getOrderLabelTemplate('Shipping4x6'));
                list = await firstValueFrom(this.api.getLabelTemplates('OrderPackage'));
            }
            const published = list.filter(t => !!t.publishedVersionId);
            this.orderTemplates.set(published.length ? published : list);
            const current = this.selectedTemplateId();
            if (!current || !list.some(t => t.id === current)) {
                const def = list.find(t => t.isDefault) ?? list[0];
                this.selectedTemplateId.set(def?.id ?? '');
            }
        } catch {
            // fallback silencioso
        }
    }

    loadRecentJobs(): void {
        this.api.getRecentLabelPrintJobs(12).subscribe({
            next: jobs => this.recentJobs.set(jobs),
            error: () => this.recentJobs.set([])
        });
    }

    toggle(id: string): void {
        this.selected.update(curr => {
            const next = new Set(curr);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    toggleAllFiltered(): void {
        const list = this.filteredPackages();
        const all = this.allFilteredSelected();
        this.selected.update(curr => {
            const next = new Set(curr);
            for (const item of list) {
                if (all) next.delete(item.id);
                else next.add(item.id);
            }
            return next;
        });
    }

    selectOrderBags(orderId: number, event: Event): void {
        event.stopPropagation();
        const ids = this.packages().filter(p => p.orderId === orderId).map(p => p.id);
        this.selected.update(curr => {
            const next = new Set(curr);
            const allSelected = ids.every(id => next.has(id));
            for (const id of ids) {
                if (allSelected) next.delete(id);
                else next.add(id);
            }
            return next;
        });
    }

    setPaperMode(paperMode: PaperMode): void {
        this.printer.updateSettings({ paperMode });
    }

    setColorMode(colorMode: 'thermal' | 'color'): void {
        this.printer.updateSettings({ colorMode });
    }

    setDpi(dpi: 203 | 300): void {
        this.printer.updateSettings({ dpi });
    }

    setRotation(rotation: OutputRotation): void {
        this.printer.updateSettings({ rotation });
    }

    async executeOutput(action: UniversalOutputAction): Promise<void> {
        const packageIds = [...this.selected()];
        if (!packageIds.length || this.busyAction()) return;

        const tpl = this.activeTemplate();
        const copies = Math.max(1, Math.min(100, Number(this.copies()) || 1));
        const outputType = this.mapOutputEnum(action);

        this.busyAction.set(action);
        try {
            const job = await firstValueFrom(
                this.api.createLabelPrintJob({
                    packageIds,
                    mediaSize: tpl?.mediaSize ?? 'Shipping4x6',
                    copies,
                    output: outputType,
                    templateId: tpl?.id
                })
            );

            await this.dispatchRenderedJob(job, action);

            await firstValueFrom(
                this.api.updateLabelPrintJobStatus(job.id, {
                    status: 'SentToSystem',
                    output: outputType
                })
            ).catch(() => undefined);

            this.loadRecentJobs();
            if (action === 'print') {
                this.toast.success(`Listo: ${packageIds.length} ${packageIds.length === 1 ? 'bolsa enviada' : 'bolsas enviadas'} a impresión 🖨️`);
            } else if (action === 'pdf') {
                this.toast.success('PDF multipágina generado a medida exacta 📄');
            } else if (action === 'share-pdf' || action === 'share-png') {
                this.toast.success('Archivo preparado para la app de tu impresora 📲');
            } else if (action === 'png') {
                this.toast.success('Imágenes PNG descargadas 🖼️');
            } else {
                this.toast.success(`Archivo térmico .${action.toUpperCase()} listo ⚡`);
            }
        } catch (err: unknown) {
            const msg =
                (err as { error?: { message?: string } })?.error?.message ||
                (err instanceof Error ? err.message : 'No pudimos preparar las etiquetas.');
            this.toast.error(msg);
        } finally {
            this.busyAction.set(null);
        }
    }

    async sendQueueViaWebBluetooth(protocol: ThermalProtocol): Promise<void> {
        const packageIds = [...this.selected()];
        if (!packageIds.length || this.busyAction()) return;

        const tpl = this.activeTemplate();
        const copies = Math.max(1, Math.min(100, Number(this.copies()) || 1));

        this.busyAction.set('ble');
        try {
            const job = await firstValueFrom(
                this.api.createLabelPrintJob({
                    packageIds,
                    mediaSize: tpl?.mediaSize ?? 'Shipping4x6',
                    copies,
                    output: 'BluetoothDirect',
                    templateId: tpl?.id
                })
            );
            const { labelCanvases, design } = await this.printer.renderOrderPrintJob(job, {
                ...this.printer.settings(),
                colorMode: 'thermal'
            });
            await this.printer.sendViaWebBluetooth(
                labelCanvases,
                design.canvas.widthMm,
                design.canvas.heightMm,
                protocol,
                copies
            );
            await firstValueFrom(
                this.api.updateLabelPrintJobStatus(job.id, { status: 'SentToSystem', output: 'BluetoothDirect' })
            ).catch(() => undefined);
            this.loadRecentJobs();
            this.toast.success('Etiquetas enviadas directo por Bluetooth 🖨️');
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'No pudimos enviar por Bluetooth.';
            this.toast.error(msg);
        } finally {
            this.busyAction.set(null);
        }
    }

    async reprintJob(job: LabelPrintJobDto, action: 'print' | 'pdf' | 'share-pdf'): Promise<void> {
        if (this.busyAction()) return;
        this.busyAction.set(`reprint-${job.id}`);
        try {
            await this.dispatchRenderedJob(job, action);
            this.toast.success(action === 'pdf' ? 'PDF reimpreso 📄' : 'Reimpresión preparada 🖨️');
        } catch (err) {
            this.toast.error(err instanceof Error ? err.message : 'No pudimos reimprimir este trabajo.');
        } finally {
            this.busyAction.set(null);
        }
    }

    async runCalibrationTest(action: 'print' | 'pdf' | 'share-pdf' | 'preview'): Promise<void> {
        if (this.busyAction()) return;
        const tplSummary = this.activeTemplate();
        this.busyAction.set(`cal-${action}`);
        this.loadingCalibrationPreview.set(action === 'preview');
        try {
            const full = tplSummary
                ? await firstValueFrom(this.api.getLabelTemplateById(tplSummary.id))
                : await firstValueFrom(this.api.getOrderLabelTemplate('Shipping4x6'));
            const design = this.printer.parseDesign(full.publishedVersion?.designJson ?? full.draftVersion.designJson);
            const assets = await firstValueFrom(this.api.getLabelAssets()).catch(() => []);
            const settings = this.printer.settings();

            const canvas = await this.printer.renderDesign(design, {
                data: getSampleData('OrderPackage', this.theme.name()),
                assetUrls: new Map(assets.map(a => [a.id, a.url])),
                dpi: settings.dpi,
                colorMode: settings.colorMode,
                calibrationFrame: true
            });

            // Para hojas Carta/A4 mostramos 4 etiquetas de muestra para apreciar las guías de corte
            const sampleCount = settings.paperMode === 'roll' ? 1 : Math.min(4, this.sheetEstimate().perPage);
            const batch = Array.from({ length: sampleCount }, () => canvas);
            const pages = this.printer.buildPrintablePages(batch, design.canvas.widthMm, design.canvas.heightMm, 1, settings);

            if (action === 'preview') {
                this.calibrationPreviewUrl.set(pages[0]?.canvas.toDataURL('image/png') ?? null);
            } else if (action === 'print') {
                await this.printer.printPages(pages, 'Prueba de calibración · Nenis App');
                this.toast.success('Prueba enviada a tu impresora 🧪');
            } else if (action === 'pdf') {
                this.printer.downloadPdf(pages, 'prueba-calibracion-etiqueta');
                this.toast.success('PDF de calibración descargado 📄');
            } else {
                await this.printer.sharePages(pages, 'prueba-calibracion-etiqueta', 'pdf');
                this.toast.success('PDF de calibración listo para compartir 📲');
            }
        } catch (err) {
            this.toast.error(err instanceof Error ? err.message : 'No pudimos generar la prueba de calibración.');
        } finally {
            this.busyAction.set(null);
            this.loadingCalibrationPreview.set(false);
        }
    }

    private async dispatchRenderedJob(job: LabelPrintJobDto, action: UniversalOutputAction): Promise<void> {
        const settings = this.printer.settings();
        const { labelCanvases, pages, design } = await this.printer.renderOrderPrintJob(job, settings);
        const title = `Etiquetas-${job.items.length}-bolsas`;

        switch (action) {
            case 'print':
                await this.printer.printPages(pages, title);
                break;
            case 'pdf':
                this.printer.downloadPdf(pages, title);
                break;
            case 'share-pdf':
                await this.printer.sharePages(pages, title, 'pdf');
                break;
            case 'share-png':
                await this.printer.sharePages(pages, title, 'png');
                break;
            case 'png':
                await this.printer.downloadPngPages(pages, title);
                break;
            case 'tspl':
            case 'zpl':
            case 'escpos':
                this.printer.downloadThermalRaw(
                    labelCanvases,
                    design.canvas.widthMm,
                    design.canvas.heightMm,
                    action,
                    title,
                    job.copies
                );
                break;
        }
    }

    private mapOutputEnum(action: UniversalOutputAction): string {
        if (action === 'pdf') return 'PdfExport';
        if (action === 'share-pdf' || action === 'share-png') return 'Share';
        if (action === 'tspl' || action === 'zpl' || action === 'escpos') return 'PdfExport';
        return 'SystemPrint';
    }
}
