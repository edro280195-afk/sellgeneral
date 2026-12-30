import {
    LabelDesignDefinition,
    LabelElementDefinition,
    LabelElementType,
    LabelMediaSize,
    LabelTemplateKind
} from '../../models';

export interface LabelSizePreset {
    id: string;
    name: string;
    badge: string;
    widthMm: number;
    heightMm: number;
    mediaSize: LabelMediaSize;
    recommendedFor: string;
    popularPrinters: string;
}

export const MIN_LABEL_WIDTH_MM = 20;
export const MAX_LABEL_WIDTH_MM = 216;
export const MIN_LABEL_HEIGHT_MM = 15;
export const MAX_LABEL_HEIGHT_MM = 297;

/** Catálogo amplio de tamaños reales de etiquetas térmicas y adhesivas en México / LATAM. */
export const LABEL_SIZE_PRESETS: readonly LabelSizePreset[] = [
    {
        id: 'shipping-4x6',
        name: 'Envío estándar 4 × 6"',
        badge: '101.6 × 152.4 mm',
        widthMm: 101.6,
        heightMm: 152.4,
        mediaSize: 'Shipping4x6',
        recommendedFor: 'Bolsas grandes, paquetería y envíos completos',
        popularPrinters: 'Rollo, Munbyn, Jadens, Nelko, AIYIN E40, Phomemo PM-246S, Zebra'
    },
    {
        id: 'square-100x100',
        name: 'Cuadrada grande 4 × 4"',
        badge: '100 × 100 mm',
        widthMm: 100,
        heightMm: 100,
        mediaSize: 'Custom',
        recommendedFor: 'Bolsas boutique y paquetes medianos',
        popularPrinters: 'Térmicas 4" (100 mm) y hoja Carta / A4'
    },
    {
        id: 'medium-100x75',
        name: 'Bolsa mediana 4 × 3"',
        badge: '100 × 75 mm',
        widthMm: 100,
        heightMm: 75,
        mediaSize: 'Custom',
        recommendedFor: 'Entregas locales con QR y dirección clara',
        popularPrinters: 'Térmicas 4" (100 mm) y hoja Carta / A4'
    },
    {
        id: 'compact-100x50',
        name: 'Envío compacta 4 × 2"',
        badge: '100 × 50 mm',
        widthMm: 100,
        heightMm: 50,
        mediaSize: 'Custom',
        recommendedFor: 'Bolsas rápidas con nombre + QR + # de bolsa',
        popularPrinters: 'Munbyn, Rollo, Zebra, Brother QL-1100, hoja Carta / A4'
    },
    {
        id: 'thermal-80x50',
        name: 'Térmica 80 × 50 mm',
        badge: '80 × 50 mm',
        widthMm: 80,
        heightMm: 50,
        mediaSize: 'Custom',
        recommendedFor: 'Bolsas y cajas en impresoras de 80 mm',
        popularPrinters: 'Xprinter, Gprinter, Phomemo M220, Brother, 80 mm genéricas'
    },
    {
        id: 'thermal-70x40',
        name: 'Térmica mediana 70 × 40 mm',
        badge: '70 × 40 mm',
        widthMm: 70,
        heightMm: 40,
        mediaSize: 'Custom',
        recommendedFor: 'Bolsas pequeñas y organizadores',
        popularPrinters: 'Phomemo M220/M221, NIIMBOT B3S, térmicas 80 mm'
    },
    {
        id: 'square-50x50',
        name: 'Cuadrada 50 × 50 mm',
        badge: '50 × 50 mm',
        widthMm: 50,
        heightMm: 50,
        mediaSize: 'Square50x50',
        recommendedFor: 'Bolsas compactas, cajas NFC y stickers de marca',
        popularPrinters: 'NIIMBOT B1/B21, Phomemo M110/M220, térmicas 58 mm'
    },
    {
        id: 'mini-50x30',
        name: 'Mini térmica 50 × 30 mm',
        badge: '50 × 30 mm',
        widthMm: 50,
        heightMm: 30,
        mediaSize: 'Custom',
        recommendedFor: 'Artículos de bodega, precios y bolsas chicas',
        popularPrinters: 'NIIMBOT B1/B21, Phomemo M110, 58 mm genéricas'
    },
    {
        id: 'mini-40x30',
        name: 'Etiqueta chica 40 × 30 mm',
        badge: '40 × 30 mm',
        widthMm: 40,
        heightMm: 30,
        mediaSize: 'Custom',
        recommendedFor: 'Accesorios, joyería y control de inventario',
        popularPrinters: 'NIIMBOT B1/B21, Phomemo M110, 58 mm genéricas'
    },
    {
        id: 'sku-40x20',
        name: 'Código de barras 40 × 20 mm',
        badge: '40 × 20 mm',
        widthMm: 40,
        heightMm: 20,
        mediaSize: 'Custom',
        recommendedFor: 'SKU y códigos de barras pequeños',
        popularPrinters: 'NIIMBOT B1/D110, Phomemo M110, térmicas 58 mm'
    }
];

