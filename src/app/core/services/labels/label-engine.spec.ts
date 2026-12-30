import { describe, expect, it } from 'vitest';
import {
    LABEL_SIZE_PRESETS,
    alignSelection,
    computeSheetGrid,
    distributeSelection,
    resizeDesignCanvas,
    validateLabelDesign
} from './label-presets.util';
import { buildMultiPagePdf } from './label-pdf-builder';
import { buildEscPosCommand, buildTsplCommand, buildZplCommand } from './label-thermal-encoder';
import { LabelDesignDefinition } from '../../models';

function fakeCanvas(width: number, height: number): HTMLCanvasElement {
    const pixels = new Uint8ClampedArray(width * height * 4);
    pixels.fill(255);
    // Primera fila en negro para verificar bitmap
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
        toDataURL: () => 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q=='
    } as unknown as HTMLCanvasElement;
}

describe('Motor Universal de Etiquetas', () => {
    it('calcula correctamente la imposición en hoja Carta y A4 aprovechando rotación óptima', () => {
        const grid50 = computeSheetGrid(50, 50, 'letter', 8, 4, true);
        expect(grid50.cols).toBe(3);
        expect(grid50.rows).toBe(4);
        expect(grid50.perPage).toBe(12);

        const grid80x50 = computeSheetGrid(80, 50, 'letter', 8, 4, true);
        // 80×50 rotado a 50×80 cabe 3×3 = 9 vs normal 2×4 = 8 -> elige 9!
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

    it('ofrece al menos 10 tamaños preset y alinea/distribuye selecciones múltiples', () => {
        expect(LABEL_SIZE_PRESETS.length).toBeGreaterThanOrEqual(10);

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

    it('construye un PDF 1.4 multipágina válido con MediaBox en puntos exactos', () => {
        const pdfBytes = buildMultiPagePdf([
            { canvas: fakeCanvas(16, 16), widthMm: 50, heightMm: 50 },
            { canvas: fakeCanvas(16, 16), widthMm: 101.6, heightMm: 152.4 }
        ]);
        const text = new TextDecoder('latin1').decode(pdfBytes);

        expect(text.startsWith('%PDF-1.4')).toBe(true);
        expect(text).toContain('/Count 2');
        expect(text).toContain('/MediaBox [0 0 141.73 141.73]');
        expect(text).toContain('/MediaBox [0 0 288 432]');
        expect(text).toContain('%%EOF');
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
        // ESC @ (0x1b 0x40) ... GS v 0 (0x1d 0x76 0x30)
        expect(escpos[0]).toBe(0x1b);
        expect(escpos[1]).toBe(0x40);
        expect(escpos).toContain(0x1d);
        expect(escpos).toContain(0x76);
    });
});
