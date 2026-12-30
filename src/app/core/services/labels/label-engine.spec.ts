import { describe, expect, it } from 'vitest';
import {
    DEFAULT_PRINTER_SETTINGS,
    GUIDED_PRINTER_PROFILES,
    LABEL_SIZE_PRESETS,
    alignSelection,
    computeSheetGrid,
    distributeSelection,
    resizeDesignCanvas,
    validateLabelDesign
} from './label-presets.util';
import { StreamingPdfBuilder, buildMultiPagePdf } from './label-pdf-builder';
import { StreamingZipBuilder, computeCrc32 } from './label-zip-builder';
import { buildEscPosCommand, buildTsplCommand, buildZplCommand } from './label-thermal-encoder';
import { UniversalLabelPrinterService } from './universal-label-printer.service';
import { LabelDesignDefinition } from '../../models';

function fakeCanvas(width: number, height: number): HTMLCanvasElement {
    const pixels = new Uint8ClampedArray(width * height * 4);
    pixels.fill(255);
    for (let x = 0; x < Math.min(8, width); x++) {
        pixels[x * 4] = 0;
        pixels[x * 4 + 1] = 0;
        pixels[x * 4 + 2] = 0;
    }
    return {
        width,
        height,
        getContext: () => ({
            getImageData: () => ({ data: pixels })
        }),
        toDataURL: () =>
            'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q=='
    } as unknown as HTMLCanvasElement;
}

