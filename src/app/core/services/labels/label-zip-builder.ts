/**
 * Empaquetador ZIP estándar (PKWARE STORE + CRC-32 + UTF-8) sin dependencias externas.
 * Permite descargar 2, 50 o 100 etiquetas PNG en un solo archivo `.zip`
 * para que iOS, Android y Chrome jamás bloqueen descargas múltiples.
 */

interface ZipEntry {
    nameBytes: Uint8Array;
    data: Uint8Array;
    crc32: number;
    offset: number;
}

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
            c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table[i] = c >>> 0;
    }
    return table;
})();

export function computeCrc32(data: Uint8Array): number {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) {
        crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

export class StreamingZipBuilder {
    private readonly encoder = new TextEncoder();
    private readonly entries: ZipEntry[] = [];
    private readonly chunks: Uint8Array[] = [];
    private offset = 0;

    get count(): number {
        return this.entries.length;
    }

    addFile(filename: string, data: Uint8Array): void {
        const nameBytes = this.encoder.encode(filename);
        const crc = computeCrc32(data);
        const header = new Uint8Array(30 + nameBytes.length);
        const view = new DataView(header.buffer);

        view.setUint32(0, 0x04034b50, true); // Local file header signature
        view.setUint16(4, 20, true);         // Version needed (2.0)
        view.setUint16(6, 0x0800, true);     // UTF-8 filename flag
        view.setUint16(8, 0, true);          // Method 0 = STORE (PNG ya viene comprimido)
        view.setUint16(10, 0, true);         // Mod time
        view.setUint16(12, 0x5821, true);    // Mod date
        view.setUint32(14, crc, true);
        view.setUint32(18, data.length, true);
        view.setUint32(22, data.length, true);
        view.setUint16(26, nameBytes.length, true);
        view.setUint16(28, 0, true);
        header.set(nameBytes, 30);

        this.entries.push({ nameBytes, data, crc32: crc, offset: this.offset });
        this.chunks.push(header, data);
        this.offset += header.length + data.length;
    }

    finish(): Uint8Array {
        const centralDirStart = this.offset;
        const centralChunks: Uint8Array[] = [];
        let centralSize = 0;

        for (const entry of this.entries) {
            const cd = new Uint8Array(46 + entry.nameBytes.length);
            const view = new DataView(cd.buffer);
            view.setUint32(0, 0x02014b50, true); // Central directory signature
            view.setUint16(4, 20, true);         // Version made by
            view.setUint16(6, 20, true);         // Version needed
            view.setUint16(8, 0x0800, true);     // UTF-8 flag
            view.setUint16(10, 0, true);         // STORE
            view.setUint16(12, 0, true);
            view.setUint16(14, 0x5821, true);
            view.setUint32(16, entry.crc32, true);
            view.setUint32(20, entry.data.length, true);
            view.setUint32(24, entry.data.length, true);
            view.setUint16(28, entry.nameBytes.length, true);
            view.setUint16(30, 0, true);
            view.setUint16(32, 0, true);
            view.setUint16(34, 0, true);
            view.setUint16(36, 0, true);
            view.setUint32(38, 0, true);
            view.setUint32(42, entry.offset, true);
            cd.set(entry.nameBytes, 46);
            centralChunks.push(cd);
            centralSize += cd.length;
        }

        const eocd = new Uint8Array(22);
        const eocdView = new DataView(eocd.buffer);
        eocdView.setUint32(0, 0x06054b50, true); // End of central directory signature
        eocdView.setUint16(4, 0, true);
        eocdView.setUint16(6, 0, true);
        eocdView.setUint16(8, this.entries.length, true);
        eocdView.setUint16(10, this.entries.length, true);
        eocdView.setUint32(12, centralSize, true);
        eocdView.setUint32(16, centralDirStart, true);
        eocdView.setUint16(20, 0, true);

        const all = [...this.chunks, ...centralChunks, eocd];
        const total = all.reduce((s, c) => s + c.length, 0);
        const out = new Uint8Array(total);
        let pos = 0;
        for (const chunk of all) {
            out.set(chunk, pos);
            pos += chunk.length;
        }
        return out;
    }

    finishBlob(): Blob {
        const bytes = this.finish();
        return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
    }
}
