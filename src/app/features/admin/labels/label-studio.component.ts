import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    HostListener,
    OnInit,
    computed,
    effect,
    inject,
    output,
    signal,
    viewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
    LabelAlignment,
    LabelAssetDto,
    LabelDesignDefinition,
    LabelElementDefinition,
    LabelElementType,
    LabelMediaSize,
    LabelTemplateEditorDto,
    LabelTemplateKind,
    LabelTemplateSummaryDto,
    LabelTemplateVersionHistoryDto
} from '../../../core/models';
import { ApiService } from '../../../core/services/api.service';
import { ToastService } from '../../../core/services/toast.service';
import { ThemeService } from '../../../core/services/theme.service';
import {
    LABEL_FIELDS_BY_KIND,
    LABEL_SIZE_PRESETS,
    LabelDesignIssue,
    LabelDistributionDirection,
    LabelSelectionAlignment,
    LabelSizePreset,
    MAX_LABEL_HEIGHT_MM,
    MAX_LABEL_WIDTH_MM,
    MIN_LABEL_HEIGHT_MM,
    MIN_LABEL_WIDTH_MM,
    alignSelection,
    clampElementToCanvas,
    createNewElement,
    distributeSelection,
    getMinimumReadableSizes,
    getSampleData,
    resizeDesignCanvas,
    roundMm,
    validateLabelDesign
} from '../../../core/services/labels/label-presets.util';
import { UniversalLabelPrinterService } from '../../../core/services/labels/universal-label-printer.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AppIconName } from '../../../shared/components/app-icon/app-icon.registry';

type StudioTab = 'elements' | 'fields' | 'images' | 'layers' | 'size' | 'properties';
type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se';

interface DragSession {
    mode: 'move' | 'resize';
    elementId: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    artboardWidthPx: number;
    artboardHeightPx: number;
    original: LabelElementDefinition;
    handle?: ResizeHandle;
}

