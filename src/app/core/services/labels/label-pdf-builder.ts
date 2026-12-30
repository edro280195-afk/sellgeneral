import { deflate } from 'pako';

/**
 * Generador PDF 1.4 multipágina en streaming (cero dependencias pesadas).
 *
 * - Modo térmico (`monochrome: true`): codifica cada página como bitmap 1-bit
 *   `/DeviceGray /BitsPerComponent 1 /Filter /FlateDecode` (100% sin pérdida:
 *   QR y códigos de barras perfectamente nítidos, ~10-18 KB por etiqueta 4×6",
 *   100 etiquetas ≈ 1.5 MB y consumo mínimo de RAM en iPhone/Safari).
 * - Modo color (`monochrome: false`): codifica como `/DeviceRGB /DCTDecode` (JPEG 94%).
 * - Mantiene `/MediaBox` exacto en milímetros para AirPrint, Labelife, FlashLabel,
 *   Munbyn Print, Phomemo, Print Master, Jadens, Nelko, NIIMBOT, RawBT y PC.
 */

export interface PdfPageInput {
    canvas: HTMLCanvasElement;
    widthMm: number;
    heightMm: number;
    monochrome?: boolean;
}

interface EncodedPdfPage {
    widthPt: number;
    heightPt: number;
    pixelWidth: number;
    pixelHeight: number;
    monochrome: boolean;
    streamBytes: Uint8Array;
}

const MM_TO_PT = 72 / 25.4;

function asciiBytes(text: string): Uint8Array {
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) {
        out[i] = text.charCodeAt(i) & 0xff;
    }
    return out;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
    const comma = dataUrl.indexOf(',');
    const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
    const total = parts.reduce((sum, p) => sum + p.length, 0);
    const result = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        result.set(part, offset);
        offset += part.length;
    }
    return result;
}

/** Empaqueta el canvas a 1-bit monocromo (bit 1 = blanco, bit 0 = negro según PDF /DeviceGray) y comprime con zlib. */
function encodeCanvas1BitFlate(canvas: HTMLCanvasElement): Uint8Array | null {
    try {
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return null;
        const width = canvas.width;
        const height = canvas.height;
        const rgba = ctx.getImageData(0, 0, width, height).data;
        const bytesPerRow = (width + 7) >> 3;
        const packed = new Uint8Array(bytesPerRow * height);

        for (let y = 0; y < height; y++) {
            const rowOffset = y * bytesPerRow;
            const pixelRow = y * width;
            for (let x = 0; x < width; x++) {
                const p = (pixelRow + x) * 4;
                const luma = rgba[p] * 0.2126 + rgba[p + 1] * 0.7152 + rgba[p + 2] * 0.0722;
                if (luma > 128) {
                    packed[rowOffset + (x >> 3)] |= 1 << (7 - (x & 7));
                }
            }
        }
        return deflate(packed, { level: 6 });
    } catch {
        // Fallback seguro si un canvas fue contaminado por CORS
        return null;
    }
}

/**
 * Constructor en streaming: permite reutilizar un único HTMLCanvasElement para
 * 50, 100 o 200+ etiquetas sin acumular bitmaps gigantes en la RAM de iOS Safari.
 */
export class StreamingPdfBuilder {
    private readonly pages: EncodedPdfPage[] = [];

    get pageCount(): number {
        return this.pages.length;
    }

    addCanvasPage(
        canvas: HTMLCanvasElement,
        widthMm: number,
        heightMm: number,
        monochrome = false,
        jpegQuality = 0.94
    ): void {
        const widthPt = Number((widthMm * MM_TO_PT).toFixed(2));
        const heightPt = Number((heightMm * MM_TO_PT).toFixed(2));

        if (monochrome) {
            const flate = encodeCanvas1BitFlate(canvas);
            if (flate) {
                this.pages.push({
                    widthPt,
                    heightPt,
                    pixelWidth: canvas.width,
                    pixelHeight: canvas.height,
                    monochrome: true,
                    streamBytes: flate
                });
                return;
            }
        }

        const jpegBytes = dataUrlToBytes(canvas.toDataURL('image/jpeg', jpegQuality));
        this.pages.push({
            widthPt,
            heightPt,
            pixelWidth: canvas.width,
            pixelHeight: canvas.height,
            monochrome: false,
            streamBytes: jpegBytes
        });
    }