describe('Motor Universal de Etiquetas', () => {
    it('calcula correctamente la imposición en hoja Carta y A4 aprovechando rotación óptima', () => {
        const grid50 = computeSheetGrid(50, 50, 'letter', 8, 4, true);
        expect(grid50.cols).toBe(3);
        expect(grid50.rows).toBe(4);
        expect(grid50.perPage).toBe(12);

        const grid80x50 = computeSheetGrid(80, 50, 'letter', 8, 4, true);
        expect(grid80x50.perPage).toBeGreaterThanOrEqual(8);
        expect(grid80x50.startXMm).toBeGreaterThanOrEqual(8);

        const grid4x6 = computeSheetGrid(101.6, 152.4, 'a4', 4, 2, true);
        expect(grid4x6.perPage).toBeGreaterThanOrEqual(2);
    });

    it('redimensiona proporcionalmente una etiqueta manteniendo el QR cuadrado y dentro del lienzo', () => {
        const design: LabelDesignDefinition = {
            schemaVersion: 1,
            canvas: { widthMm: 101.6, heightMm: 152.4, background: '#FFFFFF' },
            elements: [
                { id: 'c', type: 'data', x: 6, y: 20, width: 54, height: 14, rotation: 0, visible: true, zIndex: 2, properties: { binding: 'order.clientName', fontSize: 20 } },
                { id: 'n', type: 'data', x: 66, y: 20, width: 28, height: 14, rotation: 0, visible: true, zIndex: 2, properties: { binding: 'package.number', fontSize: 24 } },
                { id: 'q', type: 'qr', x: 66, y: 48, width: 28, height: 28, rotation: 0, visible: true, zIndex: 3, properties: { binding: 'package.qrCodeValue' } }
            ]
        };

        const resized = resizeDesignCanvas(design, 80, 50, 'Custom');
        expect(resized.canvas.widthMm).toBe(80);
        expect(resized.canvas.heightMm).toBe(50);

        const qr = resized.elements.find(e => e.type === 'qr')!;
        expect(qr.width).toBeCloseTo(qr.height, 1);
        expect(qr.x + qr.width).toBeLessThanOrEqual(80.05);
        expect(qr.y + qr.height).toBeLessThanOrEqual(50.05);

        const issues = validateLabelDesign(resized, 'OrderPackage', 'Custom');
        expect(issues.filter(i => i.severity === 'error')).toEqual([]);
    });

    it('ofrece 10 tamaños preset, 5 perfiles guiados y alinea/distribuye selecciones múltiples', () => {
        expect(LABEL_SIZE_PRESETS.length).toBeGreaterThanOrEqual(10);
        expect(GUIDED_PRINTER_PROFILES.length).toBe(5);

        const items = [
            { id: 'a', type: 'text' as const, x: 5, y: 10, width: 10, height: 6, rotation: 0, visible: true, zIndex: 1, properties: {} },
            { id: 'b', type: 'text' as const, x: 25, y: 20, width: 10, height: 6, rotation: 0, visible: true, zIndex: 1, properties: {} },
            { id: 'c', type: 'text' as const, x: 65, y: 40, width: 10, height: 6, rotation: 0, visible: true, zIndex: 1, properties: {} }
        ];

        const aligned = alignSelection(items, 'left');
        expect(aligned.get('b')?.x).toBe(5);
        expect(aligned.get('c')?.x).toBe(5);

        const distributed = distributeSelection(items, 'horizontal');
        expect(distributed.get('b')?.x).toBe(35);
    });

    it('construye un PDF 1-bit FlateDecode sin pérdida para 100 etiquetas en streaming reutilizando un canvas', () => {
        const builder = new StreamingPdfBuilder();
        const sharedCanvas = fakeCanvas(32, 16);
        for (let i = 0; i < 100; i++) {
            builder.addCanvasPage(sharedCanvas, 101.6, 152.4, true);
        }
        const pdfBytes = builder.finish();
        const text = new TextDecoder('latin1').decode(pdfBytes);

        expect(text.startsWith('%PDF-1.4')).toBe(true);
        expect(text).toContain('/Count 100');
        expect(text).toContain('/MediaBox [0 0 288 432]');
        expect(text).toContain('/ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /FlateDecode');
        expect(text).toContain('%%EOF');
    });

    it('construye PDF a color (DCTDecode JPEG) cuando monochrome es falso', () => {
        const pdfBytes = buildMultiPagePdf([
            { canvas: fakeCanvas(16, 16), widthMm: 50, heightMm: 50, monochrome: false }
        ]);
        const text = new TextDecoder('latin1').decode(pdfBytes);
        expect(text).toContain('/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode');
        expect(text).toContain('/MediaBox [0 0 141.73 141.73]');
    });

    it('empaqueta múltiples PNGs en un archivo ZIP estándar con CRC-32 válido', () => {
        expect(computeCrc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);

        const zip = new StreamingZipBuilder();
        zip.addFile('001-Mariana-B1.png', new Uint8Array([137, 80, 78, 71]));
        zip.addFile('002-Sofía-B2.png', new Uint8Array([137, 80, 78, 71, 13, 10]));
        const bytes = zip.finish();
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

        // Local file header PK\x03\x04
        expect(view.getUint32(0, true)).toBe(0x04034b50);
        // End of central directory PK\x05\x06 at the end (22 bytes)
        expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50);
        // Entry count = 2
        expect(view.getUint16(bytes.length - 12, true)).toBe(2);
    });

    it('recomienda la acción principal óptima según iOS, Android o PC y tipo de impresora', () => {
        const svc = new UniversalLabelPrinterService();

        const iosRoll = svc.getRecommendedAction({ ...DEFAULT_PRINTER_SETTINGS, paperMode: 'roll', printerProfileId: 'thermal-4x6' }, 'ios');
        expect(iosRoll.action).toBe('share-pdf');

        const iosSheet = svc.getRecommendedAction({ ...DEFAULT_PRINTER_SETTINGS, paperMode: 'letter', printerProfileId: 'home-sheet' }, 'ios');
        expect(iosSheet.action).toBe('print');

        const androidRawbt = svc.getRecommendedAction({ ...DEFAULT_PRINTER_SETTINGS, paperMode: 'roll', printerProfileId: 'generic-58-80' }, 'android');
        expect(androidRawbt.action).toBe('rawbt');

        const desktopPrint = svc.getRecommendedAction({ ...DEFAULT_PRINTER_SETTINGS, paperMode: 'roll', printerProfileId: 'thermal-4x6' }, 'desktop');
        expect(desktopPrint.action).toBe('print');
    });

    it('codifica comandos térmicos TSPL, ZPL y ESC/POS válidos para cualquier impresora', () => {
        const canvas = fakeCanvas(16, 8);

        const tspl = new TextDecoder('latin1').decode(buildTsplCommand(canvas, { widthMm: 80, heightMm: 50, copies: 2 }));
        expect(tspl).toContain('SIZE 80 mm,50 mm');
        expect(tspl).toContain('BITMAP 0,0,2,8,0,');
        expect(tspl).toContain('PRINT 2,1');

        const zpl = new TextDecoder('latin1').decode(buildZplCommand(canvas, { widthMm: 80, heightMm: 50, copies: 1 }));
        expect(zpl).toContain('^XA');
        expect(zpl).toContain('^PW16');
        expect(zpl).toContain('^LL8');
        expect(zpl).toContain('^GFA,16,16,2,FF00');
        expect(zpl).toContain('^XZ');

        const escpos = buildEscPosCommand(canvas);
        expect(escpos[0]).toBe(0x1b);
        expect(escpos[1]).toBe(0x40);
        expect(escpos).toContain(0x1d);
        expect(escpos).toContain(0x76);
    });
});
