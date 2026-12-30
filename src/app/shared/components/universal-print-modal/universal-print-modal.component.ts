import { CommonModule } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    OnInit,
    computed,
    inject,
    input,
    output,
    signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
    InventoryLabelPrintDto,
    LabelPrintJobDto,
    LabelTemplateKind,
    LabelTemplateSummaryDto
} from '../../../core/models';
import { ApiService } from '../../../core/services/api.service';
import { ToastService } from '../../../core/services/toast.service';
import {
    PaperMode,
    computeSheetGrid
} from '../../../core/services/labels/label-presets.util';
import {
    PrintablePage,
    UniversalLabelPrinterService,
    UniversalOutputAction
} from '../../../core/services/labels/universal-label-printer.service';

@Component({
    selector: 'app-universal-print-modal',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="up-mask" (click)="closed.emit()" role="dialog" aria-modal="true" aria-labelledby="up-title">
            <div class="up-card" (click)="$event.stopPropagation()">
                <header class="up-head">
                    <div>
                        <span class="up-kicker">IMPRESIÓN UNIVERSAL</span>
                        <h3 id="up-title">{{ title() }}</h3>
                    </div>
                    <button type="button" class="up-close" (click)="closed.emit()" aria-label="Cerrar">✕</button>
                </header>

                <div class="up-body">
                    <div class="up-controls">
                        <label class="up-fld">
                            <div class="up-fld-row">
                                <span>Plantilla y medida</span>
                                <a routerLink="/admin/labels" (click)="closed.emit()">🎨 Editar diseños</a>
                            </div>
                            <select [ngModel]="selectedTemplateId()" (ngModelChange)="onTemplateChange($event)">
                                @for (t of templates(); track t.id) {
                                    <option [value]="t.id">
                                        {{ t.isDefault ? '⭐ ' : '' }}{{ t.name }} ({{ t.widthMm }} × {{ t.heightMm }} mm)
                                    </option>
                                }
                            </select>
                        </label>

                        <div class="up-fld">
                            <span>Papel / Impresora</span>
                            <div class="up-seg3">
                                <button type="button" [class.on]="printer.settings().paperMode === 'roll'" (click)="setPaperMode('roll')">🎞️ Rollo</button>
                                <button type="button" [class.on]="printer.settings().paperMode === 'letter'" (click)="setPaperMode('letter')">📄 Carta</button>
                                <button type="button" [class.on]="printer.settings().paperMode === 'a4'" (click)="setPaperMode('a4')">📄 A4</button>
                            </div>
                        </div>

                        <div class="up-two">
                            <div class="up-fld">
                                <span>Estilo</span>
                                <div class="up-seg2">
                                    <button type="button" [class.on]="printer.settings().colorMode === 'thermal'" (click)="setColorMode('thermal')">🖤 B/N</button>
                                    <button type="button" [class.on]="printer.settings().colorMode === 'color'" (click)="setColorMode('color')">🎨 Color</button>
                                </div>
                            </div>
                            <label class="up-fld">
                                <span>Copias</span>
                                <input type="number" min="1" max="100" [ngModel]="copies()" (ngModelChange)="copies.set(+$event || 1)" />
                            </label>
                        </div>

                        <p class="up-meta">{{ layoutSummary() }}</p>
                    </div>

                    <div class="up-preview">
                        @if (loadingPreview()) {
                            <span class="up-loading">Renderizando vista previa… ✨</span>
                        } @else if (previewUrl(); as img) {
                            <img [src]="img" alt="Vista previa real de etiqueta" />
                        } @else {
                            <span class="up-loading">Toca un botón abajo para generar tus etiquetas.</span>
                        }
                    </div>
                </div>

                <footer class="up-foot">
                    <button type="button" class="up-btn pri full" [disabled]="!!busyAction() || loadingTemplates()" (click)="runAction('print')">
                        {{ busyAction() === 'print' ? 'Preparando impresión…' : '🖨️ Imprimir ahora' }}
                    </button>
                    <div class="up-foot-grid">
                        <button type="button" class="up-btn sec" [disabled]="!!busyAction() || loadingTemplates()" (click)="runAction('pdf')">
                            {{ busyAction() === 'pdf' ? 'Creando PDF…' : '📄 Descargar PDF' }}
                        </button>
                        <button type="button" class="up-btn sec" [disabled]="!!busyAction() || loadingTemplates()" (click)="runAction('share-pdf')">
                            📲 App impresora
                        </button>
                        <button type="button" class="up-btn ghost" [disabled]="!!busyAction() || loadingTemplates()" (click)="runAction('share-png')">
                            📲 Enviar PNG
                        </button>
                        <button type="button" class="up-btn ghost" [disabled]="!!busyAction() || loadingTemplates()" (click)="runAction('png')">
                            🖼️ Bajar PNG
                        </button>
                    </div>
                </footer>
            </div>
        </div>
    `,
    styles: [`
        .up-mask { position: fixed; inset: 0; z-index: 160; background: rgba(52, 10, 34, 0.58); backdrop-filter: blur(4px); display: grid; place-items: center; padding: 14px; }
        .up-card { width: min(680px, 100%); max-height: 92dvh; display: flex; flex-direction: column; border-radius: 24px; background: #fff; border: 2px solid #f6d5e6; box-shadow: 0 24px 60px rgba(58, 10, 36, 0.36); overflow: hidden; }
        .up-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 14px 18px; background: #fff7fb; border-bottom: 1px solid #f4dae8; }
        .up-kicker { display: block; font-size: 10px; font-weight: 800; letter-spacing: 0.14em; color: #c00058; }
        .up-head h3 { margin: 2px 0 0; font-size: 16px; font-weight: 800; color: #471232; }
        .up-close { width: 36px; height: 36px; border: 0; border-radius: 10px; background: #fff; color: #9c1153; font-weight: 800; cursor: pointer; }
        .up-body { flex: 1; overflow-y: auto; padding: 16px 18px; display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(180px, 0.9fr); gap: 16px; align-items: start; }
        .up-controls { display: grid; gap: 12px; }
        .up-fld { display: grid; gap: 5px; font-size: 12px; font-weight: 700; color: #6c3854; }
        .up-fld-row { display: flex; justify-content: space-between; align-items: center; }
        .up-fld-row a { color: #c00058; text-decoration: none; font-weight: 800; font-size: 12px; }
        .up-fld select, .up-fld input { width: 100%; padding: 9px 10px; border-radius: 11px; border: 1.5px solid #efd0e0; background: #fff; font-size: 15px; color: #3f1830; }
        .up-seg3, .up-seg2 { display: grid; gap: 5px; }
        .up-seg3 { grid-template-columns: repeat(3, 1fr); }
        .up-seg2 { grid-template-columns: repeat(2, 1fr); }
        .up-seg3 button, .up-seg2 button { padding: 8px 6px; border-radius: 10px; border: 1.5px solid #efd0e0; background: #fff; font-size: 12px; font-weight: 700; color: #6c3252; cursor: pointer; }
        .up-seg3 button.on, .up-seg2 button.on { background: #ff0072; border-color: #ff0072; color: #fff; }
        .up-two { display: grid; grid-template-columns: 1.25fr 0.75fr; gap: 8px; }
        .up-meta { margin: 0; padding: 8px 10px; border-radius: 10px; background: #fff6fa; border: 1px dashed #efb8d4; font-size: 12px; color: #7a395a; font-weight: 700; }
        .up-preview { min-height: 210px; padding: 12px; border-radius: 16px; background: #f8edf3; border: 1px solid #efd0e0; display: grid; place-items: center; }
        .up-preview img { max-width: 100%; max-height: 290px; object-fit: contain; border-radius: 6px; background: #fff; box-shadow: 0 10px 24px rgba(0, 0, 0, 0.14); }
        .up-loading { font-size: 12px; color: #8c5c75; text-align: center; }
        .up-foot { padding: 14px 18px calc(14px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid #f4dae8; background: #fff; display: grid; gap: 8px; }
        .up-foot-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; }
        .up-btn { min-height: 42px; padding: 8px 10px; border-radius: 12px; border: 0; font-weight: 800; font-size: 12px; cursor: pointer; touch-action: manipulation; }
        .up-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .up-btn.pri { background: linear-gradient(135deg, #ff0072, #cc005c); color: #fff; font-size: 14px; }
        .up-btn.sec { background: #fff; color: #8c1950; border: 1.5px solid #efc2d8; }
        .up-btn.ghost { background: #fff5f9; color: #6f3554; border: 1px solid #f4d8e6; }
        .full { width: 100%; }
        @media (max-width: 640px) {
            .up-body { grid-template-columns: 1fr; }
            .up-foot-grid { grid-template-columns: repeat(2, 1fr); }
        }
    `]
})
export class UniversalPrintModalComponent implements OnInit {
    private readonly api = inject(ApiService);
    private readonly toast = inject(ToastService);
    readonly printer = inject(UniversalLabelPrinterService);

    readonly kind = input.required<LabelTemplateKind>();
    readonly title = input('Imprimir etiqueta');
    readonly packageIds = input<string[]>([]);
    readonly inventoryTargetId = input<string | null>(null);
    readonly closed = output<void>();

    readonly templates = signal<LabelTemplateSummaryDto[]>([]);
    readonly selectedTemplateId = signal<string>('');
    readonly loadingTemplates = signal(true);
    readonly loadingPreview = signal(false);
    readonly previewUrl = signal<string | null>(null);
    readonly copies = signal(1);
    readonly busyAction = signal<string | null>(null);

    private cachedOrderJob: LabelPrintJobDto | null = null;
    private cachedInventoryJob: InventoryLabelPrintDto | null = null;

    readonly activeTemplate = computed(
        () => this.templates().find(t => t.id === this.selectedTemplateId()) ?? this.templates()[0] ?? null
    );

    readonly layoutSummary = computed(() => {
        const tpl = this.activeTemplate();
        const w = tpl?.widthMm ?? (this.kind() === 'OrderPackage' ? 101.6 : 50);
        const h = tpl?.heightMm ?? (this.kind() === 'OrderPackage' ? 152.4 : 50);
        const itemsCount = this.kind() === 'OrderPackage' ? Math.max(1, this.packageIds().length) : 1;
        const total = itemsCount * Math.max(1, this.copies());
        const s = this.printer.settings();
        if (s.paperMode === 'roll') {
            return `${total} ${total === 1 ? 'etiqueta' : 'etiquetas'} · Rollo ${w} × ${h} mm`;
        }
        const g = computeSheetGrid(w, h, s.paperMode, s.sheetMarginMm, s.sheetGapMm, s.autoRotateOnSheet);
        const pages = Math.ceil(total / g.perPage);
        return `${total} ${total === 1 ? 'etiqueta' : 'etiquetas'} → ${pages} hoja(s) ${s.paperMode === 'letter' ? 'Carta' : 'A4'} (${g.perPage}/hoja)`;
    });

    ngOnInit(): void {
        void this.initialize();
    }

    private async initialize(): Promise<void> {
        this.loadingTemplates.set(true);
        try {
            let list = await firstValueFrom(this.api.getLabelTemplates(this.kind()));
            if (!list.length) {
                const defaultMedia = this.kind() === 'OrderPackage' ? 'Shipping4x6' : 'Square50x50';
                await firstValueFrom(this.api.getDefaultLabelTemplate(this.kind(), defaultMedia));
                list = await firstValueFrom(this.api.getLabelTemplates(this.kind()));
            }
            const published = list.filter(t => !!t.publishedVersionId);
            const finalList = published.length ? published : list;
            this.templates.set(finalList);
            const def = finalList.find(t => t.isDefault) ?? finalList[0];
            this.selectedTemplateId.set(def?.id ?? '');
            this.loadingTemplates.set(false);
            await this.refreshPreview();
        } catch {
            this.loadingTemplates.set(false);
            this.toast.error('No pudimos cargar tus plantillas de etiquetas.');
        }
    }

    onTemplateChange(id: string): void {
        this.selectedTemplateId.set(id);
        this.cachedOrderJob = null;
        this.cachedInventoryJob = null;
        void this.refreshPreview();
    }

    setPaperMode(paperMode: PaperMode): void {
        this.printer.updateSettings({ paperMode });
        void this.rerenderCachedPreview();
    }

    setColorMode(colorMode: 'thermal' | 'color'): void {
        this.printer.updateSettings({ colorMode });
        void this.rerenderCachedPreview();
    }

    private async refreshPreview(): Promise<void> {
        this.loadingPreview.set(true);
        try {
            const pages = await this.buildPages(false);
            this.previewUrl.set(pages[0]?.canvas.toDataURL('image/png') ?? null);
        } catch {
            this.previewUrl.set(null);
        } finally {
            this.loadingPreview.set(false);
        }
    }

    private async rerenderCachedPreview(): Promise<void> {
        if (!this.cachedOrderJob && !this.cachedInventoryJob) {
            await this.refreshPreview();
            return;
        }
        this.loadingPreview.set(true);
        try {
            const settings = this.printer.settings();
            if (this.cachedOrderJob) {
                const res = await this.printer.renderOrderPrintJob(this.cachedOrderJob, settings);
                this.previewUrl.set(res.pages[0]?.canvas.toDataURL('image/png') ?? null);
            } else if (this.cachedInventoryJob) {
                const res = await this.printer.renderInventoryPrintJob(this.cachedInventoryJob, settings);
                this.previewUrl.set(res.pages[0]?.canvas.toDataURL('image/png') ?? null);
            }
        } finally {
            this.loadingPreview.set(false);
        }
    }

    async runAction(action: UniversalOutputAction): Promise<void> {
        if (this.busyAction()) return;
        this.busyAction.set(action);
        try {
            const pages = await this.buildPages(true, action);
            const filename = this.title();
            if (action === 'print') {
                await this.printer.printPages(pages, filename);
                this.toast.success('Enviado a impresión 🖨️');
            } else if (action === 'pdf') {
                this.printer.downloadPdf(pages, filename);
                this.toast.success('PDF descargado a medida exacta 📄');
            } else if (action === 'share-pdf') {
                await this.printer.sharePages(pages, filename, 'pdf');
                this.toast.success('PDF listo para la app de tu impresora 📲');
            } else if (action === 'share-png') {
                await this.printer.sharePages(pages, filename, 'png');
                this.toast.success('Imagen lista para compartir 📲');
            } else if (action === 'png') {
                await this.printer.downloadPngPages(pages, filename);
                this.toast.success('Imagen PNG descargada 🖼️');
            }
        } catch (err: unknown) {
            const msg =
                (err as { error?: { message?: string } })?.error?.message ||
                (err instanceof Error ? err.message : 'No pudimos completar la impresión.');
            this.toast.error(msg);
        } finally {
            this.busyAction.set(null);
        }
    }

    private async buildPages(commitStatus: boolean, action: UniversalOutputAction = 'print'): Promise<PrintablePage[]> {
        const tpl = this.activeTemplate();
        const copies = Math.max(1, Math.min(100, Number(this.copies()) || 1));
        const output = action === 'pdf' ? 'PdfExport' : action === 'share-pdf' || action === 'share-png' ? 'Share' : 'SystemPrint';
        const settings = this.printer.settings();

        if (this.kind() === 'OrderPackage') {
            const ids = this.packageIds();
            if (!ids.length) throw new Error('No hay bolsas seleccionadas.');
            const job =
                !commitStatus && this.cachedOrderJob
                    ? this.cachedOrderJob
                    : await firstValueFrom(
                          this.api.createLabelPrintJob({
                              packageIds: ids,
                              mediaSize: tpl?.mediaSize ?? 'Shipping4x6',
                              copies,
                              output,
                              templateId: tpl?.id
                          })
                      );
            this.cachedOrderJob = job;
            const rendered = await this.printer.renderOrderPrintJob(job, settings);
            if (commitStatus) {
                await firstValueFrom(
                    this.api.updateLabelPrintJobStatus(job.id, { status: 'SentToSystem', output })
                ).catch(() => undefined);
                this.cachedOrderJob = null;
            }
            return rendered.pages;
        }

        const targetId = this.inventoryTargetId();
        if (!targetId) throw new Error('No encontramos el registro de bodega.');
        const print =
            !commitStatus && this.cachedInventoryJob
                ? this.cachedInventoryJob
                : await firstValueFrom(
                      this.api.createInventoryLabelPrint({
                          kind: this.kind(),
                          targetId,
                          mediaSize: tpl?.mediaSize ?? 'Square50x50',
                          copies,
                          output,
                          templateId: tpl?.id
                      })
                  );
        this.cachedInventoryJob = print;
        const rendered = await this.printer.renderInventoryPrintJob(print, settings);
        if (commitStatus) {
            await firstValueFrom(
                this.api.updateInventoryLabelPrintStatus(print.id, 'SentToSystem', undefined, output)
            ).catch(() => undefined);
            this.cachedInventoryJob = null;
        }
        return rendered.pages;
    }
}