export type PaperMode = 'roll' | 'letter' | 'a4';
export type LabelColorMode = 'thermal' | 'color';
export type OutputRotation = 0 | 90 | 180 | 270;
export type PrinterProfileId = 'thermal-4x6' | 'mini-50' | 'generic-58-80' | 'home-sheet' | 'custom-any';
export type DevicePlatform = 'ios' | 'android' | 'desktop';

export interface GuidedPrinterProfile {
    id: PrinterProfileId;
    icon: string;
    title: string;
    brands: string;
    defaultPresetId: string;
    recommendedPaperMode: PaperMode;
    recommendedColorMode: LabelColorMode;
    tipIos: string;
    tipAndroid: string;
    tipDesktop: string;
}

export const GUIDED_PRINTER_PROFILES: readonly GuidedPrinterProfile[] = [
    {
        id: 'thermal-4x6',
        icon: 'package',
        title: 'Térmica de envíos 4×6"',
        brands: 'Munbyn, Rollo, AIYIN E40, Jadens, Nelko, Phomemo PM-246S, Zebra',
        defaultPresetId: 'shipping-4x6',
        recommendedPaperMode: 'roll',
        recommendedColorMode: 'thermal',
        tipIos: 'Te generamos 1 solo PDF exacto con todas tus etiquetas (1 o 100). Toca “Abrir en tu app” y elige FlashLabel, Labelife, Munbyn o AirPrint.',
        tipAndroid: 'Abre el PDF directo en tu app de impresora o imprímelo por RawBT / Mopria de un solo jalón.',
        tipDesktop: 'Imprime directo por USB/WiFi/Bluetooth al tamaño 4×6" (escala 100%, sin márgenes).'
    },
    {
        id: 'mini-50',
        icon: 'tag',
        title: 'Mini térmica portátil (50 mm)',
        brands: 'NIIMBOT B1 / B21 / B3S, Phomemo M110 / M220, etiquetas 50×50 o 50×30',
        defaultPresetId: 'square-50x50',
        recommendedPaperMode: 'roll',
        recommendedColorMode: 'thermal',
        tipIos: 'Mandamos PDF nítido o paquete PNG listo para abrir en la app de NIIMBOT o Print Master.',
        tipAndroid: 'Envía el PDF directo a NIIMBOT / Print Master o descarga el paquete ZIP de imágenes.',
        tipDesktop: 'Imprime directo por USB/Bluetooth en 50×50 o 50×30 mm, o descarga el PDF exacto.'
    },
    {
        id: 'generic-58-80',
        icon: 'zap',
        title: 'Térmica económica 58 / 80 mm',
        brands: 'Xprinter, Gprinter, térmicas Bluetooth/USB genéricas con RawBT',
        defaultPresetId: 'thermal-80x50',
        recommendedPaperMode: 'roll',
        recommendedColorMode: 'thermal',
        tipIos: 'Genera 1 solo PDF exacto listo para abrir en tu app térmica o imprimir desde compu.',
        tipAndroid: 'Con RawBT instalado puedes imprimir 1 o 100 etiquetas por Bluetooth en 1 solo toque.',
        tipDesktop: 'Imprime directo por sistema o descarga comandos TSPL / ESC-POS listos.'
    },
    {
        id: 'home-sheet',
        icon: 'printer',
        title: 'Impresora normal de casa (Carta / A4)',
        brands: 'HP, Epson, Canon, Brother láser o tinta (papel adhesivo o normal)',
        defaultPresetId: 'medium-100x75',
        recommendedPaperMode: 'letter',
        recommendedColorMode: 'color',
        tipIos: 'Acomodamos varias etiquetas por hoja Carta con líneas punteadas de corte listas para AirPrint.',
        tipAndroid: 'Acomodamos varias etiquetas por hoja Carta con guías de corte listas para Android Print o PDF.',
        tipDesktop: 'Imprime varias etiquetas por hoja Carta/A4 a color y con guías suaves para recortar.'
    },
    {
        id: 'custom-any',
        icon: 'ruler',
        title: 'Otra impresora o medida personalizada',
        brands: 'Cualquier tamaño de 20×15 mm hasta hoja completa',
        defaultPresetId: 'compact-100x50',
        recommendedPaperMode: 'roll',
        recommendedColorMode: 'thermal',
        tipIos: 'Crea tu medida exacta en milímetros y exporta 1 PDF sin pérdida listo para cualquier app.',
        tipAndroid: 'Crea tu medida exacta y envía por PDF, RawBT, impresión Android o Bluetooth.',
        tipDesktop: 'Usa cualquier medida en mm en rollo o acomodada automáticamente en Carta/A4.'
    }
];

