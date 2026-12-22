// Genera le icone PNG della PWA, senza dipendenze: node tools/make-icons.mjs
// Il disegno: il Sole, due orbite inclinate e due pianeti.
import fs from 'node:fs';
import zlib from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4), cr = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type), data]); len.writeUInt32BE(data.length); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
function png(size, pixel) {
  const raw = Buffer.alloc((size * 3 + 1) * size), S = 4;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = [0, 0, 0];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) pixel((x + (i + 0.5) / S) / size - 0.5, (y + (j + 0.5) / S) / size - 0.5).forEach((v, k) => { s[k] += v; });
    s.forEach((v, k) => { raw[y * (size * 3 + 1) + 1 + x * 3 + k] = Math.round(v / (S * S)); });
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const SPACE = rgb('#0b0d14'), SUN = rgb('#fbdc4c'), LINE = rgb('#f3f0e8'), BLUE = rgb('#6fa8ff'), RED = rgb('#ef7a50');
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const TILT = -0.42, FLAT = 0.42, ORBITS = [[0.56, 0.6, BLUE, 0.105], [0.94, 3.75, RED, 0.125]];
const icon = (size, fill) => png(size, (px, py) => {
  const k = 2 / fill, X = px * k, Y = py * k, x = X * Math.cos(TILT) - Y * Math.sin(TILT), y = X * Math.sin(TILT) + Y * Math.cos(TILT);
  for (const [r, a, col, s] of ORBITS) { const d = Math.hypot(x - r * Math.cos(a), y - r * FLAT * Math.sin(a)); if (d < s) return col; if (d < s + 0.04) return SPACE; }
  const d = Math.hypot(x, y); if (d < 0.27 && (y < 0.19 || d < 0.27)) return SUN;
  for (const [r] of ORBITS) if (Math.abs(Math.hypot(x, y / FLAT) - r) * Math.min(1, Math.hypot(x, y / FLAT) / Math.hypot(x, y / FLAT / FLAT)) < 0.017) return LINE;
  return mix(SPACE, SUN, 0.22 * Math.max(0, 1 - (d - 0.27) / 0.4) ** 2);
});
fs.mkdirSync('public/icons', { recursive: true });
fs.writeFileSync('public/icons/icon-192.png', icon(192, 0.86));
fs.writeFileSync('public/icons/icon-512.png', icon(512, 0.86));
fs.writeFileSync('public/icons/icon-maskable-512.png', icon(512, 0.7));
fs.writeFileSync('public/icons/apple-touch-icon.png', icon(180, 0.82));
console.log('icone create');