@Component({
    selector: 'app-label-studio',
    standalone: true,
    imports: [CommonModule, FormsModule, AppIconComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './label-studio.component.html',
    styleUrl: './label-studio.component.css'
})
export class LabelStudioComponent implements OnInit {
    private readonly api = inject(ApiService);
    private readonly toast = inject(ToastService);
    private readonly theme = inject(ThemeService);
    readonly printer = inject(UniversalLabelPrinterService);

    readonly templatesChanged = output<void>();

    readonly presets = LABEL_SIZE_PRESETS;
    readonly minWidth = MIN_LABEL_WIDTH_MM;
    readonly maxWidth = MAX_LABEL_WIDTH_MM;
    readonly minHeight = MIN_LABEL_HEIGHT_MM;
    readonly maxHeight = MAX_LABEL_HEIGHT_MM;

    // ── Biblioteca ──
    readonly templates = signal<LabelTemplateSummaryDto[]>([]);
    readonly loadingLibrary = signal(true);
    readonly kindFilter = signal<'ALL' | LabelTemplateKind>('ALL');
    readonly showCreateModal = signal(false);
    readonly creating = signal(false);

    // Formulario de nueva plantilla
    readonly newName = signal('');
    readonly newKind = signal<LabelTemplateKind>('OrderPackage');
    readonly newPresetId = signal<string>('thermal-80x50');
    readonly newCustomWidth = signal(80);
    readonly newCustomHeight = signal(50);
    readonly newSetAsDefault = signal(true);

    // ── Editor activo ──
    readonly activeTemplate = signal<LabelTemplateEditorDto | null>(null);
    readonly design = signal<LabelDesignDefinition | null>(null);
    readonly assets = signal<LabelAssetDto[]>([]);
    readonly uploadingAsset = signal(false);
    readonly saving = signal(false);
    readonly publishing = signal(false);
    readonly dirty = signal(false);
    readonly editingMetaName = signal('');
    readonly activeTab = signal<StudioTab>('elements');
    readonly mobileDrawerOpen = signal(false);

    // Selección y lienzo
    readonly selectedIds = signal<string[]>([]);
    readonly zoom = signal(100);
    readonly showGrid = signal(true);
    readonly snapEnabled = signal(true);
    readonly showRulers = signal(true);
    readonly previewColorMode = signal<'thermal' | 'color'>('thermal');
    readonly previewDataUrl = signal<string | null>(null);
    readonly renderError = signal('');
    readonly snapGuide = signal<{ x: number | null; y: number | null }>({ x: null, y: null });

    // Inline text editing
    readonly inlineEditId = signal<string | null>(null);
    readonly inlineEditText = signal('');

    // Undo / Redo
    private undoStack: string[] = [];
    private redoStack: string[] = [];
    readonly canUndo = signal(false);
    readonly canRedo = signal(false);

    private dragSession: DragSession | null = null;
    private renderTimer: ReturnType<typeof setTimeout> | null = null;
    private renderVersion = 0;

    private readonly artboardRef = viewChild<ElementRef<HTMLElement>>('artboard');

    readonly filteredTemplates = computed(() => {
        const filter = this.kindFilter();
        const all = this.templates();
        return filter === 'ALL' ? all : all.filter(t => t.kind === filter);
    });

    readonly activeKind = computed<LabelTemplateKind>(
        () => (this.activeTemplate()?.kind as LabelTemplateKind) ?? 'OrderPackage'
    );

    readonly activeMediaSize = computed<LabelMediaSize>(
        () => (this.activeTemplate()?.mediaSize as LabelMediaSize) ?? 'Custom'
    );

    readonly fields = computed(() => LABEL_FIELDS_BY_KIND[this.activeKind()]);

    readonly orderedElements = computed(() => {
        const d = this.design();
        if (!d) return [];
        return [...d.elements].sort((a, b) => b.zIndex - a.zIndex);
    });

    readonly selectedElements = computed(() => {
        const d = this.design();
        if (!d) return [];
        const set = new Set(this.selectedIds());
        return d.elements.filter(e => set.has(e.id));
    });

    readonly primarySelected = computed<LabelElementDefinition | null>(() => {
        const list = this.selectedElements();
        return list.length === 1 ? list[0] : null;
    });

    readonly issues = computed<LabelDesignIssue[]>(() => {
        const d = this.design();
        const tpl = this.activeTemplate();
        if (!d || !tpl) return [];
        return validateLabelDesign(d, this.activeKind(), this.activeMediaSize());
    });

    readonly errorIssues = computed(() => this.issues().filter(i => i.severity === 'error'));

    readonly canvasAspectRatio = computed(() => {
        const d = this.design();
        if (!d) return '1 / 1';
        return `${d.canvas.widthMm} / ${d.canvas.heightMm}`;
    });

    readonly historicalVersions = computed<LabelTemplateVersionHistoryDto[]>(() => {
        const tpl = this.activeTemplate();
        if (!tpl) return [];
        return tpl.history.filter(v => v.status !== 'Draft').slice(0, 8);
    });

    constructor() {
        effect(() => {
            const d = this.design();
            const tpl = this.activeTemplate();
            const mode = this.previewColorMode();
            const assetList = this.assets();
            if (!d || !tpl) {
                this.previewDataUrl.set(null);
                return;
            }
            this.schedulePreviewRender(d, this.activeKind(), assetList, mode);
        });
    }

    ngOnInit(): void {
        this.previewColorMode.set(this.printer.settings().colorMode);
        this.loadLibrary();
        this.loadAssets();
    }

    @HostListener('window:pointermove', ['$event'])
    onPointerMove(event: PointerEvent): void {
        const session = this.dragSession;
        const d = this.design();
        if (!session || !d || event.pointerId !== session.pointerId) return;

        const dxMm = ((event.clientX - session.startClientX) / Math.max(1, session.artboardWidthPx)) * d.canvas.widthMm;
        const dyMm = ((event.clientY - session.startClientY) / Math.max(1, session.artboardHeightPx)) * d.canvas.heightMm;

        if (session.mode === 'move') {
            let nextX = session.original.x + dxMm;
            let nextY = session.original.y + dyMm;
            let guideX: number | null = null;
            let guideY: number | null = null;

            if (this.snapEnabled()) {
                const centerX = d.canvas.widthMm / 2 - session.original.width / 2;
                const centerY = d.canvas.heightMm / 2 - session.original.height / 2;
                if (Math.abs(nextX - centerX) < 1.6) {
                    nextX = centerX;
                    guideX = 50;
                } else if (Math.abs(nextX - 2) < 1.2) {
                    nextX = 2;
                    guideX = (2 / d.canvas.widthMm) * 100;
                } else {
                    nextX = Math.round(nextX * 2) / 2;
                }

                if (Math.abs(nextY - centerY) < 1.6) {
                    nextY = centerY;
                    guideY = 50;
                } else if (Math.abs(nextY - 2) < 1.2) {
                    nextY = 2;
                    guideY = (2 / d.canvas.heightMm) * 100;
                } else {
                    nextY = Math.round(nextY * 2) / 2;
                }
            }

            this.snapGuide.set({ x: guideX, y: guideY });
            this.patchElementSilent(session.elementId, { x: nextX, y: nextY });
            return;
        }

        // Resize
        const orig = session.original;
        let x = orig.x;
        let y = orig.y;
        let w = orig.width;
        let h = orig.height;
        const handle = session.handle ?? 'se';

        if (handle.includes('e')) w = Math.max(2, orig.width + dxMm);
        if (handle.includes('s')) h = Math.max(orig.type === 'line' ? 0.5 : 2, orig.height + dyMm);
        if (handle.includes('w')) {
            const newW = Math.max(2, orig.width - dxMm);
            x = orig.x + (orig.width - newW);
            w = newW;
        }
        if (handle.includes('n')) {
            const newH = Math.max(orig.type === 'line' ? 0.5 : 2, orig.height - dyMm);
            y = orig.y + (orig.height - newH);
            h = newH;
        }

        if (orig.type === 'qr') {
            const side = Math.max(10, Math.min(d.canvas.widthMm - 2, d.canvas.heightMm - 2, Math.max(w, h)));
            w = side;
            h = side;
        }

        if (this.snapEnabled()) {
            x = Math.round(x * 2) / 2;
            y = Math.round(y * 2) / 2;
            w = Math.round(w * 2) / 2;
            h = Math.round(h * 2) / 2;
        }

        this.patchElementSilent(session.elementId, { x, y, width: w, height: h });
    }

    @HostListener('window:pointerup', ['$event'])
    onPointerUp(event: PointerEvent): void {
        if (!this.dragSession || event.pointerId !== this.dragSession.pointerId) return;
        this.dragSession = null;
        this.snapGuide.set({ x: null, y: null });
        this.dirty.set(true);
    }

    @HostListener('document:keydown', ['$event'])
    onKeydown(event: KeyboardEvent): void {
        if (!this.activeTemplate() || this.inlineEditId()) return;
        const target = event.target as HTMLElement | null;
        if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
            event.preventDefault();
            if (event.shiftKey) this.redo();
            else this.undo();
            return;
        }

        if (event.key === 'Delete' || event.key === 'Backspace') {
            if (this.selectedElements().length > 0) {
                event.preventDefault();
                this.removeSelected();
            }
            return;
        }

        const step = event.shiftKey ? 2 : 0.5;
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) && this.selectedIds().length > 0) {
            event.preventDefault();
            const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
            const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
            this.pushHistory();
            const set = new Set(this.selectedIds());
            this.mutateDesign(d => ({
                ...d,
                elements: d.elements.map(el =>
                    set.has(el.id) && !el.locked
                        ? clampElementToCanvas({ ...el, x: el.x + dx, y: el.y + dy }, d.canvas.widthMm, d.canvas.heightMm)
                        : el
                )
            }));
        }
    }

    loadLibrary(): void {
        this.loadingLibrary.set(true);
        this.api.getLabelTemplates().subscribe({
            next: list => {
                this.templates.set(list);
                this.loadingLibrary.set(false);
            },
            error: () => {
                this.loadingLibrary.set(false);
                this.toast.error('No pudimos cargar las plantillas de etiquetas.');
            }
        });
    }

    loadAssets(): void {
        this.api.getLabelAssets().subscribe({
            next: list => this.assets.set(list),
            error: () => this.assets.set([])
        });
    }

    openCreateModal(kind: LabelTemplateKind = 'OrderPackage', preset?: LabelSizePreset): void {
        this.newKind.set(kind);
        const chosen = preset ?? LABEL_SIZE_PRESETS.find(p => p.id === 'thermal-80x50')!;
        this.newPresetId.set(chosen.id);
        this.newCustomWidth.set(chosen.widthMm);
        this.newCustomHeight.set(chosen.heightMm);
        this.newName.set(`${this.kindShortLabel(kind)} ${chosen.widthMm}×${chosen.heightMm} mm`);
        this.newSetAsDefault.set(true);
        this.showCreateModal.set(true);
    }

    selectPresetInModal(preset: LabelSizePreset): void {
        this.newPresetId.set(preset.id);
        this.newCustomWidth.set(preset.widthMm);
        this.newCustomHeight.set(preset.heightMm);
        const currentName = this.newName().trim();
        if (!currentName || currentName.includes(' mm')) {
            this.newName.set(`${this.kindShortLabel(this.newKind())} ${preset.widthMm}×${preset.heightMm} mm`);
        }
    }

    flipModalOrientation(): void {
        const w = this.newCustomWidth();
        const h = this.newCustomHeight();
        this.newPresetId.set('custom');
        this.newCustomWidth.set(h);
        this.newCustomHeight.set(w);
    }

    async createTemplate(): Promise<void> {
        if (this.creating()) return;
        const name = this.newName().trim();
        if (name.length < 2) {
            this.toast.warning('Ponle un nombre a tu plantilla (ej. "Bolsa 80x50").');
            return;
        }
        const widthMm = Number(this.newCustomWidth());
        const heightMm = Number(this.newCustomHeight());
        if (
            !Number.isFinite(widthMm) ||
            !Number.isFinite(heightMm) ||
            widthMm < MIN_LABEL_WIDTH_MM ||
            widthMm > MAX_LABEL_WIDTH_MM ||
            heightMm < MIN_LABEL_HEIGHT_MM ||
            heightMm > MAX_LABEL_HEIGHT_MM
        ) {
            this.toast.warning(`Las medidas deben estar entre ${MIN_LABEL_WIDTH_MM}×${MIN_LABEL_HEIGHT_MM} y ${MAX_LABEL_WIDTH_MM}×${MAX_LABEL_HEIGHT_MM} mm.`);
            return;
        }

        // Usamos Custom para que siempre permita cambiar medidas libremente en el editor,
        // salvo si la usuaria eligió explícitamente los formatos legacy 50x50 o 4x6 y quiere mantenerlos.
        const preset = LABEL_SIZE_PRESETS.find(p => p.id === this.newPresetId());
        const mediaSize: LabelMediaSize =
            preset && preset.widthMm === widthMm && preset.heightMm === heightMm
                ? preset.mediaSize
                : 'Custom';

        this.creating.set(true);
        try {
            const created = await firstValueFrom(
                this.api.createLabelTemplate({
                    name,
                    kind: this.newKind(),
                    mediaSize,
                    widthMm,
                    heightMm,
                    setAsDefault: this.newSetAsDefault()
                })
            );
            this.showCreateModal.set(false);
            this.toast.success('Plantilla creada y lista para editar.');
            this.loadLibrary();
            this.templatesChanged.emit();
            this.mountEditorTemplate(created);
        } catch (err: unknown) {
            const msg = (err as { error?: { message?: string } })?.error?.message;
            this.toast.error(msg || 'No pudimos crear la plantilla.');
        } finally {
            this.creating.set(false);
        }
    }

    async openQuickDefault(kind: LabelTemplateKind, mediaSize: LabelMediaSize): Promise<void> {
        try {
            const tpl = await firstValueFrom(this.api.getDefaultLabelTemplate(kind, mediaSize));
            this.loadLibrary();
            this.templatesChanged.emit();
            this.mountEditorTemplate(tpl);
        } catch {
            this.toast.error('No pudimos abrir la plantilla inicial.');
        }
    }

    async openTemplate(id: string): Promise<void> {
        try {
            const tpl = await firstValueFrom(this.api.getLabelTemplateById(id));
            this.mountEditorTemplate(tpl);
        } catch {
            this.toast.error('No pudimos abrir esta plantilla.');
        }
    }

    async duplicateAsCustom(summary: LabelTemplateSummaryDto, event?: Event): Promise<void> {
        event?.stopPropagation();
        try {
            const full = await firstValueFrom(this.api.getLabelTemplateById(summary.id));
            const designJson = full.publishedVersion?.designJson ?? full.draftVersion.designJson;
            const copyName = `${summary.name.slice(0, 95)} (Copia ${new Date().getMinutes()})`;
            const created = await firstValueFrom(
                this.api.createLabelTemplate({
                    name: copyName,
                    description: summary.description,
                    kind: summary.kind,
                    mediaSize: 'Custom',
                    widthMm: summary.widthMm,
                    heightMm: summary.heightMm,
                    designJson,
                    setAsDefault: false
                })
            );
            this.toast.success('Copia editable en medida libre creada.');
            this.loadLibrary();
            this.templatesChanged.emit();
            this.mountEditorTemplate(created);
        } catch (err: unknown) {
            const msg = (err as { error?: { message?: string } })?.error?.message;
            this.toast.error(msg || 'No pudimos duplicar la plantilla.');
        }
    }

    async duplicateActiveAsCustom(): Promise<void> {
        const tpl = this.activeTemplate();
        const d = this.design();
        if (!tpl || !d) return;
        try {
            const copyName = `${tpl.name.slice(0, 95)} · Medida libre ${Date.now().toString().slice(-3)}`;
            const created = await firstValueFrom(
                this.api.createLabelTemplate({
                    name: copyName,
                    description: tpl.description,
                    kind: this.activeKind(),
                    mediaSize: 'Custom',
                    widthMm: d.canvas.widthMm,
                    heightMm: d.canvas.heightMm,
                    designJson: JSON.stringify(d),
                    setAsDefault: true
                })
            );
            this.toast.success('Ahora puedes cambiarle el ancho y alto libremente en mm.');
            this.loadLibrary();
            this.templatesChanged.emit();
            this.mountEditorTemplate(created);
        } catch (err: unknown) {
            const msg = (err as { error?: { message?: string } })?.error?.message;
            this.toast.error(msg || 'No pudimos crear la copia en medida libre.');
        }
    }

    async setAsDefault(id: string, event?: Event): Promise<void> {
        event?.stopPropagation();
        try {
            const updated = await firstValueFrom(this.api.setDefaultLabelTemplate(id));
            if (this.activeTemplate()?.id === id) {
                this.activeTemplate.set(updated);
            }
            this.toast.success('Plantilla marcada como predeterminada.');
            this.loadLibrary();
            this.templatesChanged.emit();
        } catch (err: unknown) {
            const msg = (err as { error?: { message?: string } })?.error?.message;
            this.toast.error(msg || 'No pudimos actualizar la plantilla predeterminada.');
        }
    }

    async archiveTemplate(summary: LabelTemplateSummaryDto, event?: Event): Promise<void> {
        event?.stopPropagation();
        if (!confirm(`¿Archivar la plantilla "${summary.name}"?`)) return;
        try {
            await firstValueFrom(this.api.archiveLabelTemplate(summary.id));
            this.toast.success('Plantilla archivada.');
            this.loadLibrary();
            this.templatesChanged.emit();
        } catch (err: unknown) {
            const msg = (err as { error?: { message?: string } })?.error?.message;
            this.toast.error(msg || 'No se pudo archivar la plantilla.');
        }
    }

    backToLibrary(): void {
        if (this.dirty() && !confirm('Tienes cambios sin guardar. ¿Salir a la biblioteca de plantillas?')) {
            return;
        }
        this.activeTemplate.set(null);
        this.design.set(null);
        this.selectedIds.set([]);
        this.dirty.set(false);
        this.loadLibrary();
    }

    // ── Acciones del lienzo ──
    private mountEditorTemplate(tpl: LabelTemplateEditorDto): void {
        this.activeTemplate.set(tpl);
        this.editingMetaName.set(tpl.name);
        const parsed = this.printer.parseDesign(tpl.draftVersion.designJson);
        this.design.set(parsed);
        this.selectedIds.set(parsed.elements[0] ? [parsed.elements[0].id] : []);
        this.undoStack = [];
        this.redoStack = [];
        this.canUndo.set(false);
        this.canRedo.set(false);
        this.dirty.set(false);
        this.activeTab.set('elements');
        this.mobileDrawerOpen.set(false);
    }

    private pushHistory(): void {
        const d = this.design();
        if (!d) return;
        this.undoStack.push(JSON.stringify(d));
        if (this.undoStack.length > 25) this.undoStack.shift();
        this.redoStack = [];
        this.canUndo.set(this.undoStack.length > 0);
        this.canRedo.set(false);
    }

    undo(): void {
        const prev = this.undoStack.pop();
        const current = this.design();
        if (!prev || !current) return;
        this.redoStack.push(JSON.stringify(current));
        this.design.set(JSON.parse(prev) as LabelDesignDefinition);
        this.canUndo.set(this.undoStack.length > 0);
        this.canRedo.set(this.redoStack.length > 0);
        this.dirty.set(true);
    }

    redo(): void {
        const next = this.redoStack.pop();
        const current = this.design();
        if (!next || !current) return;
        this.undoStack.push(JSON.stringify(current));
        this.design.set(JSON.parse(next) as LabelDesignDefinition);
        this.canUndo.set(this.undoStack.length > 0);
        this.canRedo.set(this.redoStack.length > 0);
        this.dirty.set(true);
    }

    private mutateDesign(updater: (d: LabelDesignDefinition) => LabelDesignDefinition): void {
        const current = this.design();
        if (!current) return;
        this.design.set(updater(current));
        this.dirty.set(true);
    }

    private patchElementSilent(id: string, patch: Partial<LabelElementDefinition>): void {
        const d = this.design();
        if (!d) return;
        this.design.set({
            ...d,
            elements: d.elements.map(el =>
                el.id === id ? clampElementToCanvas({ ...el, ...patch }, d.canvas.widthMm, d.canvas.heightMm) : el
            )
        });
    }

    addElement(type: LabelElementType, binding?: string): void {
        const d = this.design();
        if (!d) return;
        this.pushHistory();
        const el = createNewElement(type, d.canvas.widthMm, d.canvas.heightMm, this.activeKind(), this.activeMediaSize());
        const maxZ = d.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
        el.zIndex = maxZ + 1;
        if (binding && (type === 'data' || type === 'qr' || type === 'barcode')) {
            el.properties = { ...el.properties, binding };
        }
        this.mutateDesign(curr => ({ ...curr, elements: [...curr.elements, el] }));
        this.selectedIds.set([el.id]);
        this.activeTab.set('properties');
    }

    applyOrInsertField(bindingKey: string): void {
        const sel = this.primarySelected();
        if (sel && !sel.locked && (sel.type === 'data' || sel.type === 'qr' || sel.type === 'barcode')) {
            this.updateProp(sel.id, { binding: bindingKey });
            this.toast.info('Dato actualizado en el elemento seleccionado.');
            return;
        }
        this.addElement('data', bindingKey);
    }

    addImageAsset(asset: LabelAssetDto): void {
        const d = this.design();
        if (!d) return;
        this.pushHistory();
        const el = createNewElement('image', d.canvas.widthMm, d.canvas.heightMm, this.activeKind(), this.activeMediaSize(), asset.id);
        el.zIndex = d.elements.reduce((m, e) => Math.max(m, e.zIndex), 0) + 1;
        this.mutateDesign(curr => ({ ...curr, elements: [...curr.elements, el] }));
        this.selectedIds.set([el.id]);
        this.activeTab.set('properties');
    }

    uploadAsset(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        if (!file || this.uploadingAsset()) return;
        this.uploadingAsset.set(true);
        const name = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Imagen';
        this.api.uploadLabelAsset(file, name).subscribe({
            next: asset => {
                this.assets.update(list => [asset, ...list]);
                this.uploadingAsset.set(false);
                input.value = '';
                this.toast.success('Imagen subida a tu galería.');
                this.addImageAsset(asset);
            },
            error: err => {
                this.uploadingAsset.set(false);
                input.value = '';
                this.toast.error(err?.error?.message || 'Usa una imagen PNG, JPG o WEBP de máximo 3 MB.');
            }
        });
    }

    deleteAsset(asset: LabelAssetDto, event: Event): void {
        event.stopPropagation();
        if (!confirm(`¿Eliminar "${asset.name}" de tu galería?`)) return;
        this.api.deleteLabelAsset(asset.id).subscribe({
            next: () => {
                this.assets.update(list => list.filter(a => a.id !== asset.id));
                this.toast.success('Imagen eliminada.');
            },
            error: err => this.toast.error(err?.error?.message || 'Esta imagen está en uso en una plantilla.')
        });
    }

    changeCanvasSize(newWidthMm: number, newHeightMm: number): void {
        const d = this.design();
        if (!d) return;
        if (this.activeMediaSize() !== 'Custom') {
            this.toast.info('Esta plantilla usa tamaño fijo. Usa "Convertir a medida libre" para cambiar sus milímetros.');
            return;
        }
        this.pushHistory();
        this.mutateDesign(curr => resizeDesignCanvas(curr, newWidthMm, newHeightMm, 'Custom'));
    }

    flipCanvasOrientation(): void {
        const d = this.design();
        if (!d) return;
        this.changeCanvasSize(d.canvas.heightMm, d.canvas.widthMm);
    }

    selectElement(id: string, additive = false): void {
        if (additive) {
            this.selectedIds.update(ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]));
        } else {
            this.selectedIds.set([id]);
        }
    }

    isSelected(id: string): boolean {
        return this.selectedIds().includes(id);
    }

    clearSelection(event: PointerEvent): void {
        if (event.target === event.currentTarget) {
            this.selectedIds.set([]);
        }
    }

    startDrag(event: PointerEvent, element: LabelElementDefinition, mode: 'move' | 'resize', handle?: ResizeHandle): void {
        event.stopPropagation();
        if (this.inlineEditId() === element.id) return;
        const additive = event.shiftKey || event.ctrlKey || event.metaKey;
        if (!this.isSelected(element.id) || additive) {
            this.selectElement(element.id, additive);
        }
        if (element.locked || additive) return;

        const artboard = this.artboardRef()?.nativeElement;
        if (!artboard) return;
        const rect = artboard.getBoundingClientRect();
        this.pushHistory();
        this.dragSession = {
            mode,
            elementId: element.id,
            pointerId: event.pointerId,
            startClientX: event.clientX,
            startClientY: event.clientY,
            artboardWidthPx: rect.width,
            artboardHeightPx: rect.height,
            original: { ...element, properties: { ...element.properties } },
            handle
        };
    }

    startInlineEdit(event: MouseEvent, element: LabelElementDefinition): void {
        event.stopPropagation();
        if (element.type !== 'text' || element.locked) return;
        this.inlineEditId.set(element.id);
        this.inlineEditText.set(element.properties.text ?? '');
    }

    commitInlineEdit(): void {
        const id = this.inlineEditId();
        if (!id) return;
        this.updateProp(id, { text: this.inlineEditText() });
        this.inlineEditId.set(null);
    }

    cancelInlineEdit(): void {
        this.inlineEditId.set(null);
    }

    updateNumericField(id: string, field: 'x' | 'y' | 'width' | 'height' | 'rotation', raw: string): void {
        const value = Number(raw);
        if (!Number.isFinite(value)) return;
        this.pushHistory();
        this.mutateDesign(d => ({
            ...d,
            elements: d.elements.map(el => {
                if (el.id !== id || el.locked) return el;
                const next = { ...el, [field]: value };
                if (el.type === 'qr' && (field === 'width' || field === 'height')) {
                    next.width = value;
                    next.height = value;
                }
                return clampElementToCanvas(next, d.canvas.widthMm, d.canvas.heightMm);
            })
        }));
    }

    updateProp(id: string, patch: Record<string, unknown>): void {
        this.pushHistory();
        this.mutateDesign(d => ({
            ...d,
            elements: d.elements.map(el =>
                el.id === id ? { ...el, properties: { ...el.properties, ...patch } } : el
            )
        }));
    }

    alignSingle(position: LabelSelectionAlignment): void {
        const el = this.primarySelected();
        const d = this.design();
        if (!el || !d || el.locked) return;
        const pad = 2;
        this.pushHistory();
        const patch: Partial<LabelElementDefinition> = {};
        if (position === 'left') patch.x = pad;
        if (position === 'center') patch.x = roundMm((d.canvas.widthMm - el.width) / 2);
        if (position === 'right') patch.x = roundMm(d.canvas.widthMm - el.width - pad);
        if (position === 'top') patch.y = pad;
        if (position === 'middle') patch.y = roundMm((d.canvas.heightMm - el.height) / 2);
        if (position === 'bottom') patch.y = roundMm(d.canvas.heightMm - el.height - pad);
        this.mutateDesign(curr => ({
            ...curr,
            elements: curr.elements.map(item =>
                item.id === el.id ? clampElementToCanvas({ ...item, ...patch }, curr.canvas.widthMm, curr.canvas.heightMm) : item
            )
        }));
    }

    alignMultiple(position: LabelSelectionAlignment): void {
        const editable = this.selectedElements().filter(e => !e.locked);
        if (editable.length < 2) return;
        this.pushHistory();
        const map = alignSelection(editable, position);
        this.mutateDesign(d => ({
            ...d,
            elements: d.elements.map(el => {
                const moved = map.get(el.id);
                return moved ? clampElementToCanvas({ ...el, x: moved.x, y: moved.y }, d.canvas.widthMm, d.canvas.heightMm) : el;
            })
        }));
    }

    distributeMultiple(direction: LabelDistributionDirection): void {
        const editable = this.selectedElements().filter(e => !e.locked);
        if (editable.length < 3) return;
        this.pushHistory();
        const map = distributeSelection(editable, direction);
        this.mutateDesign(d => ({
            ...d,
            elements: d.elements.map(el => {
                const moved = map.get(el.id);
                return moved ? clampElementToCanvas({ ...el, x: moved.x, y: moved.y }, d.canvas.widthMm, d.canvas.heightMm) : el;
            })
        }));
    }

    applySafeCodeSize(el: LabelElementDefinition): void {
        const d = this.design();
        if (!d || el.locked) return;
        const { minQr, minBarcodeWidth, minBarcodeHeight } = getMinimumReadableSizes(
            this.activeMediaSize(),
            d.canvas.widthMm,
            d.canvas.heightMm
        );
        this.pushHistory();
        this.mutateDesign(curr => ({
            ...curr,
            elements: curr.elements.map(item => {
                if (item.id !== el.id) return item;
                if (item.type === 'qr') {
                    const side = Math.max(minQr, Math.min(curr.canvas.widthMm - 2, curr.canvas.heightMm - 2, item.width));
                    return clampElementToCanvas({ ...item, width: side, height: side, rotation: 0 }, curr.canvas.widthMm, curr.canvas.heightMm);
                }
                return clampElementToCanvas(
                    {
                        ...item,
                        width: Math.max(minBarcodeWidth, item.width),
                        height: Math.max(minBarcodeHeight, item.height)
                    },
                    curr.canvas.widthMm,
                    curr.canvas.heightMm
                );
            })
        }));
    }

    duplicateSelected(): void {
        const d = this.design();
        const list = this.selectedElements();
        if (!d || !list.length) return;
        this.pushHistory();
        let maxZ = d.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
        const clones = list.map(el =>
            clampElementToCanvas(
                {
                    ...el,
                    id: `${el.type}-${Math.random().toString(36).slice(2, 8)}`,
                    x: el.x + 2,
                    y: el.y + 2,
                    locked: false,
                    zIndex: ++maxZ,
                    properties: { ...el.properties }
                },
                d.canvas.widthMm,
                d.canvas.heightMm
            )
        );
        this.mutateDesign(curr => ({ ...curr, elements: [...curr.elements, ...clones] }));
        this.selectedIds.set(clones.map(c => c.id));
    }

    toggleLock(id: string): void {
        this.pushHistory();
        this.mutateDesign(d => ({
            ...d,
            elements: d.elements.map(el => (el.id === id ? { ...el, locked: !el.locked } : el))
        }));
    }

    toggleVisible(id: string): void {
        this.pushHistory();
        this.mutateDesign(d => ({
            ...d,
            elements: d.elements.map(el => (el.id === id ? { ...el, visible: !el.visible } : el))
        }));
    }

    moveLayer(id: string, to: 'front' | 'back'): void {
        const d = this.design();
        if (!d) return;
        this.pushHistory();
        const targetZ =
            to === 'front'
                ? d.elements.reduce((m, e) => Math.max(m, e.zIndex), 0) + 1
                : Math.max(0, d.elements.reduce((m, e) => Math.min(m, e.zIndex), 1) - 1);
        this.mutateDesign(curr => ({
            ...curr,
            elements: curr.elements.map(el => (el.id === id ? { ...el, zIndex: targetZ } : el))
        }));
    }

    isRequiredElement(el: LabelElementDefinition): boolean {
        const binding = el.properties.binding;
        if (!binding) return false;
        const required = this.fields().some(f => f.key === binding && f.required);
        if (!required) return false;
        // Solo se protege si es el último elemento visible con ese dato obligatorio
        const count = this.design()?.elements.filter(e => e.visible && e.properties.binding === binding).length ?? 0;
        return count <= 1;
    }

    removeSelected(): void {
        const removable = this.selectedElements().filter(e => !e.locked && !this.isRequiredElement(e));
        if (!removable.length) {
            this.toast.info('Los datos obligatorios o bloqueados están protegidos.');
            return;
        }
        const removeSet = new Set(removable.map(e => e.id));
        this.pushHistory();
        this.mutateDesign(d => ({ ...d, elements: d.elements.filter(e => !removeSet.has(e.id)) }));
        this.selectedIds.set([]);
    }

    async renameActiveTemplate(): Promise<void> {
        const tpl = this.activeTemplate();
        const nextName = this.editingMetaName().trim();
        if (!tpl || !nextName || nextName === tpl.name) return;
        try {
            const updated = await firstValueFrom(this.api.updateLabelTemplateMeta(tpl.id, { name: nextName, description: tpl.description }));
            this.activeTemplate.set(updated);
            this.templatesChanged.emit();
            this.toast.success('Nombre actualizado.');
        } catch (err: unknown) {
            const msg = (err as { error?: { message?: string } })?.error?.message;
            this.editingMetaName.set(tpl.name);
            this.toast.error(msg || 'No pudimos renombrar la plantilla.');
        }
    }

    async saveDraft(andPublish = false): Promise<void> {
        const tpl = this.activeTemplate();
        const d = this.design();
        if (!tpl || !d || this.saving() || this.publishing()) return;

        if (this.errorIssues().length > 0) {
            this.toast.warning(this.errorIssues()[0].message);
            return;
        }

        this.saving.set(true);
        try {
            const saved = await firstValueFrom(
                this.api.saveLabelTemplateDraft(tpl.id, {
                    designJson: JSON.stringify(d),
                    expectedRevision: tpl.draftVersion.revision
                })
            );
            this.activeTemplate.set(saved);

            if (andPublish) {
                this.publishing.set(true);
                const published = await firstValueFrom(this.api.publishLabelTemplate(saved.id));
                this.activeTemplate.set(published);
                this.dirty.set(false);
                this.toast.success(`Versión ${published.publishedVersion?.versionNumber ?? ''} publicada y lista para imprimir.`);
                this.templatesChanged.emit();
            } else {
                this.dirty.set(false);
                this.toast.success('Borrador guardado.');
            }
        } catch (err: unknown) {
            const body = (err as { error?: { message?: string; errors?: string[] } })?.error;
            this.toast.error(body?.errors?.[0] || body?.message || 'No se pudo guardar el diseño.');
        } finally {
            this.saving.set(false);
            this.publishing.set(false);
        }
    }

    async restoreVersion(version: LabelTemplateVersionHistoryDto): Promise<void> {
        const tpl = this.activeTemplate();
        if (!tpl) return;
        try {
            const restored = await firstValueFrom(this.api.restoreLabelTemplateVersion(tpl.id, version.id));
            this.mountEditorTemplate(restored);
            this.toast.success(`Versión v${version.versionNumber} restaurada en el borrador.`);
        } catch {
            this.toast.error('No pudimos restaurar esa versión.');
        }
    }

    async testOutput(action: 'print' | 'pdf' | 'share-pdf' | 'png'): Promise<void> {
        const d = this.design();
        const tpl = this.activeTemplate();
        if (!d || !tpl) return;
        try {
            const settings = { ...this.printer.settings(), colorMode: this.previewColorMode() };
            const canvas = await this.printer.renderDesign(d, {
                data: getSampleData(this.activeKind(), this.theme.name()),
                assetUrls: new Map(this.assets().map(a => [a.id, a.url])),
                dpi: settings.dpi,
                colorMode: settings.colorMode
            });
            const pages = this.printer.buildPrintablePages([canvas], d.canvas.widthMm, d.canvas.heightMm, 1, settings);
            const title = `Prueba-${tpl.name}`;
            if (action === 'print') {
                await this.printer.printPages(pages, title);
            } else if (action === 'pdf') {
                this.printer.downloadPdf(pages, title);
                this.toast.success('PDF de prueba descargado.');
            } else if (action === 'share-pdf') {
                const res = await this.printer.sharePages(pages, title, 'pdf');
                this.toast.success(res === 'shared' ? 'Compartido correctamente.' : 'PDF descargado.');
            } else {
                await this.printer.downloadPngPages(pages, title);
                this.toast.success('Imagen PNG descargada.');
            }
        } catch (err) {
            this.toast.error(err instanceof Error ? err.message : 'No pudimos generar la prueba.');
        }
    }

    // ── Helpers de presentación ──
    leftPct(el: LabelElementDefinition): number {
        const w = this.design()?.canvas.widthMm || 1;
        return (el.x / w) * 100;
    }

    topPct(el: LabelElementDefinition): number {
        const h = this.design()?.canvas.heightMm || 1;
        return (el.y / h) * 100;
    }

    widthPct(el: LabelElementDefinition): number {
        const w = this.design()?.canvas.widthMm || 1;
        return (el.width / w) * 100;
    }

    heightPct(el: LabelElementDefinition): number {
        const h = this.design()?.canvas.heightMm || 1;
        return (el.height / h) * 100;
    }

    elementTypeLabel(type: LabelElementType): string {
        const map: Record<LabelElementType, string> = {
            text: 'Texto',
            data: 'Dato',
            qr: 'QR',
            barcode: 'Barras',
            image: 'Imagen',
            shape: 'Marco',
            line: 'Línea'
        };
        return map[type];
    }

    elementDisplayName(el: LabelElementDefinition): string {
        if (el.type === 'text') return el.properties.text?.trim() || 'Texto libre';
        if (el.properties.binding) {
            return this.fields().find(f => f.key === el.properties.binding)?.label ?? el.properties.binding;
        }
        return this.elementTypeLabel(el.type);
    }

    kindShortLabel(kind: LabelTemplateKind): string {
        return kind === 'OrderPackage' ? 'Bolsa' : kind === 'InventoryBox' ? 'Caja' : 'Artículo';
    }

    kindIcon(kind: LabelTemplateKind): AppIconName {
        return kind === 'OrderPackage' ? 'shopping-bag' : kind === 'InventoryBox' ? 'box' : 'tag';
    }

    setAlign(el: LabelElementDefinition, align: LabelAlignment): void {
        this.updateProp(el.id, { align });
    }

    private schedulePreviewRender(
        design: LabelDesignDefinition,
        kind: LabelTemplateKind,
        assets: readonly LabelAssetDto[],
        colorMode: 'thermal' | 'color'
    ): void {
        if (this.renderTimer) clearTimeout(this.renderTimer);
        const version = ++this.renderVersion;
        this.renderTimer = setTimeout(() => {
            void this.printer
                .renderDesign(design, {
                    data: getSampleData(kind, this.theme.name()),
                    assetUrls: new Map(assets.map(a => [a.id, a.url])),
                    dpi: 203,
                    scale: 1.15,
                    colorMode
                })
                .then(canvas => {
                    if (version !== this.renderVersion) return;
                    this.previewDataUrl.set(canvas.toDataURL('image/png'));
                    this.renderError.set('');
                })
                .catch(err => {
                    if (version !== this.renderVersion) return;
                    this.renderError.set(err instanceof Error ? err.message : 'No pudimos renderizar la vista previa.');
                });
        }, 90);
    }
}