    finish(): Uint8Array {
        if (!this.pages.length) {
            throw new Error('Se necesita al menos una página para generar el PDF.');
        }

        const chunks: Uint8Array[] = [];
        const offsets: number[] = [];
        let cursor = 0;

        const push = (bytes: Uint8Array) => {
            chunks.push(bytes);
            cursor += bytes.length;
        };

        const startObj = (objNum: number) => {
            offsets[objNum] = cursor;
            push(asciiBytes(`${objNum} 0 obj\n`));
        };

        const endObj = () => {
            push(asciiBytes('\nendobj\n'));
        };

        // Cabecera PDF 1.4 con marcador binario
        push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

        const pageRefs = this.pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');

        // 1: Catalog
        startObj(1);
        push(asciiBytes('<< /Type /Catalog /Pages 2 0 R >>'));
        endObj();

        // 2: Pages
        startObj(2);
        push(asciiBytes(`<< /Type /Pages /Kids [${pageRefs}] /Count ${this.pages.length} >>`));
        endObj();

        this.pages.forEach((page, i) => {
            const pageObj = 3 + i * 3;
            const imgObj = 4 + i * 3;
            const cntObj = 5 + i * 3;

            startObj(pageObj);
            push(
                asciiBytes(
                    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.widthPt} ${page.heightPt}] ` +
                    `/Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${cntObj} 0 R >>`
                )
            );
            endObj();

            startObj(imgObj);
            const imgHeader = page.monochrome
                ? `<< /Type /XObject /Subtype /Image /Width ${page.pixelWidth} /Height ${page.pixelHeight} ` +
                  `/ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /FlateDecode /Length ${page.streamBytes.length} >>\nstream\n`
                : `<< /Type /XObject /Subtype /Image /Width ${page.pixelWidth} /Height ${page.pixelHeight} ` +
                  `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.streamBytes.length} >>\nstream\n`;
            push(asciiBytes(imgHeader));
            push(page.streamBytes);
            push(asciiBytes('\nendstream'));
            endObj();

            const contentStream = `q\n${page.widthPt} 0 0 ${page.heightPt} 0 0 cm\n/Im0 Do\nQ\n`;
            const contentBytes = asciiBytes(contentStream);
            startObj(cntObj);
            push(asciiBytes(`<< /Length ${contentBytes.length} >>\nstream\n`));
            push(contentBytes);
            push(asciiBytes('endstream'));
            endObj();
        });

        const totalObjects = 2 + this.pages.length * 3;
        const xrefOffset = cursor;
        let xref = `xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`;
        for (let objNum = 1; objNum <= totalObjects; objNum++) {
            xref += `${String(offsets[objNum]).padStart(10, '0')} 00000 n \n`;
        }
        xref += `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
        push(asciiBytes(xref));

        return concatBytes(chunks);
    }

    finishBlob(): Blob {
        const bytes = this.finish();
        return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    }
}

export function buildMultiPagePdf(pages: readonly PdfPageInput[], jpegQuality = 0.94): Uint8Array {
    const builder = new StreamingPdfBuilder();
    for (const page of pages) {
        builder.addCanvasPage(page.canvas, page.widthMm, page.heightMm, !!page.monochrome, jpegQuality);
    }
    return builder.finish();
}

export function buildMultiPagePdfBlob(pages: readonly PdfPageInput[], jpegQuality = 0.94): Blob {
    const bytes = buildMultiPagePdf(pages, jpegQuality);
    return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
