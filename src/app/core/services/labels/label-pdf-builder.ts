/**
 * Generador PDF 1.4 multipágina en TypeScript puro (cero dependencias externas).
 * Cada página respeta al milímetro exacto su `/MediaBox` (tanto rollos térmicos
 * como hojas Carta o A4), ideal para AirPrint, Labelife, Munbyn Print, Phomemo,
 * FlashLabel, Android Print Service y PC.
 */

export interface PdfPageInput {
    canvas: HTMLCanvasElement;
    widthMm: number;
    heightMm: number;
}

const MM_TO_PT = 72 / 25.4;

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

function asciiBytes(text: string): Uint8Array {
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) {
        out[i] = text.charCodeAt(i) & 0xff;
    }
    return out;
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

export function buildMultiPagePdf(pages: readonly PdfPageInput[], jpegQuality = 0.95): Uint8Array {
    if (!pages.length) {
        throw new Error('Se necesita al menos una página para generar el PDF.');
    }

    // Estructura de objetos:
    // 1: Catalog
    // 2: Pages
    // Por cada página i (0-indexed):
    //   pageObj = 3 + i * 3
    //   imgObj  = 4 + i * 3
    //   cntObj  = 5 + i * 3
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

    const pageRefs = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');

    // 1: Catalog
    startObj(1);
    push(asciiBytes('<< /Type /Catalog /Pages 2 0 R >>'));
    endObj();

    // 2: Pages
    startObj(2);
    push(asciiBytes(`<< /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >>`));
    endObj();

    pages.forEach((page, i) => {
        const pageObj = 3 + i * 3;
        const imgObj = 4 + i * 3;
        const cntObj = 5 + i * 3;

        const widthPt = Number((page.widthMm * MM_TO_PT).toFixed(2));
        const heightPt = Number((page.heightMm * MM_TO_PT).toFixed(2));
        const jpegDataUrl = page.canvas.toDataURL('image/jpeg', jpegQuality);
        const jpegBytes = dataUrlToBytes(jpegDataUrl);

        // Page object
        startObj(pageObj);
        push(
            asciiBytes(
                `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] ` +
                `/Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${cntObj} 0 R >>`
            )
        );
        endObj();

        // Image XObject (DCTDecode JPEG)
        startObj(imgObj);
        push(
            asciiBytes(
                `<< /Type /XObject /Subtype /Image /Width ${page.canvas.width} /Height ${page.canvas.height} ` +
                `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
            )
        );
        push(jpegBytes);
        push(asciiBytes('\nendstream'));
        endObj();

        // Content stream drawing the image full-bleed across the exact page dimensions
        const contentStream = `q\n${widthPt} 0 0 ${heightPt} 0 0 cm\n/Im0 Do\nQ\n`;
        const contentBytes = asciiBytes(contentStream);
        startObj(cntObj);
        push(asciiBytes(`<< /Length ${contentBytes.length} >>\nstream\n`));
        push(contentBytes);
        push(asciiBytes('endstream'));
        endObj();
    });

    const totalObjects = 2 + pages.length * 3;
    const xrefOffset = cursor;
    let xref = `xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`;
    for (let objNum = 1; objNum <= totalObjects; objNum++) {
        xref += `${String(offsets[objNum]).padStart(10, '0')} 00000 n \n`;
    }
    xref += `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    push(asciiBytes(xref));

    return concatBytes(chunks);
}

export function buildMultiPagePdfBlob(pages: readonly PdfPageInput[], jpegQuality = 0.95): Blob {
    const bytes = buildMultiPagePdf(pages, jpegQuality);
    return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
