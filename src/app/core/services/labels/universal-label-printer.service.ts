import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Printer } from '@capgo/capacitor-printer';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import {
    InventoryLabelPrintDto,
    LabelAlignment,
    LabelDesignDefinition,
    LabelElementDefinition,
    LabelElementProperties,
    LabelPrintJobDto,
    LabelPrintPayloadDto
} from '../../models';
import {
    DEFAULT_PRINTER_SETTINGS,
    DevicePlatform,
    GUIDED_PRINTER_PROFILES,
    PrinterCalibrationSettings,
    PrinterProfileId,
    computeSheetGrid
} from './label-presets.util';
import { PdfPageInput, StreamingPdfBuilder, buildMultiPagePdfBlob } from './label-pdf-builder';
import { StreamingZipBuilder } from './label-zip-builder';
import { ThermalProtocol, encodeThermalJob } from './label-thermal-encoder';

const SETTINGS_STORAGE_KEY = 'nenis_universal_label_printer_v1';
const MAX_RAWBT_URI_BYTES = 1_100_000; // ~1.1 MB límite seguro para URI scheme rawbt:base64

export type UniversalOutputAction =
    | 'print'
    | 'pdf'
    | 'share-pdf'
    | 'share-png'
    | 'png'
    | 'rawbt'
    | 'tspl'
    | 'zpl'
    | 'escpos';

export interface RenderProgress {
    current: number;
    total: number;
    percent: number;
    stage: string;
}

export interface RenderLabelOptions {
    data: Readonly<Record<string, string>>;
    assetUrls?: ReadonlyMap<string, string>;
    dpi?: 203 | 300;
    colorMode?: 'thermal' | 'color';
    scale?: number;
    calibrationFrame?: boolean;
}

export interface PrintablePage {
    canvas: HTMLCanvasElement;
    widthMm: number;
    heightMm: number;
}

export interface RecommendedActionSpec {
    action: UniversalOutputAction;
    label: string;
    hint: string;
}

export interface StreamingBatchItem {
    data: Readonly<Record<string, string>>;
    filenameHint: string;
}

export interface StreamingBatchResult {
    deliveredVia: 'print' | 'pdf-viewer' | 'pdf-download' | 'shared' | 'png-download' | 'zip-download' | 'rawbt' | 'raw-download';
    pageCount: number;
    labelCount: number;
}

/**
 * Motor universal de renderizado e impresión para Neni's App.
 * Diseñado para manejar de 1 a 100+ etiquetas sin saturar la memoria de iPhone/Android:
 * reutiliza un único canvas en streaming, codifica PDF térmico en 1-bit sin pérdida (FlateDecode),
 * empaqueta PNGs múltiples en un solo `.ZIP` y soporta AirPrint, apps térmicas, RawBT y PC.
 */
@Injectable({ providedIn: 'root' })
export class UniversalLabelPrinterService {
    readonly settings = signal<PrinterCalibrationSettings>(this.loadSettings());
    readonly platform: DevicePlatform = this.detectPlatform();

    updateSettings(patch: Partial<PrinterCalibrationSettings>): void {
        this.settings.update(current => {
            const next: PrinterCalibrationSettings = {
                ...current,
                ...patch,
                offsetXMm: this.clampNumber(patch.offsetXMm ?? current.offsetXMm, -10, 10),
                offsetYMm: this.clampNumber(patch.offsetYMm ?? current.offsetYMm, -10, 10),
                sheetMarginMm: this.clampNumber(patch.sheetMarginMm ?? current.sheetMarginMm, 0, 25),
                sheetGapMm: this.clampNumber(patch.sheetGapMm ?? current.sheetGapMm, 0, 15),
                thermalDensity: Math.round(this.clampNumber(patch.thermalDensity ?? current.thermalDensity, 1, 15)),
                thermalGapMm: this.clampNumber(patch.thermalGapMm ?? current.thermalGapMm, 0, 10)
            };
            this.saveSettings(next);
            return next;
        });
    }

    applyGuidedProfile(profileId: PrinterProfileId): void {
        const profile = GUIDED_PRINTER_PROFILES.find(p => p.id === profileId);
        if (!profile) return;
        this.updateSettings({
            printerProfileId: profile.id,
            paperMode: profile.recommendedPaperMode,
            colorMode: profile.recommendedColorMode,
            dpi: 203,
            showCutGuides: profile.recommendedPaperMode !== 'roll',
            autoRotateOnSheet: true
        });
    }

    resetSettings(): void {
        this.settings.set({ ...DEFAULT_PRINTER_SETTINGS });
        this.saveSettings(DEFAULT_PRINTER_SETTINGS);
    }

    /** Devuelve la acción principal óptima según el dispositivo (iOS/Android/PC) y el tipo de impresora elegido. */
    getRecommendedAction(
        settings: PrinterCalibrationSettings = this.settings(),
        platform: DevicePlatform = this.platform
    ): RecommendedActionSpec {
        if (platform === 'ios') {
            if (settings.paperMode !== 'roll') {
                return {
                    action: 'print',
                    label: `🖨️ Imprimir en hoja ${settings.paperMode === 'letter' ? 'Carta' : 'A4'} (AirPrint)`,
                    hint: 'Abre el PDF exacto con guías de corte listo para AirPrint o guardar.'
                };
            }
            return {
                action: 'share-pdf',
                label: '📲 Abrir en tu app de impresora (PDF)',
                hint: 'Envía 1 solo PDF nítido a FlashLabel, Labelife, Munbyn, Phomemo, NIIMBOT o AirPrint.'
            };
        }

        if (platform === 'android') {
            if (settings.printerProfileId === 'generic-58-80' && settings.paperMode === 'roll') {
                return {
                    action: 'rawbt',
                    label: '⚡ Imprimir directo con RawBT (1 toque)',
                    hint: 'Manda todas tus etiquetas directo por Bluetooth/USB a tu térmica usando RawBT.'
                };
            }
            if (settings.paperMode === 'roll') {
                return {
                    action: 'share-pdf',
                    label: '📲 Abrir en tu app de impresora (PDF)',
                    hint: 'Envía 1 solo PDF multipágina a Labelife, Munbyn, Phomemo, NIIMBOT o RawBT.'
                };
            }
            return {
                action: 'print',
                label: `🖨️ Imprimir en hoja ${settings.paperMode === 'letter' ? 'Carta' : 'A4'}`,
                hint: 'Abre el diálogo de impresión Android o descarga el PDF exacto.'
            };
        }

        // Desktop (Windows / macOS)
        return {
            action: 'print',
            label:
                settings.paperMode === 'roll'
                    ? '🖨️ Imprimir ahora (Rollo)'
                    : `🖨️ Imprimir en hoja ${settings.paperMode === 'letter' ? 'Carta' : 'A4'}`,
            hint: 'Imprime directo en tu impresora USB/WiFi/Bluetooth instalada (escala 100%, sin márgenes).'
        };
    }

    parseDesign(designJson: string): LabelDesignDefinition {
        const parsed = JSON.parse(designJson) as LabelDesignDefinition;
        if (!parsed?.canvas || !Array.isArray(parsed.elements)) {
            throw new Error('La plantilla guardada no tiene un diseño válido.');
        }
        return parsed;
    }

