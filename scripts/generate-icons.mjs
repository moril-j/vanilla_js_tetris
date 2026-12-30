// Generates PWA icons (a T-tetromino on a dark background) as PNGs with no
// external dependencies — just node:zlib and a minimal PNG encoder.
// Run with: npm run icons

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(buf) {
    let c = 0xffffffff;
    for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
}

function encodePng(size, pixels) {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8;  // bit depth
    ihdr[9] = 6;  // color type: RGBA
    const stride = size * 4 + 1;
    const raw = Buffer.alloc(stride * size);
    for (let y = 0; y < size; y++) {
        raw[y * stride] = 0; // filter: none
        pixels.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
    }
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', ihdr),
        chunk('IDAT', deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

function hex(color) {
    return [
        parseInt(color.slice(1, 3), 16),
        parseInt(color.slice(3, 5), 16),
        parseInt(color.slice(5, 7), 16),
    ];
}

function icon(size, pad = 0.16) {
    const pixels = Buffer.alloc(size * size * 4);
    const bg = hex('#202028');
    const block = hex('#0DC2FF');
    const cells = [[1, 0], [0, 1], [1, 1], [2, 1]]; // T-tetromino in a 3x2 grid
    const margin = Math.round(size * pad);
    const area = size - margin * 2;
    const cell = area / 3;
    const top = margin + (area - cell * 2) / 2;

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            let [r, g, b] = bg;
            const gx = (x - margin) / cell;
            const gy = (y - top) / cell;
            const cx = Math.floor(gx);
            const cy = Math.floor(gy);
            if (cells.some(([a, c]) => a === cx && c === cy)) {
                [r, g, b] = block;
                const fx = gx - cx;
                const fy = gy - cy;
                const edge = 0.12;
                if (fx < edge || fy < edge) {
                    r = Math.min(255, r + 60);
                    g = Math.min(255, g + 60);
                    b = Math.min(255, b + 60);
                } else if (fx > 1 - edge || fy > 1 - edge) {
                    r = Math.max(0, r - 60);
                    g = Math.max(0, g - 60);
                    b = Math.max(0, b - 60);
                }
            }
            const i = (y * size + x) * 4;
            pixels[i] = r;
            pixels[i + 1] = g;
            pixels[i + 2] = b;
            pixels[i + 3] = 255;
        }
    }
    return encodePng(size, pixels);
}

writeFileSync(join(outDir, 'icon-192.png'), icon(192));
writeFileSync(join(outDir, 'icon-512.png'), icon(512, 0.22)); // maskable safe zone
writeFileSync(join(outDir, 'apple-touch-icon.png'), icon(180));
console.log('Icons written to public/icons/');
