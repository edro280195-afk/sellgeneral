/**
 * Codificadores universales para impresoras térmicas de cualquier marca:
 * - TSPL2 (Rollo, Munbyn, Jadens, Nelko, TSC, AIYIN, Xprinter, Gprinter, Phomemo PM-246S)
 * - ZPL II (Zebra GK420/ZD420/ZD421/LP2844, Rollo ZPL, RawBT)
 * - ESC/POS Raster GS v 0 (impresoras térmicas 58mm/80mm Bluetooth/USB y RawBT)
 */

export type ThermalProtocol = 'tspl' | 'zpl' | 'escpos';

export interface ThermalEncodeOptions {
    widthMm: number;
    heightMm: number;
    gapMm?: number;
    density?: number;
    copies?: number;
}

function canvasToMonochromeBits(canvas: HTMLCanvasElement, blackIsOne: boolean): {
    bitmap: Uint8Array;
    bytesPerRow: number;
    width: number;
    height: number;
} {
    const width = canvas.width;
    const height = canvas.height;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('No se pudo leer el mapa de bits de la etiqueta.');
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const bytesPerRow = (width + 7) >> 3;
    const bitmap = new Uint8Array(bytesPerRow * height);
    if (!blackIsOne) bitmap.fill(0xff);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const p = (y * width + x) * 4;
            const luma = 0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
            const isDark = luma < 128;
            const idx = y * bytesPerRow + (x >> 3);
            const mask = 1 << (7 - (x & 7));
            if (blackIsOne) {
                if (isDark) bitmap[idx] |= mask;
            } else {
                if (isDark) bitmap[idx] &= ~mask;
            }
        }
    }
    return { bitmap, bytesPerRow, width, height };
}

/** TSPL2 estándar (modo 0 sin comprimir — máxima compatibilidad con todas las térmicas TSPL). */
export function buildTsplCommand(canvas: HTMLCanvasElement, options: ThermalEncodeOptions): Uint8Array {
    // En TSPL BITMAP mode 0: bit 0 = negro, bit 1 = blanco
    const { bitmap, bytesPerRow, height } = canvasToMonochromeBits(canvas, false);
    const enc = new TextEncoder();
    const density = Math.max(1, Math.min(15, Math.round(options.density ?? 8)));
    const gap = Math.max(0, Math.min(10, options.gapMm ?? 2));
    const copies = Math.max(1, Math.min(100, Math.round(options.copies ?? 1)));

    const header = enc.encode(
        `SIZE ${Number(options.widthMm.toFixed(1))} mm,${Number(options.heightMm.toFixed(1))} mm\r\n` +
        `GAP ${gap} mm,0 mm\r\n` +
        `DENSITY ${density}\r\n` +
        `SPEED 4\r\nDIRECTION 1\r\nREFERENCE 0,0\r\nCLS\r\n` +
        `BITMAP 0,0,${bytesPerRow},${height},0,`
    );
    const footer = enc.encode(`\r\nPRINT ${copies},1\r\n`);
    const out = new Uint8Array(header.length + bitmap.length + footer.length);
    out.set(header, 0);
    out.set(bitmap, header.length);
    out.set(footer, header.length + bitmap.length);
    return out;
}

/** ZPL II universal (^GFA ASCII hex) compatible con Zebra, Rollo, RawBT y drivers ZPL. */
export function buildZplCommand(canvas: HTMLCanvasElement, options: ThermalEncodeOptions): Uint8Array {
    const { bitmap, bytesPerRow, width, height } = canvasToMonochromeBits(canvas, true);
    const totalBytes = bitmap.length;
    const hexChars: string[] = new Array(totalBytes);
    for (let i = 0; i < totalBytes; i++) {
        hexChars[i] = bitmap[i].toString(16).toUpperCase().padStart(2, '0');
    }
    const copies = Math.max(1, Math.min(100, Math.round(options.copies ?? 1)));
    const zpl =
        `^XA\r\n` +
        `^PW${width}\r\n` +
        `^LL${height}\r\n` +
        `^LH0,0\r\n` +
        `^FO0,0^GFA,${totalBytes},${totalBytes},${bytesPerRow},${hexChars.join('')}^FS\r\n` +
        `^PQ${copies}\r\n` +
        `^XZ\r\n`;
    return new TextEncoder().encode(zpl);
}

/** ESC/POS estándar GS v 0 (impresoras térmicas de 58mm / 80mm Bluetooth y USB). */
export function buildEscPosCommand(canvas: HTMLCanvasElement): Uint8Array {
    const { bitmap, bytesPerRow, height } = canvasToMonochromeBits(canvas, true);
    const init = new Uint8Array([0x1b, 0x40, 0x1b, 0x61, 0x01]); // ESC @ + center
    const header = new Uint8Array([
        0x1d,
        0x76,
        0x30,
        0x00,
        bytesPerRow & 0xff,
        (bytesPerRow >> 8) & 0xff,
        height & 0xff,
        (height >> 8) & 0xff
    ]);
    const feed = new Uint8Array([0x1b, 0x64, 0x03]); // Feed 3 lines
    const out = new Uint8Array(init.length + header.length + bitmap.length + feed.length);
    let offset = 0;
    out.set(init, offset);
    offset += init.length;
    out.set(header, offset);
    offset += header.length;
    out.set(bitmap, offset);
    offset += bitmap.length;
    out.set(feed, offset);
    return out;
}

export function encodeThermalJob(
    canvases: readonly HTMLCanvasElement[],
    protocol: ThermalProtocol,
    options: ThermalEncodeOptions
): Uint8Array {
    const chunks = canvases.map(canvas => {
        switch (protocol) {
            case 'tspl':
                return buildTsplCommand(canvas, options);
            case 'zpl':
                return buildZplCommand(canvas, options);
            case 'escpos':
                return buildEscPosCommand(canvas);
        }
    });
    const total = chunks.reduce((s, c) => s + c.length, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
    }
    return merged;
}