    payloadToDataMap(payload: LabelPrintPayloadDto): Record<string, string> {
        return {
            'business.name': payload.businessName ?? '',
            'order.id': String(payload.order.id ?? ''),
            'order.clientName': payload.order.clientName ?? '',
            'order.phone': payload.order.phone ?? '',
            'order.address': payload.order.address ?? '',
            'order.itemSummary': payload.order.itemSummary ?? '',
            'order.deliveryInstructions': payload.order.deliveryInstructions ?? '',
            'package.number': String(payload.package.number ?? ''),
            'package.total': String(payload.package.total ?? ''),
            'package.qrCodeValue': payload.package.qrCodeValue ?? ''
        };
    }

    /**
     * Renderiza una etiqueta en un HTMLCanvasElement (opcionalmente reutilizable para streaming).
     */
    async renderDesign(
        design: LabelDesignDefinition,
        options: RenderLabelOptions,
        reuseCanvas?: HTMLCanvasElement
    ): Promise<HTMLCanvasElement> {
        const dpi = options.dpi ?? this.settings().dpi;
        const scale = options.scale ?? 1;
        const pixelsPerMm = (dpi / 25.4) * scale;
        const widthPx = Math.max(40, Math.round(design.canvas.widthMm * pixelsPerMm));
        const heightPx = Math.max(40, Math.round(design.canvas.heightMm * pixelsPerMm));

        const canvas = reuseCanvas ?? document.createElement('canvas');
        if (canvas.width !== widthPx) canvas.width = widthPx;
        if (canvas.height !== heightPx) canvas.height = heightPx;

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) throw new Error('El navegador no pudo inicializar el lienzo de impresión.');

        ctx.fillStyle = design.canvas.background || '#FFFFFF';
        ctx.fillRect(0, 0, widthPx, heightPx);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const colorMode = options.colorMode ?? this.settings().colorMode;
        const sorted = [...design.elements].filter(e => e.visible).sort((a, b) => a.zIndex - b.zIndex);

        for (const element of sorted) {
            await this.drawElement(ctx, element, pixelsPerMm, options, colorMode);
        }

        if (options.calibrationFrame) {
            this.drawCalibrationMarks(ctx, widthPx, heightPx, design.canvas.widthMm, design.canvas.heightMm, pixelsPerMm);
        }

        if (colorMode === 'thermal') {
            try {
                this.applyThermalMonochrome(ctx, widthPx, heightPx);
            } catch {
                // Imagen externa CORS-restricted: conservamos render limpio
            }
        }