export interface SheetFormatSpec {
    id: 'letter' | 'a4';
    name: string;
    widthMm: number;
    heightMm: number;
}

export const SHEET_FORMATS: Record<'letter' | 'a4', SheetFormatSpec> = {
    letter: { id: 'letter', name: 'Hoja Carta (215.9 × 279.4 mm)', widthMm: 215.9, heightMm: 279.4 },
    a4: { id: 'a4', name: 'Hoja A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 }
};

export interface PrinterCalibrationSettings {
    printerProfileId: PrinterProfileId | null;
    paperMode: PaperMode;
    colorMode: LabelColorMode;
    dpi: 203 | 300;
    offsetXMm: number;
    offsetYMm: number;
    rotation: OutputRotation;
    sheetMarginMm: number;
    sheetGapMm: number;
    showCutGuides: boolean;
    autoRotateOnSheet: boolean;
    thermalDensity: number;
    thermalGapMm: number;
}

export const DEFAULT_PRINTER_SETTINGS: PrinterCalibrationSettings = {
    printerProfileId: null,
    paperMode: 'roll',
    colorMode: 'thermal',
    dpi: 203,
    offsetXMm: 0,
    offsetYMm: 0,
    rotation: 0,
    sheetMarginMm: 8,
    sheetGapMm: 4,
    showCutGuides: true,
    autoRotateOnSheet: true,
    thermalDensity: 8,
    thermalGapMm: 2
};

export interface SheetGridLayout {
    sheetWidthMm: number;
    sheetHeightMm: number;
    cellWidthMm: number;
    cellHeightMm: number;
    cols: number;
    rows: number;
    perPage: number;
    rotated: boolean;
    startXMm: number;
    startYMm: number;
    gapMm: number;
}

/** Calcula cuántas etiquetas caben en una hoja Carta o A4 con centrado exacto y rotación óptima opcional. */
export function computeSheetGrid(
    labelWidthMm: number,
    labelHeightMm: number,
    paper: 'letter' | 'a4',
    marginMm = 8,
    gapMm = 4,
    autoRotate = true
): SheetGridLayout {
    const sheet = SHEET_FORMATS[paper];
    const safeMargin = Math.max(0, Math.min(25, marginMm));
    const safeGap = Math.max(0, Math.min(15, gapMm));
    const usableW = Math.max(10, sheet.widthMm - safeMargin * 2);
    const usableH = Math.max(10, sheet.heightMm - safeMargin * 2);

    const calc = (w: number, h: number) => {
        const cols = Math.max(1, Math.floor((usableW + safeGap) / (w + safeGap)));
        const rows = Math.max(1, Math.floor((usableH + safeGap) / (h + safeGap)));
        return { cols, rows, perPage: cols * rows };
    };

    const normal = calc(labelWidthMm, labelHeightMm);
    const flipped = autoRotate ? calc(labelHeightMm, labelWidthMm) : { cols: 0, rows: 0, perPage: 0 };

    // Solo rota si la orientación girada realmente cabe en la hoja y da más etiquetas por hoja
    const fitsFlipped = labelHeightMm <= usableW && labelWidthMm <= usableH;
    const useFlipped = autoRotate && fitsFlipped && flipped.perPage > normal.perPage;

    const cols = useFlipped ? flipped.cols : normal.cols;
    const rows = useFlipped ? flipped.rows : normal.rows;
    const cellWidthMm = useFlipped ? labelHeightMm : labelWidthMm;
    const cellHeightMm = useFlipped ? labelWidthMm : labelHeightMm;

    const totalGridW = cols * cellWidthMm + (cols - 1) * safeGap;
    const totalGridH = rows * cellHeightMm + (rows - 1) * safeGap;

    return {
        sheetWidthMm: sheet.widthMm,
        sheetHeightMm: sheet.heightMm,
        cellWidthMm,
        cellHeightMm,
        cols,
        rows,
        perPage: cols * rows,
        rotated: useFlipped,
        startXMm: Math.max(safeMargin, (sheet.widthMm - totalGridW) / 2),
        startYMm: Math.max(safeMargin, (sheet.heightMm - totalGridH) / 2),
        gapMm: safeGap
    };
}

export interface LabelDataFieldDefinition {
    key: string;
    label: string;
    example: string;
    required?: boolean;
}

export const LABEL_FIELDS_BY_KIND: Record<LabelTemplateKind, LabelDataFieldDefinition[]> = {
    OrderPackage: [
        { key: 'business.name', label: 'Nombre de tu tienda', example: "Neni's Boutique" },
        { key: 'order.id', label: 'Número de pedido', example: '1254' },
        { key: 'order.clientName', label: 'Nombre de clienta', example: 'Mariana López', required: true },
        { key: 'order.phone', label: 'Teléfono', example: '867 123 4567' },
        { key: 'order.address', label: 'Dirección de entrega', example: 'Calle Mina 123, Centro' },
        { key: 'order.deliveryInstructions', label: 'Notas de entrega', example: 'Portón negro · tocar timbre' },
        { key: 'order.itemSummary', label: 'Contenido del pedido', example: '2 × Vaso térmico rosa\n1 × Bolsa tote' },
        { key: 'package.number', label: 'Número de bolsa', example: '1', required: true },
        { key: 'package.total', label: 'Total de bolsas', example: '3' },
        { key: 'package.qrCodeValue', label: 'QR de la bolsa', example: 'NN-ORD1254-PKG1', required: true }
    ],
    InventoryBox: [
        { key: 'business.name', label: 'Nombre de tu tienda', example: "Neni's Boutique" },
        { key: 'box.code', label: 'Código de caja', example: 'CAJA-07', required: true },
        { key: 'box.name', label: 'Nombre de caja', example: 'Temporada Primavera' },
        { key: 'box.location', label: 'Ubicación', example: 'Estante A · Nivel 2' },
        { key: 'box.nfcUrl', label: 'URL NFC / QR', example: 'app.nenisapp.com/caja/1/abc', required: true },
        { key: 'box.articleTypes', label: 'Tipos de artículo', example: '8' },
        { key: 'box.totalUnits', label: 'Piezas totales', example: '42' }
    ],
    InventoryItem: [
        { key: 'business.name', label: 'Nombre de tu tienda', example: "Neni's Boutique" },
        { key: 'item.name', label: 'Nombre de artículo', example: 'Vaso térmico rosa', required: true },
        { key: 'item.variant', label: 'Variante / Talla / Color', example: '500 ml · Rosa pastel' },
        { key: 'item.scannableCode', label: 'Código escaneable', example: 'NNI98AC7D1', required: true },
        { key: 'item.barcode', label: 'Código comercial', example: '7501234567890' },
        { key: 'item.labelCode', label: 'Código interno', example: 'NNI98AC7D1' },
        { key: 'item.quantity', label: 'Existencia', example: '12' },
        { key: 'item.boxCode', label: 'Código de caja', example: 'CAJA-07' },
        { key: 'item.boxName', label: 'Nombre de caja', example: 'Temporada Primavera' },
        { key: 'item.location', label: 'Ubicación', example: 'Estante A · Nivel 2' }
    ]
};

export function getSampleData(kind: LabelTemplateKind, storeName?: string): Record<string, string> {
    const entries = LABEL_FIELDS_BY_KIND[kind].map(f => [f.key, f.example]);
    const record = Object.fromEntries(entries);
    if (storeName?.trim()) {
        record['business.name'] = storeName.trim();
    }
    return record;
}

export function getMinimumReadableSizes(
    mediaSize: LabelMediaSize,
    widthMm: number,
    heightMm: number
): { minQr: number; minBarcodeWidth: number; minBarcodeHeight: number } {
    if (mediaSize === 'Square50x50') return { minQr: 20, minBarcodeWidth: 30, minBarcodeHeight: 10 };
    if (mediaSize === 'Shipping4x6') return { minQr: 28, minBarcodeWidth: 45, minBarcodeHeight: 10 };
    const minSide = Math.min(widthMm, heightMm);
    return {
        minQr: Math.max(10, Math.min(24, Math.floor(minSide * 0.3))),
        minBarcodeWidth: Math.max(18, Math.min(42, Math.floor(widthMm * 0.45))),
        minBarcodeHeight: minSide < 35 ? 6 : 8
    };
}

export interface LabelDesignIssue {
    severity: 'error' | 'warning';
    message: string;
    elementId?: string;
}

export function validateLabelDesign(
    design: LabelDesignDefinition,
    kind: LabelTemplateKind,
    mediaSize: LabelMediaSize
): LabelDesignIssue[] {
    const issues: LabelDesignIssue[] = [];
    const { widthMm, heightMm } = design.canvas;
    if (
        widthMm < MIN_LABEL_WIDTH_MM ||
        widthMm > MAX_LABEL_WIDTH_MM ||
        heightMm < MIN_LABEL_HEIGHT_MM ||
        heightMm > MAX_LABEL_HEIGHT_MM
    ) {
        issues.push({
            severity: 'error',
            message: `Las medidas deben estar entre ${MIN_LABEL_WIDTH_MM}×${MIN_LABEL_HEIGHT_MM} mm y ${MAX_LABEL_WIDTH_MM}×${MAX_LABEL_HEIGHT_MM} mm.`
        });
    }

    const { minQr, minBarcodeWidth, minBarcodeHeight } = getMinimumReadableSizes(mediaSize, widthMm, heightMm);
    const ids = new Set<string>();
    const bindings = new Set<string>();

    for (const el of design.elements) {
        if (!el.id || ids.has(el.id)) {
            issues.push({ severity: 'error', message: 'Hay elementos sin identificador único.', elementId: el.id });
        }
        ids.add(el.id);

        if (el.x < -0.05 || el.y < -0.05 || el.x + el.width > widthMm + 0.05 || el.y + el.height > heightMm + 0.05) {
            issues.push({ severity: 'error', message: 'Un elemento queda fuera del área de la etiqueta.', elementId: el.id });
        }
        if (el.visible && el.properties.binding) {
            bindings.add(el.properties.binding);
        }
        if (el.type === 'qr') {
            if (!el.visible || Math.min(el.width, el.height) < minQr - 0.05 || Math.abs(el.width - el.height) > 0.1) {
                issues.push({
                    severity: 'error',
                    message: `El QR visible debe ser cuadrado y medir al menos ${minQr} mm.`,
                    elementId: el.id
                });
            }
            if (Math.abs(el.rotation) > 0.05) {
                issues.push({
                    severity: 'error',
                    message: 'No gires el QR: pierde confiabilidad al escanear.',
                    elementId: el.id
                });
            }
            if (el.x < 1 || el.y < 1 || el.x + el.width > widthMm - 1 || el.y + el.height > heightMm - 1) {
                issues.push({
                    severity: 'warning',
                    message: 'Deja al menos 1 mm de margen alrededor del QR para mejor escaneo.',
                    elementId: el.id
                });
            }
        }
        if (el.type === 'barcode') {
            if (!el.visible || el.width < minBarcodeWidth - 0.05 || el.height < minBarcodeHeight - 0.05) {
                issues.push({
                    severity: 'error',
                    message: `El código de barras debe medir al menos ${minBarcodeWidth} × ${minBarcodeHeight} mm.`,
                    elementId: el.id
                });
            }
        }
        if (el.type === 'image' && !el.properties.assetId) {
            issues.push({ severity: 'error', message: 'Elige una imagen de la biblioteca.', elementId: el.id });
        }
    }

    const requiredFields = LABEL_FIELDS_BY_KIND[kind].filter(f => f.required);
    for (const req of requiredFields) {
        if (!bindings.has(req.key)) {
            issues.push({ severity: 'error', message: `Falta el dato obligatorio “${req.label}”.` });
        }
    }

    return issues;
}

export function clampElementToCanvas(
    element: LabelElementDefinition,
    widthMm: number,
    heightMm: number
): LabelElementDefinition {
    const minDim = element.type === 'line' ? 0.4 : 1;
    const width = roundMm(Math.min(Math.max(minDim, element.width), widthMm));
    const height = roundMm(Math.min(Math.max(minDim, element.height), heightMm));
    return {
        ...element,
        x: roundMm(Math.min(Math.max(0, element.x), Math.max(0, widthMm - width))),
        y: roundMm(Math.min(Math.max(0, element.y), Math.max(0, heightMm - height))),
        width,
        height,
        rotation: Math.max(-360, Math.min(360, Math.round(element.rotation)))
    };
}

/**
 * Redimensiona proporcionalmente todos los elementos al cambiar el tamaño del lienzo
 * (o girar orientación), conservando los QR cuadrados y dentro de los límites válidos.
 */
export function resizeDesignCanvas(
    design: LabelDesignDefinition,
    newWidthMm: number,
    newHeightMm: number,
    mediaSize: LabelMediaSize = 'Custom'
): LabelDesignDefinition {
    const targetW = roundMm(Math.max(MIN_LABEL_WIDTH_MM, Math.min(MAX_LABEL_WIDTH_MM, newWidthMm)));
    const targetH = roundMm(Math.max(MIN_LABEL_HEIGHT_MM, Math.min(MAX_LABEL_HEIGHT_MM, newHeightMm)));
    const oldW = Math.max(1, design.canvas.widthMm);
    const oldH = Math.max(1, design.canvas.heightMm);
    const sx = targetW / oldW;
    const sy = targetH / oldH;
    const scaleMin = Math.min(sx, sy);
    const { minQr, minBarcodeWidth, minBarcodeHeight } = getMinimumReadableSizes(mediaSize, targetW, targetH);

    const elements = design.elements.map(el => {
        let nextW = el.width * sx;
        let nextH = el.height * sy;
        let nextX = el.x * sx;
        let nextY = el.y * sy;

        if (el.type === 'qr') {
            const side = Math.max(minQr, Math.min(targetW - 2, targetH - 2, el.width * scaleMin));
            nextW = side;
            nextH = side;
        } else if (el.type === 'barcode') {
            nextW = Math.max(minBarcodeWidth, Math.min(targetW - 2, nextW));
            nextH = Math.max(minBarcodeHeight, Math.min(targetH - 2, nextH));
        } else if (el.type === 'line') {
            nextH = Math.max(0.4, el.height);
        }

        const props = { ...el.properties };
        if (typeof props.fontSize === 'number') {
            props.fontSize = Math.max(6, Math.min(48, Math.round(props.fontSize * scaleMin)));
        }

        return clampElementToCanvas(
            { ...el, x: nextX, y: nextY, width: nextW, height: nextH, properties: props },
            targetW,
            targetH
        );
    });

    return {
        ...design,
        canvas: { ...design.canvas, widthMm: targetW, heightMm: targetH },
        elements
    };
}

export function createNewElement(
    type: LabelElementType,
    widthMm: number,
    heightMm: number,
    kind: LabelTemplateKind,
    mediaSize: LabelMediaSize,
    assetId?: string
): LabelElementDefinition {
    const { minQr, minBarcodeWidth, minBarcodeHeight } = getMinimumReadableSizes(mediaSize, widthMm, heightMm);
    const defaultBinding =
        kind === 'InventoryBox' ? 'box.name' : kind === 'InventoryItem' ? 'item.name' : 'order.clientName';
    const qrBinding = kind === 'InventoryBox' ? 'box.nfcUrl' : 'package.qrCodeValue';
    const barcodeBinding = kind === 'InventoryItem' ? 'item.scannableCode' : 'package.qrCodeValue';

    const w =
        type === 'qr'
            ? Math.min(widthMm - 4, heightMm - 4, Math.max(minQr, Math.round(Math.min(widthMm, heightMm) * 0.35)))
            : type === 'barcode'
              ? Math.min(widthMm - 4, Math.max(minBarcodeWidth, Math.round(widthMm * 0.7)))
              : type === 'image'
                ? Math.min(widthMm * 0.35, heightMm * 0.35, 24)
                : Math.min(widthMm - 6, Math.max(20, Math.round(widthMm * 0.6)));
    const h =
        type === 'qr'
            ? w
            : type === 'barcode'
              ? Math.max(minBarcodeHeight, 10)
              : type === 'line'
                ? 0.5
                : type === 'image'
                  ? w
                  : Math.min(heightMm - 4, 10);

    const base: LabelElementDefinition = {
        id: `${type}-${Math.random().toString(36).slice(2, 8)}`,
        type,
        x: Math.max(2, (widthMm - w) / 2),
        y: Math.max(2, (heightMm - h) / 2),
        width: w,
        height: h,
        rotation: 0,
        visible: true,
        zIndex: 10,
        properties: {}
    };

    switch (type) {
        case 'text':
            base.properties = { text: 'Texto personalizado', fontSize: 12, fontWeight: 700, align: 'center', wrap: true, color: '#111111' };
            break;
        case 'data':
            base.properties = { binding: defaultBinding, fontSize: 12, fontWeight: 700, align: 'left', wrap: true, color: '#111111' };
            break;
        case 'qr':
            base.properties = { binding: qrBinding, errorCorrection: 'M' };
            break;
        case 'barcode':
            base.properties = { binding: barcodeBinding, format: 'CODE128', displayValue: false };
            break;
        case 'image':
            base.properties = { assetId, objectFit: 'contain' };
            break;
        case 'shape':
            base.properties = { shape: 'roundedRect', fill: '#FFFFFF', stroke: '#111111', strokeWidth: 0.4, radius: 2 };
            break;
        case 'line':
            base.properties = { stroke: '#111111', color: '#111111', strokeWidth: 0.4, style: 'solid' };
            break;
    }

    return clampElementToCanvas(base, widthMm, heightMm);
}

export type LabelSelectionAlignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type LabelDistributionDirection = 'horizontal' | 'vertical';

export function alignSelection(
    elements: readonly LabelElementDefinition[],
    position: LabelSelectionAlignment
): Map<string, { id: string; x: number; y: number }> {
    if (elements.length < 2) return new Map();
    const left = Math.min(...elements.map(e => e.x));
    const right = Math.max(...elements.map(e => e.x + e.width));
    const top = Math.min(...elements.map(e => e.y));
    const bottom = Math.max(...elements.map(e => e.y + e.height));
    return new Map(
        elements.map(e => [
            e.id,
            {
                id: e.id,
                x: roundMm(
                    position === 'left'
                        ? left
                        : position === 'center'
                          ? (left + right - e.width) / 2
                          : position === 'right'
                            ? right - e.width
                            : e.x
                ),
                y: roundMm(
                    position === 'top'
                        ? top
                        : position === 'middle'
                          ? (top + bottom - e.height) / 2
                          : position === 'bottom'
                            ? bottom - e.height
                            : e.y
                )
            }
        ])
    );
}

export function distributeSelection(
    elements: readonly LabelElementDefinition[],
    direction: LabelDistributionDirection
): Map<string, { id: string; x: number; y: number }> {
    if (elements.length < 3) return new Map();
    const ordered = [...elements].sort((a, b) => (direction === 'horizontal' ? a.x - b.x : a.y - b.y));
    const totalSize = ordered.reduce((sum, e) => sum + (direction === 'horizontal' ? e.width : e.height), 0);
    const first = ordered[0];
    const last = ordered[ordered.length - 1];
    const available =
        direction === 'horizontal'
            ? last.x + last.width - first.x - totalSize
            : last.y + last.height - first.y - totalSize;
    const gap = available / (ordered.length - 1);
    let cursor = direction === 'horizontal' ? first.x : first.y;
    const out = new Map<string, { id: string; x: number; y: number }>();
    for (const el of ordered) {
        out.set(el.id, {
            id: el.id,
            x: direction === 'horizontal' ? roundMm(cursor) : el.x,
            y: direction === 'vertical' ? roundMm(cursor) : el.y
        });
        cursor += (direction === 'horizontal' ? el.width : el.height) + gap;
    }
    return out;
}

export function roundMm(value: number): number {
    return Math.round(value * 100) / 100;
}