        return canvas;
    }

    /** Aplica offset X/Y (mm) y rotación (0/90/180/270) reutilizando un canvas opcional para evitar picos de RAM. */
    applyCalibrationTransform(
        source: HTMLCanvasElement,
        widthMm: number,
        heightMm: number,
        settings: PrinterCalibrationSettings = this.settings(),
        reuseCanvas?: HTMLCanvasElement
    ): PrintablePage {
        const { offsetXMm, offsetYMm, rotation } = settings;
        if (!offsetXMm && !offsetYMm && rotation === 0) {
            return { canvas: source, widthMm, heightMm };
        }

        const swap = rotation === 90 || rotation === 270;
        const outWidthMm = swap ? heightMm : widthMm;
        const outHeightMm = swap ? widthMm : heightMm;
        const outW = swap ? source.height : source.width;
        const outH = swap ? source.width : source.height;
        const outCanvas = reuseCanvas ?? document.createElement('canvas');
        if (outCanvas.width !== outW) outCanvas.width = outW;
        if (outCanvas.height !== outH) outCanvas.height = outH;

        const ctx = outCanvas.getContext('2d', { alpha: false });
        if (!ctx) return { canvas: source, widthMm, heightMm };

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, outW, outH);

        const pxPerMm = outW / Math.max(1, outWidthMm);
        const dx = offsetXMm * pxPerMm;
        const dy = offsetYMm * pxPerMm;

        ctx.save();
        ctx.translate(outW / 2 + dx, outH / 2 + dy);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.drawImage(source, -source.width / 2, -source.height / 2);
        ctx.restore();

        return { canvas: outCanvas, widthMm: outWidthMm, heightMm: outHeightMm };
    }

    /**
     * Pipeline principal en STREAMING para 1 a 100+ etiquetas sin saturar la memoria móvil:
     * - Renderiza 1 etiqueta a la vez reutilizando el mismo canvas.
     * - Codifica PDF térmico en 1-bit sin pérdida (FlateDecode) para máxima nitidez y mínimo peso.
     * - Empaqueta múltiples PNGs en un solo `.zip` para evitar bloqueos de descargas múltiples.
     * - Soporta RawBT Android (1 toque), AirPrint iOS, Share Sheet y PC.
     */
    async exportOrderJobStreaming(
        job: LabelPrintJobDto,
        action: UniversalOutputAction,
        onProgress?: (p: RenderProgress) => void,
        settings: PrinterCalibrationSettings = this.settings()
    ): Promise<StreamingBatchResult> {
        const design = this.parseDesign(job.templateVersion.designJson);
        const assetUrls = new Map(job.assets.map(a => [a.id, a.url]));
        const items: StreamingBatchItem[] = job.items.map((item, idx) => ({
            data: this.payloadToDataMap(item.payload),
            filenameHint: `${String(idx + 1).padStart(3, '0')}-${this.safeFilename(item.payload.order.clientName)}-B${item.payload.package.number}`
        }));

        return this.exportBatchStreaming(
            {
                design,
                assetUrls,
                items,
                copies: job.copies,
                title: `Etiquetas-${items.length}-bolsas`
            },
            action,
            onProgress,
            settings
        );
    }

    async exportInventoryPrintStreaming(
        print: InventoryLabelPrintDto,
        title: string,
        action: UniversalOutputAction,
        onProgress?: (p: RenderProgress) => void,
        settings: PrinterCalibrationSettings = this.settings()
    ): Promise<StreamingBatchResult> {
        const design = this.parseDesign(print.templateVersion.designJson);
        const assetUrls = new Map(print.assets.map(a => [a.id, a.url]));
        return this.exportBatchStreaming(
            {
                design,
                assetUrls,
                items: [{ data: print.data, filenameHint: this.safeFilename(title) }],
                copies: print.copies,
                title
            },
            action,
            onProgress,
            settings
        );
    }

    async exportBatchStreaming(
        batch: {
            design: LabelDesignDefinition;
            assetUrls: ReadonlyMap<string, string>;
            items: readonly StreamingBatchItem[];
            copies: number;
            title: string;
        },
        action: UniversalOutputAction,
        onProgress?: (p: RenderProgress) => void,
        settings: PrinterCalibrationSettings = this.settings()
    ): Promise<StreamingBatchResult> {
        const copies = Math.max(1, Math.min(100, Math.round(batch.copies) || 1));
        const totalLabels = batch.items.length * copies;
        if (!totalLabels) throw new Error('No hay etiquetas para generar.');

        const emit = (current: number, stage: string) => {
            onProgress?.({
                current,
                total: totalLabels,
                percent: Math.min(100, Math.round((current / totalLabels) * 100)),
                stage
            });
        };

        const reuseLabelCanvas = document.createElement('canvas');
        const reuseTransformCanvas = document.createElement('canvas');
        const isMonochrome = settings.colorMode === 'thermal';

        // ── 1. Comandos crudos térmicos (TSPL / ZPL / ESC-POS) ──
        if (action === 'tspl' || action === 'zpl' || action === 'escpos') {
            const chunks: Uint8Array[] = [];
            for (let i = 0; i < batch.items.length; i++) {
                emit(i * copies + 1, `Codificando etiqueta ${i + 1} de ${batch.items.length}…`);
                await this.yieldUi();
                const canvas = await this.renderDesign(
                    batch.design,
                    { data: batch.items[i].data, assetUrls: batch.assetUrls, dpi: settings.dpi, colorMode: 'thermal' },
                    reuseLabelCanvas
                );
                const transformed = this.applyCalibrationTransform(
                    canvas,
                    batch.design.canvas.widthMm,
                    batch.design.canvas.heightMm,
                    settings,
                    reuseTransformCanvas
                );
                chunks.push(
                    encodeThermalJob([transformed.canvas], action, {
                        widthMm: transformed.widthMm,
                        heightMm: transformed.heightMm,
                        gapMm: settings.thermalGapMm,
                        density: settings.thermalDensity,
                        copies
                    })
                );
            }
            const merged = this.concatUint8(chunks);
            const ext = action === 'zpl' ? 'zpl' : action === 'tspl' ? 'tspl' : 'bin';
            this.triggerBlobDownload(new Blob([merged.buffer as ArrayBuffer], { type: 'application/octet-stream' }), `${this.safeFilename(batch.title)}.${ext}`);
            emit(totalLabels, 'Listo');
            return { deliveredVia: 'raw-download', pageCount: totalLabels, labelCount: totalLabels };
        }

        // ── 2. Imágenes PNG (1 archivo directo o .ZIP único para 2..100+ etiquetas) ──
        if (action === 'png' || action === 'share-png') {
            const pngEntries: { name: string; bytes: Uint8Array }[] = [];
            const pageCount = await this.streamPages(
                batch,
                copies,
                settings,
                reuseLabelCanvas,
                reuseTransformCanvas,
                emit,
                async (pageCanvas, _w, _h, pageIdx, hint) => {
                    const blob = await this.canvasToPngBlob(pageCanvas);
                    const bytes = new Uint8Array(await blob.arrayBuffer());
                    const name =
                        settings.paperMode === 'roll'
                            ? `${hint}.png`
                            : `Hoja-${String(pageIdx + 1).padStart(2, '0')}-${settings.paperMode}.png`;
                    pngEntries.push({ name, bytes });
                }
            );

            emit(totalLabels, 'Empaquetando imágenes…');
            if (pngEntries.length === 1) {
                const fileBlob = new Blob([pngEntries[0].bytes.buffer as ArrayBuffer], { type: 'image/png' });
                if (action === 'share-png') {
                    const shared = await this.tryShareFiles([new File([fileBlob], pngEntries[0].name, { type: 'image/png' })], batch.title);
                    if (shared) return { deliveredVia: 'shared', pageCount: 1, labelCount: totalLabels };
                }
                this.triggerBlobDownload(fileBlob, pngEntries[0].name);
                return { deliveredVia: 'png-download', pageCount: 1, labelCount: totalLabels };
            }

            // En share-png con <= 10 imágenes podemos compartirlas juntas en iOS/Android
            if (action === 'share-png' && pngEntries.length <= 10) {
                const files = pngEntries.map(e => new File([e.bytes.buffer as ArrayBuffer], e.name, { type: 'image/png' }));
                const shared = await this.tryShareFiles(files, batch.title);
                if (shared) return { deliveredVia: 'shared', pageCount, labelCount: totalLabels };
            }

            // Más de 1 PNG en descarga (o >10 en compartir): empaquetado único .ZIP para evitar bloqueos del navegador
            const zip = new StreamingZipBuilder();
            const usedNames = new Map<string, number>();
            for (const entry of pngEntries) {
                const seen = usedNames.get(entry.name) ?? 0;
                usedNames.set(entry.name, seen + 1);
                const uniqueName = seen === 0 ? entry.name : entry.name.replace(/\.png$/, `-${seen + 1}.png`);
                zip.addFile(uniqueName, entry.bytes);
            }
            const zipBlob = zip.finishBlob();
            const zipFilename = `${this.safeFilename(batch.title)}.zip`;
            if (action === 'share-png') {
                const sharedZip = await this.tryShareFiles([new File([zipBlob], zipFilename, { type: 'application/zip' })], batch.title);
                if (sharedZip) return { deliveredVia: 'shared', pageCount, labelCount: totalLabels };
            }
            this.triggerBlobDownload(zipBlob, zipFilename);
            return { deliveredVia: 'zip-download', pageCount, labelCount: totalLabels };
        }

        // ── 3. Salida PDF / Share PDF / RawBT / Print en STREAMING ──
        // Para impresión desktop pequeña (<= 24 páginas), mantenemos iframe HTML directo (diálogo instantáneo)
        const useDesktopDirectPrint =
            action === 'print' &&
            this.platform === 'desktop' &&
            !Capacitor.isNativePlatform() &&
            this.estimatePageCount(batch.design, totalLabels, settings) <= 24;

        if (useDesktopDirectPrint) {
            const dataUrls: { url: string; widthMm: number; heightMm: number }[] = [];
            const pageCount = await this.streamPages(
                batch,
                copies,
                settings,
                reuseLabelCanvas,
                reuseTransformCanvas,
                emit,
                async (pageCanvas, widthMm, heightMm) => {
                    dataUrls.push({ url: pageCanvas.toDataURL('image/png'), widthMm, heightMm });
                }
            );
            emit(totalLabels, 'Abriendo diálogo de impresión…');
            await this.printDataUrlsInIframe(dataUrls, batch.title);
            return { deliveredVia: 'print', pageCount, labelCount: totalLabels };
        }

        // Para PDF, Share PDF, RawBT, iOS AirPrint y lotes grandes (25–100+):
        // streaming 1-bit FlateDecode PDF → consumo mínimo de RAM y máxima nitidez
        const pdfBuilder = new StreamingPdfBuilder();
        const pageCount = await this.streamPages(
            batch,
            copies,
            settings,
            reuseLabelCanvas,
            reuseTransformCanvas,
            emit,
            async (pageCanvas, widthMm, heightMm) => {
                pdfBuilder.addCanvasPage(pageCanvas, widthMm, heightMm, isMonochrome, 0.94);
            }
        );

        emit(totalLabels, 'Armando documento PDF final…');
        const pdfBytes = pdfBuilder.finish();
        const pdfBlob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        const pdfFilename = `${this.safeFilename(batch.title)}.pdf`;

        if (action === 'pdf') {
            this.triggerBlobDownload(pdfBlob, pdfFilename);
            return { deliveredVia: 'pdf-download', pageCount, labelCount: totalLabels };
        }

        if (action === 'rawbt') {
            // RawBT en Android imprime PDFs multipágina en 1 toque vía `rawbt:base64,...`
            if (pdfBytes.length <= MAX_RAWBT_URI_BYTES) {
                const b64 = this.uint8ToBase64(pdfBytes);
                window.location.href = `rawbt:base64,${b64}`;
                return { deliveredVia: 'rawbt', pageCount, labelCount: totalLabels };
            }
            // Lotes muy grandes (>1.1 MB): usamos la hoja nativa para entregar el PDF intacto a RawBT
            const shared = await this.tryShareFiles([new File([pdfBlob], pdfFilename, { type: 'application/pdf' })], batch.title);
            if (shared) return { deliveredVia: 'shared', pageCount, labelCount: totalLabels };
            this.triggerBlobDownload(pdfBlob, pdfFilename);
            return { deliveredVia: 'pdf-download', pageCount, labelCount: totalLabels };
        }

        if (action === 'share-pdf') {
            const shared = await this.tryShareFiles([new File([pdfBlob], pdfFilename, { type: 'application/pdf' })], batch.title);
            if (shared) return { deliveredVia: 'shared', pageCount, labelCount: totalLabels };
            this.triggerBlobDownload(pdfBlob, pdfFilename);
            return { deliveredVia: 'pdf-download', pageCount, labelCount: totalLabels };
        }

        // action === 'print' en iOS, Android o lotes > 24 páginas en desktop
        if (Capacitor.isNativePlatform()) {
            // Capacitor plugin imprime HTML ligero o comparte PDF nativo
            const shared = await this.tryShareFiles([new File([pdfBlob], pdfFilename, { type: 'application/pdf' })], batch.title);
            if (shared) return { deliveredVia: 'shared', pageCount, labelCount: totalLabels };
        }

        const pdfUrl = URL.createObjectURL(pdfBlob);
        const popup = window.open(pdfUrl, '_blank');
        if (popup) {
            window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 120_000);
            return { deliveredVia: 'pdf-viewer', pageCount, labelCount: totalLabels };
        }

        // En PWA standalone iOS cuando el SO bloquea window.open: compartimos o descargamos el PDF para AirPrint inmediato
        URL.revokeObjectURL(pdfUrl);
        const sharedFallback = await this.tryShareFiles([new File([pdfBlob], pdfFilename, { type: 'application/pdf' })], batch.title);
        if (sharedFallback) return { deliveredVia: 'shared', pageCount, labelCount: totalLabels };
        this.triggerBlobDownload(pdfBlob, pdfFilename);
        return { deliveredVia: 'pdf-download', pageCount, labelCount: totalLabels };
    }

    /**
     * Genera páginas en streaming reutilizando un único canvas de etiqueta y un único canvas de hoja.
     */
    private async streamPages(
        batch: {
            design: LabelDesignDefinition;
            assetUrls: ReadonlyMap<string, string>;
            items: readonly StreamingBatchItem[];
        },
        copies: number,
        settings: PrinterCalibrationSettings,
        reuseLabelCanvas: HTMLCanvasElement,
        reuseTransformCanvas: HTMLCanvasElement,
        emit: (current: number, stage: string) => void,
        onPageReady: (canvas: HTMLCanvasElement, widthMm: number, heightMm: number, pageIndex: number, hint: string) => Promise<void>
    ): Promise<number> {
        const wMm = batch.design.canvas.widthMm;
        const hMm = batch.design.canvas.heightMm;

        if (settings.paperMode === 'roll') {
            let pageIndex = 0;
            let processed = 0;
            for (let i = 0; i < batch.items.length; i++) {
                const item = batch.items[i];
                emit(processed + 1, `Generando etiqueta ${processed + 1} de ${batch.items.length * copies}…`);
                await this.yieldUi();

                const rendered = await this.renderDesign(
                    batch.design,
                    { data: item.data, assetUrls: batch.assetUrls, dpi: settings.dpi, colorMode: settings.colorMode },
                    reuseLabelCanvas
                );
                const page = this.applyCalibrationTransform(rendered, wMm, hMm, settings, reuseTransformCanvas);

                for (let c = 0; c < copies; c++) {
                    const hint = copies > 1 ? `${item.filenameHint}-c${c + 1}` : item.filenameHint;
                    await onPageReady(page.canvas, page.widthMm, page.heightMm, pageIndex++, hint);
                    processed++;
                    if (copies > 1) {
                        emit(processed, `Generando etiqueta ${processed} de ${batch.items.length * copies}…`);
                    }
                }
            }
            return pageIndex;
        }

        // Modo hoja Carta / A4 en streaming (reutiliza un único sheetCanvas)
        const grid = computeSheetGrid(
            wMm,
            hMm,
            settings.paperMode,
            settings.sheetMarginMm,
            settings.sheetGapMm,
            settings.autoRotateOnSheet
        );
        const sheetDpi = Math.min(settings.dpi, 220);
        const pxPerMm = sheetDpi / 25.4;
        const sheetW = Math.round(grid.sheetWidthMm * pxPerMm);
        const sheetH = Math.round(grid.sheetHeightMm * pxPerMm);

        const sheetCanvas = document.createElement('canvas');
        sheetCanvas.width = sheetW;
        sheetCanvas.height = sheetH;
        const sheetCtx = sheetCanvas.getContext('2d', { alpha: false });
        if (!sheetCtx) throw new Error('No se pudo preparar el lienzo de la hoja.');

        const clearSheet = () => {
            sheetCtx.fillStyle = '#FFFFFF';
            sheetCtx.fillRect(0, 0, sheetW, sheetH);
        };

        clearSheet();
        let slotIndex = 0;
        let pageIndex = 0;
        let processed = 0;
        const offsetX = settings.offsetXMm * pxPerMm;
        const offsetY = settings.offsetYMm * pxPerMm;

        for (let i = 0; i < batch.items.length; i++) {
            const item = batch.items[i];
            emit(processed + 1, `Acomodando etiqueta ${processed + 1} de ${batch.items.length * copies}…`);
            await this.yieldUi();

            const rendered = await this.renderDesign(
                batch.design,
                { data: item.data, assetUrls: batch.assetUrls, dpi: settings.dpi, colorMode: settings.colorMode },
                reuseLabelCanvas
            );

            for (let c = 0; c < copies; c++) {
                const col = slotIndex % grid.cols;
                const row = Math.floor(slotIndex / grid.cols);
                const xPx = (grid.startXMm + col * (grid.cellWidthMm + grid.gapMm)) * pxPerMm + offsetX;
                const yPx = (grid.startYMm + row * (grid.cellHeightMm + grid.gapMm)) * pxPerMm + offsetY;
                const cellWPx = grid.cellWidthMm * pxPerMm;
                const cellHPx = grid.cellHeightMm * pxPerMm;

                sheetCtx.save();
                if (grid.rotated) {
                    sheetCtx.translate(xPx + cellWPx / 2, yPx + cellHPx / 2);
                    sheetCtx.rotate(Math.PI / 2);
                    sheetCtx.drawImage(rendered, -cellHPx / 2, -cellWPx / 2, cellHPx, cellWPx);
                } else {
                    sheetCtx.drawImage(rendered, xPx, yPx, cellWPx, cellHPx);
                }
                sheetCtx.restore();

                if (settings.showCutGuides) {
                    sheetCtx.save();
                    sheetCtx.strokeStyle = '#C7C7CC';
                    sheetCtx.lineWidth = Math.max(1, pxPerMm * 0.2);
                    sheetCtx.setLineDash([pxPerMm * 1.6, pxPerMm * 1.6]);
                    sheetCtx.strokeRect(xPx, yPx, cellWPx, cellHPx);
                    sheetCtx.restore();
                }

                slotIndex++;
                processed++;
                if (slotIndex >= grid.perPage) {
                    await onPageReady(sheetCanvas, grid.sheetWidthMm, grid.sheetHeightMm, pageIndex++, `hoja-${pageIndex}`);
                    clearSheet();
                    slotIndex = 0;
                    await this.yieldUi();
                }
            }
        }

        if (slotIndex > 0) {
            await onPageReady(sheetCanvas, grid.sheetWidthMm, grid.sheetHeightMm, pageIndex++, `hoja-${pageIndex}`);
        }
        return pageIndex;
    }

    /** Mantiene compatibilidad directa para vistas previas rápidas (1–4 etiquetas) y pruebas de calibración. */
    buildPrintablePages(
        labelCanvases: readonly HTMLCanvasElement[],
        labelWidthMm: number,
        labelHeightMm: number,
        copies = 1,
        settings: PrinterCalibrationSettings = this.settings()
    ): PrintablePage[] {
        const expanded: HTMLCanvasElement[] = [];
        const safeCopies = Math.max(1, Math.min(100, Math.round(copies) || 1));
        for (const canvas of labelCanvases) {
            for (let c = 0; c < safeCopies; c++) expanded.push(canvas);
        }
        if (!expanded.length) return [];

        if (settings.paperMode === 'roll') {
            return expanded.map(canvas => this.applyCalibrationTransform(canvas, labelWidthMm, labelHeightMm, settings));
        }

        const grid = computeSheetGrid(
            labelWidthMm,
            labelHeightMm,
            settings.paperMode,
            settings.sheetMarginMm,
            settings.sheetGapMm,
            settings.autoRotateOnSheet
        );
        const sheetDpi = Math.min(settings.dpi, 220);
        const pxPerMm = sheetDpi / 25.4;
        const sheetW = Math.round(grid.sheetWidthMm * pxPerMm);
        const sheetH = Math.round(grid.sheetHeightMm * pxPerMm);
        const pages: PrintablePage[] = [];

        for (let start = 0; start < expanded.length; start += grid.perPage) {
            const slice = expanded.slice(start, start + grid.perPage);
            const sheetCanvas = document.createElement('canvas');
            sheetCanvas.width = sheetW;
            sheetCanvas.height = sheetH;
            const ctx = sheetCanvas.getContext('2d', { alpha: false });
            if (!ctx) throw new Error('No se pudo armar la hoja de impresión.');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, sheetW, sheetH);

            const offsetX = settings.offsetXMm * pxPerMm;
            const offsetY = settings.offsetYMm * pxPerMm;

            slice.forEach((labelCanvas, index) => {
                const col = index % grid.cols;
                const row = Math.floor(index / grid.cols);
                const xPx = (grid.startXMm + col * (grid.cellWidthMm + grid.gapMm)) * pxPerMm + offsetX;
                const yPx = (grid.startYMm + row * (grid.cellHeightMm + grid.gapMm)) * pxPerMm + offsetY;
                const cellWPx = grid.cellWidthMm * pxPerMm;
                const cellHPx = grid.cellHeightMm * pxPerMm;

                ctx.save();
                if (grid.rotated) {
                    ctx.translate(xPx + cellWPx / 2, yPx + cellHPx / 2);
                    ctx.rotate(Math.PI / 2);
                    ctx.drawImage(labelCanvas, -cellHPx / 2, -cellWPx / 2, cellHPx, cellWPx);
                } else {
                    ctx.drawImage(labelCanvas, xPx, yPx, cellWPx, cellHPx);
                }
                ctx.restore();

                if (settings.showCutGuides) {
                    ctx.save();
                    ctx.strokeStyle = '#C7C7CC';
                    ctx.lineWidth = Math.max(1, pxPerMm * 0.2);
                    ctx.setLineDash([pxPerMm * 1.6, pxPerMm * 1.6]);
                    ctx.strokeRect(xPx, yPx, cellWPx, cellHPx);
                    ctx.restore();
                }
            });

            pages.push({ canvas: sheetCanvas, widthMm: grid.sheetWidthMm, heightMm: grid.sheetHeightMm });
        }
        return pages;
    }

    async renderOrderPrintJob(
        job: LabelPrintJobDto,
        settings: PrinterCalibrationSettings = this.settings()
    ): Promise<{ labelCanvases: HTMLCanvasElement[]; pages: PrintablePage[]; design: LabelDesignDefinition }> {
        const design = this.parseDesign(job.templateVersion.designJson);
        const assetUrls = new Map(job.assets.map(a => [a.id, a.url]));
        const first = job.items[0];
        const labelCanvases: HTMLCanvasElement[] = [];
        if (first) {
            labelCanvases.push(
                await this.renderDesign(design, {
                    data: this.payloadToDataMap(first.payload),
                    assetUrls,
                    dpi: settings.dpi,
                    colorMode: settings.colorMode
                })
            );
        }
        const pages = this.buildPrintablePages(labelCanvases, design.canvas.widthMm, design.canvas.heightMm, 1, settings);
        return { labelCanvases, pages, design };
    }

    async renderInventoryPrintJob(
        print: InventoryLabelPrintDto,
        settings: PrinterCalibrationSettings = this.settings()
    ): Promise<{ labelCanvases: HTMLCanvasElement[]; pages: PrintablePage[]; design: LabelDesignDefinition }> {
        const design = this.parseDesign(print.templateVersion.designJson);
        const assetUrls = new Map(print.assets.map(a => [a.id, a.url]));
        const canvas = await this.renderDesign(design, {
            data: print.data,
            assetUrls,
            dpi: settings.dpi,
            colorMode: settings.colorMode
        });
        const labelCanvases = [canvas];
        const pages = this.buildPrintablePages(labelCanvases, design.canvas.widthMm, design.canvas.heightMm, 1, settings);
        return { labelCanvases, pages, design };
    }

    async printPages(pages: readonly PrintablePage[], title: string): Promise<void> {
        if (!pages.length) throw new Error('No hay páginas para imprimir.');
        if (Capacitor.isNativePlatform()) {
            const html = this.buildExactPrintHtml(
                pages.map(p => ({ url: p.canvas.toDataURL('image/png'), widthMm: p.widthMm, heightMm: p.heightMm })),
                title
            );
            await Printer.printHtml({ html });
            return;
        }
        if (this.platform === 'ios') {
            const blob = buildMultiPagePdfBlob(
                pages.map(p => ({ ...p, monochrome: this.settings().colorMode === 'thermal' })),
                0.94
            );
            const url = URL.createObjectURL(blob);
            const popup = window.open(url, '_blank');
            if (popup) {
                window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
                return;
            }
            URL.revokeObjectURL(url);
            await this.sharePages(pages, title, 'pdf');
            return;
        }
        await this.printDataUrlsInIframe(
            pages.map(p => ({ url: p.canvas.toDataURL('image/png'), widthMm: p.widthMm, heightMm: p.heightMm })),
            title
        );
    }

    downloadPdf(pages: readonly PrintablePage[], filename: string): void {
        const monochrome = this.settings().colorMode === 'thermal';
        const pdfInputs: PdfPageInput[] = pages.map(p => ({
            canvas: p.canvas,
            widthMm: p.widthMm,
            heightMm: p.heightMm,
            monochrome
        }));
        const blob = buildMultiPagePdfBlob(pdfInputs, 0.94);
        this.triggerBlobDownload(blob, `${this.safeFilename(filename)}.pdf`);
    }

    async sharePages(pages: readonly PrintablePage[], filename: string, format: 'pdf' | 'png' = 'pdf'): Promise<'shared' | 'downloaded'> {
        if (!pages.length) throw new Error('No hay etiquetas para compartir.');
        const baseName = this.safeFilename(filename);

        if (format === 'pdf') {
            const blob = buildMultiPagePdfBlob(
                pages.map(p => ({ ...p, monochrome: this.settings().colorMode === 'thermal' })),
                0.94
            );
            const shared = await this.tryShareFiles([new File([blob], `${baseName}.pdf`, { type: 'application/pdf' })], filename);
            if (shared) return 'shared';
            this.triggerBlobDownload(blob, `${baseName}.pdf`);
            return 'downloaded';
        }

        const files = await Promise.all(
            pages.slice(0, 10).map(async (p, idx) => {
                const blob = await this.canvasToPngBlob(p.canvas);
                return new File([blob], `${baseName}${pages.length > 1 ? `-${idx + 1}` : ''}.png`, { type: 'image/png' });
            })
        );
        const shared = await this.tryShareFiles(files, filename);
        if (shared) return 'shared';
        await this.downloadPngPages(pages, filename);
        return 'downloaded';
    }

    async downloadPngPages(pages: readonly PrintablePage[], filename: string): Promise<void> {
        const baseName = this.safeFilename(filename);
        if (pages.length === 1) {
            const blob = await this.canvasToPngBlob(pages[0].canvas);
            this.triggerBlobDownload(blob, `${baseName}.png`);
            return;
        }
        const zip = new StreamingZipBuilder();
        for (let i = 0; i < pages.length; i++) {
            const blob = await this.canvasToPngBlob(pages[i].canvas);
            zip.addFile(`${baseName}-${String(i + 1).padStart(3, '0')}.png`, new Uint8Array(await blob.arrayBuffer()));
        }
        this.triggerBlobDownload(zip.finishBlob(), `${baseName}.zip`);
    }

    supportsWebBluetooth(): boolean {
        return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
    }

    async sendOrderJobViaWebBluetooth(
        job: LabelPrintJobDto,
        protocol: ThermalProtocol = 'tspl',
        onProgress?: (p: RenderProgress) => void
    ): Promise<void> {
        if (!this.supportsWebBluetooth()) {
            throw new Error('Tu navegador no soporta Web Bluetooth (usa Chrome en Android/PC o comparte el PDF a tu app térmica).');
        }
        const settings = this.settings();
        const design = this.parseDesign(job.templateVersion.designJson);
        const assetUrls = new Map(job.assets.map(a => [a.id, a.url]));
        const reuseLabel = document.createElement('canvas');
        const reuseTrans = document.createElement('canvas');
        const chunks: Uint8Array[] = [];

        for (let i = 0; i < job.items.length; i++) {
            onProgress?.({
                current: i + 1,
                total: job.items.length,
                percent: Math.round(((i + 1) / job.items.length) * 100),
                stage: `Preparando etiqueta Bluetooth ${i + 1} de ${job.items.length}…`
            });
            await this.yieldUi();
            const canvas = await this.renderDesign(
                design,
                { data: this.payloadToDataMap(job.items[i].payload), assetUrls, dpi: settings.dpi, colorMode: 'thermal' },
                reuseLabel
            );
            const transformed = this.applyCalibrationTransform(canvas, design.canvas.widthMm, design.canvas.heightMm, settings, reuseTrans);
            chunks.push(
                encodeThermalJob([transformed.canvas], protocol, {
                    widthMm: transformed.widthMm,
                    heightMm: transformed.heightMm,
                    gapMm: settings.thermalGapMm,
                    density: settings.thermalDensity,
                    copies: job.copies
                })
            );
        }

        const payload = this.concatUint8(chunks);
        await this.writeBlePayload(payload);
    }

    private async writeBlePayload(payload: Uint8Array): Promise<void> {
        const commonServices = [
            0x18f0,
            0xfff0,
            0xff00,
            0xae30,
            '000018f0-0000-1000-8000-00805f9b34fb',
            '0000fff0-0000-1000-8000-00805f9b34fb',
            '49535343-fe7d-4ae5-8fa9-9fafd205e455',
            'e7810a71-73ae-499d-8c15-faa9aef0c3f2'
        ];

        const bt = (navigator as unknown as {
            bluetooth: {
                requestDevice(opts: unknown): Promise<{
                    gatt?: {
                        connect(): Promise<{
                            getPrimaryServices(): Promise<Array<{
                                getCharacteristics(): Promise<Array<{
                                    properties: { write?: boolean; writeWithoutResponse?: boolean };
                                    writeValueWithoutResponse?(value: BufferSource): Promise<void>;
                                    writeValue?(value: BufferSource): Promise<void>;
                                }>>;
                            }>>;
                            disconnect(): void;
                        }>;
                    };
                }>;
            };
        }).bluetooth;

        const device = await bt.requestDevice({ acceptAllDevices: true, optionalServices: commonServices });
        const server = await device.gatt?.connect();
        if (!server) throw new Error('No se pudo conectar por Bluetooth con la impresora.');

        try {
            const services = await server.getPrimaryServices();
            let writableChar: {
                properties: { write?: boolean; writeWithoutResponse?: boolean };
                writeValueWithoutResponse?(value: BufferSource): Promise<void>;
                writeValue?(value: BufferSource): Promise<void>;
            } | null = null;

            for (const service of services) {
                const chars = await service.getCharacteristics().catch(() => []);
                const found = chars.find(c => c.properties.writeWithoutResponse || c.properties.write);
                if (found) {
                    writableChar = found;
                    break;
                }
            }

            if (!writableChar) {
                throw new Error('La impresora no expuso un canal BLE compatible. Prueba compartir el PDF a su app oficial.');
            }

            const chunkSize = 180;
            for (let offset = 0; offset < payload.length; offset += chunkSize) {
                const chunk = payload.slice(offset, Math.min(offset + chunkSize, payload.length));
                if (writableChar.properties.writeWithoutResponse && writableChar.writeValueWithoutResponse) {
                    await writableChar.writeValueWithoutResponse(chunk);
                } else if (writableChar.writeValue) {
                    await writableChar.writeValue(chunk);
                }
                await new Promise(res => setTimeout(res, 12));
            }
        } finally {
            try {
                server.disconnect();
            } catch {
                // ignore
            }
        }
    }

    private estimatePageCount(
        design: LabelDesignDefinition,
        totalLabels: number,
        settings: PrinterCalibrationSettings
    ): number {
        if (settings.paperMode === 'roll') return totalLabels;
        const g = computeSheetGrid(
            design.canvas.widthMm,
            design.canvas.heightMm,
            settings.paperMode,
            settings.sheetMarginMm,
            settings.sheetGapMm,
            settings.autoRotateOnSheet
        );
        return Math.ceil(totalLabels / g.perPage);
    }

    private async tryShareFiles(files: File[], title: string): Promise<boolean> {
        const shareData: ShareData = { files, title };
        if (typeof navigator === 'undefined' || !navigator.share) return false;
        if (navigator.canShare && !navigator.canShare(shareData)) return false;
        try {
            await navigator.share(shareData);
            return true;
        } catch (err) {
            if ((err as DOMException)?.name === 'AbortError') return true;
            return false;
        }
    }

    private async printDataUrlsInIframe(
        pages: readonly { url: string; widthMm: number; heightMm: number }[],
        title: string
    ): Promise<void> {
        const html = this.buildExactPrintHtml(pages, title);
        await new Promise<void>((resolve, reject) => {
            const iframe = document.createElement('iframe');
            iframe.setAttribute('aria-hidden', 'true');
            iframe.style.position = 'fixed';
            iframe.style.left = '-9999px';
            iframe.style.top = '0';
            iframe.style.width = '1px';
            iframe.style.height = '1px';
            iframe.style.border = '0';
            iframe.style.opacity = '0';
            document.body.appendChild(iframe);

            const doc = iframe.contentDocument;
            if (!doc) {
                iframe.remove();
                reject(new Error('El navegador no permitió preparar el documento de impresión.'));
                return;
            }
            doc.open();
            doc.write(html);
            doc.close();

            const waitImages = Promise.all(
                Array.from(doc.images).map(img =>
                    img.complete
                        ? Promise.resolve()
                        : new Promise<void>(res => {
                              img.addEventListener('load', () => res(), { once: true });
                              img.addEventListener('error', () => res(), { once: true });
                              window.setTimeout(res, 4000);
                          })
                )
            );

            void waitImages.then(() => {
                window.setTimeout(() => {
                    try {
                        iframe.contentWindow?.focus();
                        iframe.contentWindow?.print();
                        window.setTimeout(() => iframe.remove(), 2500);
                        resolve();
                    } catch {
                        iframe.remove();
                        reject(new Error('No pudimos abrir el diálogo de impresión del sistema.'));
                    }
                }, 150);
            });
        });
    }

    private buildExactPrintHtml(
        pages: readonly { url: string; widthMm: number; heightMm: number }[],
        title: string
    ): string {
        const first = pages[0];
        const escapedTitle = this.escapeHtml(title);
        const sections = pages
            .map(
                (p, idx) =>
                    `<section class="lbl-page${idx < pages.length - 1 ? ' page-break' : ''}" style="width:${p.widthMm}mm;height:${p.heightMm}mm;">` +
                    `<img src="${p.url}" alt="${escapedTitle}" style="width:${p.widthMm}mm;height:${p.heightMm}mm;">` +
                    `</section>`
            )
            .join('');

        return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapedTitle}</title>
        <style>
            @page { size: ${first.widthMm}mm ${first.heightMm}mm; margin: 0; }
            html, body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .lbl-page { margin: 0; padding: 0; overflow: hidden; display: block; }
            .page-break { break-after: page; page-break-after: always; }
            img { display: block; object-fit: fill; }
        </style></head><body>${sections}</body></html>`;
    }

    private async drawElement(
        ctx: CanvasRenderingContext2D,
        element: LabelElementDefinition,
        pixelsPerMm: number,
        options: RenderLabelOptions,
        colorMode: 'thermal' | 'color'
    ): Promise<void> {
        const x = element.x * pixelsPerMm;
        const y = element.y * pixelsPerMm;
        const width = element.width * pixelsPerMm;
        const height = element.height * pixelsPerMm;

        ctx.save();
        ctx.translate(x + width / 2, y + height / 2);
        ctx.rotate((element.rotation * Math.PI) / 180);
        ctx.translate(-width / 2, -height / 2);

        switch (element.type) {
            case 'text':
            case 'data':
                this.drawText(ctx, element, width, height, pixelsPerMm, options.data, colorMode);
                break;
            case 'qr':
                await this.drawQr(ctx, element, width, height, options.data);
                break;
            case 'barcode':
                this.drawBarcode(ctx, element, width, height, options.data);
                break;
            case 'image':
                await this.drawImage(ctx, element, width, height, options.assetUrls);
                break;
            case 'shape':
                this.drawShape(ctx, element, width, height, pixelsPerMm, colorMode);
                break;
            case 'line':
                this.drawLine(ctx, element, width, height, pixelsPerMm, colorMode);
                break;
        }
        ctx.restore();
    }

    private drawText(
        ctx: CanvasRenderingContext2D,
        element: LabelElementDefinition,
        width: number,
        height: number,
        pixelsPerMm: number,
        data: Readonly<Record<string, string>>,
        colorMode: 'thermal' | 'color'
    ): void {
        const props = element.properties;
        const fontSize = Math.max(4, props.fontSize ?? 12) * pixelsPerMm * 0.3528;
        const fontWeight = props.fontWeight ?? 600;
        const letterSpacing = (props.letterSpacing ?? 0) * pixelsPerMm * 0.3528;
        const text = this.resolveText(props, data);
        if (!text) return;

        ctx.fillStyle = colorMode === 'color' && props.color ? props.color : '#000000';
        ctx.font = `${fontWeight} ${fontSize}px 'Quicksand', Arial, Helvetica, sans-serif`;
        ctx.textBaseline = 'top';
        const align: LabelAlignment = props.align ?? 'left';
        ctx.textAlign = align;

        const alignX = align === 'center' ? width / 2 : align === 'right' ? width : 0;
        const lineHeight = Math.max(fontSize * 1.14, 1);
        const maxLines = Math.max(1, Math.floor(height / lineHeight));
        const lines = props.wrap
            ? this.wrapText(ctx, text, width, maxLines, letterSpacing)
            : text.split('\n').slice(0, maxLines);

        lines.forEach((line, idx) => {
            const y = idx * lineHeight;
            if (y + lineHeight > height + fontSize * 0.2) return;
            this.fillTextWithSpacing(ctx, line, alignX, y, letterSpacing, align);
        });
    }

    private async drawQr(
        ctx: CanvasRenderingContext2D,
        element: LabelElementDefinition,
        width: number,
        height: number,
        data: Readonly<Record<string, string>>
    ): Promise<void> {
        const value = this.resolveText(element.properties, data);
        if (!value) return;
        const side = Math.max(16, Math.floor(Math.min(width, height)));
        const dataUrl = await QRCode.toDataURL(value, {
            errorCorrectionLevel: element.properties.errorCorrection ?? 'M',
            margin: 1,
            width: side,
            color: { dark: '#000000', light: '#FFFFFF' }
        });
        const img = await this.loadImage(dataUrl);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, (width - side) / 2, (height - side) / 2, side, side);
    }

    private drawBarcode(
        ctx: CanvasRenderingContext2D,
        element: LabelElementDefinition,
        width: number,
        height: number,
        data: Readonly<Record<string, string>>
    ): void {
        const value = this.resolveText(element.properties, data);
        if (!value) return;
        const bc = document.createElement('canvas');
        try {
            JsBarcode(bc, value, {
                format: 'CODE128',
                lineColor: '#000000',
                background: '#FFFFFF',
                displayValue: !!element.properties.displayValue,
                margin: 0,
                width: 2,
                height: Math.max(24, Math.round(height))
            });
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(bc, 0, 0, width, height);
        } catch {
            // Valor temporal inválido durante edición
        }
    }

    private async drawImage(
        ctx: CanvasRenderingContext2D,
        element: LabelElementDefinition,
        width: number,
        height: number,
        assetUrls?: ReadonlyMap<string, string>
    ): Promise<void> {
        const assetId = element.properties.assetId;
        const url = assetId ? assetUrls?.get(assetId) : undefined;
        if (!url) return;
        try {
            const img = await this.loadImage(url);
            const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
            const dstRatio = width / Math.max(1, height);
            let drawW = width;
            let drawH = height;
            let drawX = 0;
            let drawY = 0;
            if (srcRatio > dstRatio) {
                drawH = width / srcRatio;
                drawY = (height - drawH) / 2;
            } else {
                drawW = height * srcRatio;
                drawX = (width - drawW) / 2;
            }
            ctx.drawImage(img, drawX, drawY, drawW, drawH);
        } catch {
            // Imagen no bloquea la etiqueta
        }
    }

    private drawShape(
        ctx: CanvasRenderingContext2D,
        element: LabelElementDefinition,
        width: number,
        height: number,
        pixelsPerMm: number,
        colorMode: 'thermal' | 'color'
    ): void {
        const p = element.properties;
        const radius = Math.max(0, p.radius ?? 0) * pixelsPerMm;
        ctx.fillStyle = colorMode === 'color' && p.fill ? p.fill : '#FFFFFF';
        ctx.strokeStyle = colorMode === 'color' && p.stroke ? p.stroke : '#000000';
        ctx.lineWidth = Math.max(0.2, p.strokeWidth ?? 0.4) * pixelsPerMm;
        ctx.beginPath();
        if (radius > 0 && typeof ctx.roundRect === 'function') {
            ctx.roundRect(0, 0, width, height, Math.min(radius, Math.min(width, height) / 2));
        } else {
            ctx.rect(0, 0, width, height);
        }
        ctx.fill();
        if (p.stroke !== 'none') ctx.stroke();
    }

    private drawLine(
        ctx: CanvasRenderingContext2D,
        element: LabelElementDefinition,
        width: number,
        height: number,
        pixelsPerMm: number,
        colorMode: 'thermal' | 'color'
    ): void {
        const p = element.properties;
        ctx.strokeStyle = colorMode === 'color' && (p.stroke || p.color) ? (p.stroke || p.color!) : '#000000';
        ctx.lineWidth = Math.max(0.25, p.strokeWidth ?? 0.4) * pixelsPerMm;
        if (p.style === 'dotted') ctx.setLineDash([pixelsPerMm * 0.8, pixelsPerMm * 1.2]);
        else if (p.style === 'dashed') ctx.setLineDash([pixelsPerMm * 2.2, pixelsPerMm * 1.4]);
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    private drawCalibrationMarks(
        ctx: CanvasRenderingContext2D,
        w: number,
        h: number,
        widthMm: number,
        heightMm: number,
        pxPerMm: number
    ): void {
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = Math.max(1, pxPerMm * 0.35);
        ctx.strokeRect(pxPerMm, pxPerMm, w - pxPerMm * 2, h - pxPerMm * 2);
        ctx.fillStyle = '#000000';
        ctx.font = `700 ${Math.max(12, Math.round(pxPerMm * 2.6))}px Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`PRUEBA ${widthMm}×${heightMm} mm`, w / 2, h - pxPerMm * 1.6);
        ctx.restore();
    }

    private applyThermalMonochrome(ctx: CanvasRenderingContext2D, width: number, height: number): void {
        const image = ctx.getImageData(0, 0, width, height);
        const data = image.data;
        const bayer = [
            [0, 8, 2, 10],
            [12, 4, 14, 6],
            [3, 11, 1, 9],
            [15, 7, 13, 5]
        ];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i = (y * width + x) * 4;
                const luma = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
                const threshold = 128 + (bayer[y & 3][x & 3] - 7.5) * 10;
                const v = luma > threshold ? 255 : 0;
                data[i] = v;
                data[i + 1] = v;
                data[i + 2] = v;
                data[i + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
    }

    private resolveText(props: LabelElementProperties, data: Readonly<Record<string, string>>): string {
        const raw = props.binding ? data[props.binding] ?? '' : props.text ?? '';
        return `${props.prefix ?? ''}${raw}${props.suffix ?? ''}`;
    }

    private wrapText(
        ctx: CanvasRenderingContext2D,
        text: string,
        maxWidth: number,
        maxLines: number,
        letterSpacing: number
    ): string[] {
        const lines: string[] = [];
        for (const paragraph of text.split('\n')) {
            const words = paragraph.split(/\s+/).filter(Boolean);
            let current = '';
            for (const word of words) {
                const candidate = current ? `${current} ${word}` : word;
                if (this.measureWithSpacing(ctx, candidate, letterSpacing) <= maxWidth || !current) {
                    current = candidate;
                    continue;
                }
                lines.push(current);
                current = word;
                if (lines.length >= maxLines) return this.ellipsize(lines, maxLines, ctx, maxWidth, letterSpacing);
            }
            if (current || !words.length) lines.push(current);
            if (lines.length >= maxLines) return this.ellipsize(lines, maxLines, ctx, maxWidth, letterSpacing);
        }
        return lines.slice(0, maxLines);
    }

    private ellipsize(
        lines: string[],
        maxLines: number,
        ctx: CanvasRenderingContext2D,
        maxWidth: number,
        letterSpacing: number
    ): string[] {
        const out = lines.slice(0, maxLines);
        if (!out.length) return out;
        let last = out[out.length - 1];
        while (last.length > 1 && this.measureWithSpacing(ctx, `${last}…`, letterSpacing) > maxWidth) {
            last = last.slice(0, -1);
        }
        out[out.length - 1] = `${last}…`;
        return out;
    }

    private fillTextWithSpacing(
        ctx: CanvasRenderingContext2D,
        text: string,
        x: number,
        y: number,
        letterSpacing: number,
        align: LabelAlignment
    ): void {
        if (!letterSpacing) {
            ctx.fillText(text, x, y);
            return;
        }
        const total = this.measureWithSpacing(ctx, text, letterSpacing);
        let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
        const orig = ctx.textAlign;
        ctx.textAlign = 'left';
        for (const ch of text) {
            ctx.fillText(ch, cursor, y);
            cursor += ctx.measureText(ch).width + letterSpacing;
        }
        ctx.textAlign = orig;
    }

    private measureWithSpacing(ctx: CanvasRenderingContext2D, text: string, letterSpacing: number): number {
        return ctx.measureText(text).width + Math.max(0, text.length - 1) * letterSpacing;
    }

    private loadImage(source: string): Promise<HTMLImageElement> {
        return new Promise((resolve, reject) => {
            const img = new Image();
            if (!source.startsWith('data:')) img.crossOrigin = 'anonymous';
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('No se pudo cargar la imagen.'));
            img.src = source;
        });
    }

    private canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => {
                if (blob) resolve(blob);
                else reject(new Error('No se pudo generar la imagen PNG.'));
            }, 'image/png');
        });
    }

    private triggerBlobDownload(blob: Blob, filename: string): void {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }

    private detectPlatform(): DevicePlatform {
        if (typeof navigator === 'undefined') return 'desktop';
        const ua = navigator.userAgent || '';
        if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
            return 'ios';
        }
        if (/Android/i.test(ua)) return 'android';
        return 'desktop';
    }

    private concatUint8(parts: readonly Uint8Array[]): Uint8Array {
        const total = parts.reduce((s, p) => s + p.length, 0);
        const out = new Uint8Array(total);
        let pos = 0;
        for (const p of parts) {
            out.set(p, pos);
            pos += p.length;
        }
        return out;
    }

    private uint8ToBase64(bytes: Uint8Array): string {
        const chunk = 0x8000;
        const parts: string[] = [];
        for (let i = 0; i < bytes.length; i += chunk) {
            parts.push(String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length))));
        }
        return btoa(parts.join(''));
    }

    private yieldUi(): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, 0));
    }

    private loadSettings(): PrinterCalibrationSettings {
        try {
            const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
            if (!raw) return { ...DEFAULT_PRINTER_SETTINGS };
            return { ...DEFAULT_PRINTER_SETTINGS, ...JSON.parse(raw) };
        } catch {
            return { ...DEFAULT_PRINTER_SETTINGS };
        }
    }

    private saveSettings(settings: PrinterCalibrationSettings): void {
        try {
            localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
        } catch {
            // modo privado
        }
    }

    private clampNumber(value: number, min: number, max: number): number {
        return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
    }

    private safeFilename(value: string): string {
        return value.replace(/[^a-z0-9áéíóúüñ_-]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'etiquetas-nenis';
    }

    private escapeHtml(value: string): string {
        return value.replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c] ?? c);
    }
}
