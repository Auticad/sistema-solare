/** Altezze misurate del suolo: riquadri, ritaglio attorno alla zona inquadrata e pendenze. Nessuna dipendenza dalla grafica. */
import Lerc from '../vendor/lerc.js';

/** n: intervalli per lato (i punti sui bordi appartengono anche al riquadro vicino); max: ultimo livello usato; low e high in metri. */
export interface HeightSource { n: number; min: number; max: number; low: number; high: number; res: number; credit: string; load: (z: number, y: number, x: number) => Promise<Float32Array> }
/** Riquadri della Luna: differenze fra vicini, a passi di 6 metri, compresse. */
export async function unpackMoon(b: ArrayBuffer): Promise<Float32Array> {
  const raw = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), W = 256, N = W * W, q = new Int32Array(N), h = new Float32Array(N); if (raw.length !== 2 * N) throw new Error('riquadro incompleto');
  for (let i = 0; i < N; i++) { const z = raw[i] | (raw[i + N] << 8), d = z & 1 ? -((z + 1) >> 1) : z >> 1, x = i % W, up = i >= W; q[i] = d + (x ? q[i - 1] + (up ? q[i - W] - q[i - W - 1] : 0) : up ? q[i - W] : 0); h[i] = q[i] * 6; }
  return h;
}
export function unpackMars(b: ArrayBuffer): Float32Array {
  const r = Lerc.decode(b), W = 513, p = r.pixels[0]; if (r.width !== W || r.height !== W) throw new Error('riquadro inatteso'); const h = new Float32Array(W * W);
  for (let i = 0; i < h.length; i++) h[i] = !r.maskData || r.maskData[i] ? Math.max(-9000, Math.min(22000, p[i])) : 0; return h;
}
const get = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); };
export const HEIGHTS: Record<string, HeightSource> = {
  'm:301': { n: 255, min: 1, max: 4, low: -9100, high: 10800, res: 1300, credit: 'LRO LOLA, NASA', load: async (z, y, x) => unpackMoon(await get(`${import.meta.env.BASE_URL}rilievo/luna/${z}/${y}/${x}.bin`)) },
  mars: { n: 512, min: 0, max: 6, low: -8210, high: 21250, res: 325, credit: 'MOLA e HRSC, NASA ed ESA, servizio Esri', load: async (z, y, x) => unpackMars(await get(`https://astro.arcgis.com/arcgis/rest/services/OnMars/MDEM200M/ImageServer/tile/${z}/${y}/${x}`)) }
};
/** Ritaglio in latitudine e longitudine, in gradi. a e b: semiampiezza in longitudine e in latitudine. */
export interface Region { lat: number; lon: number; a: number; b: number }
export function regionAt(lat: number, lon: number, half: number): Region {
  let n = Math.min(90, lat + half), s = Math.max(-90, lat - half); if (n - s < half * 1.2) { if (n === 90) s = 90 - half * 1.2; else n = -90 + half * 1.2; }
  const top = Math.min(89.5, Math.max(Math.abs(n), Math.abs(s))), a = half / Math.cos(top * (Math.PI / 180)); return { lat: (n + s) / 2, lon, a: a > 130 ? 180 : a, b: (n - s) / 2 };
}
/** Livello dei riquadri adatto a un ritaglio di N punti per lato. */
export const levelFor = (s: HeightSource, r: Region, N: number) => Math.max(s.min, Math.min(s.max, Math.round(Math.log2(180 / (s.n * ((2 * r.b) / N))))));
export function tilesFor(r: Region, z: number): [number, number][] {
  const d = 180 / 2 ** z, cols = 2 ** (z + 1), out: [number, number][] = [], y0 = Math.max(0, Math.floor((90 - r.lat - r.b) / d)), y1 = Math.min(2 ** z - 1, Math.floor((90 - r.lat + r.b - 1e-9) / d)), x0 = Math.floor((r.lon - r.a + 180) / d), x1 = Math.min(x0 + cols - 1, Math.floor((r.lon + r.a + 180 - 1e-9) / d));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([y, ((x % cols) + cols) % cols]); return out;
}
export type Finder = (z: number, y: number, x: number) => Float32Array | undefined;
/** Altezza in metri in un punto, dal riquadro piu' fine disponibile fino al livello z. */
export function heightAt(s: HeightSource, find: Finder, lat: number, lon: number, z = s.max): number {
  const u = (((lon + 180) % 360) + 360) % 360, v = Math.max(0, Math.min(180, 90 - lat));
  for (; z >= s.min; z--) {
    const d = 180 / 2 ** z, x = Math.min(2 ** (z + 1) - 1, Math.floor(u / d)), y = Math.min(2 ** z - 1, Math.floor(v / d)), t = find(z, y, x); if (!t) continue; const W = s.n + 1, fx = (u / d - x) * s.n, fy = (v / d - y) * s.n, i = Math.min(s.n - 1, Math.floor(fx)), j = Math.min(s.n - 1, Math.floor(fy)), p = fx - i, q = fy - j, k = j * W + i;
    return (t[k] * (1 - p) + t[k + 1] * p) * (1 - q) + (t[k + W] * (1 - p) + t[k + W + 1] * p) * q;
  }
  return 0;
}
/** Riempie il ritaglio con N per N altezze, riga 0 a sud. */
export function fill(s: HeightSource, find: Finder, r: Region, N: number, z: number, out: Float32Array) {
  const W = s.n + 1, xs = new Float64Array(N); for (let i = 0; i < N; i++) { const u = r.lon - r.a + ((i + 0.5) / N) * 2 * r.a + 180; xs[i] = ((u % 360) + 360) % 360; }
  for (let j = 0; j < N; j++) {
    const v = Math.max(0, Math.min(180, 90 - (r.lat - r.b + ((j + 0.5) / N) * 2 * r.b))); let last = -1, t: Float32Array | undefined, d = 1, fy = 0, jj = 0, col = 0, w = 0, edge = 0;
    for (let i = 0; i < N; i++) {
      const u = xs[i]; if (last < 0 || u < edge || u >= edge + d) { // cambia riquadro: cerca il migliore gia' arrivato
        t = undefined; for (let k = z; k >= s.min; k--) { d = 180 / 2 ** k; col = Math.min(2 ** (k + 1) - 1, Math.floor(u / d)); const y = Math.min(2 ** k - 1, Math.floor(v / d)); t = find(k, y, col); if (t || k === s.min) { edge = col * d; fy = (v / d - y) * s.n; jj = Math.min(s.n - 1, Math.floor(fy)); w = fy - jj; break; } }
        last = i;
      }
      if (!t) { out[j * N + i] = 0; continue; } const fx = ((u - edge) / d) * s.n, ii = Math.min(s.n - 1, Math.floor(fx)), p = fx - ii, k = jj * W + ii;
      out[j * N + i] = (t[k] * (1 - p) + t[k + 1] * p) * (1 - w) + (t[k + W] * (1 - p) + t[k + W + 1] * p) * w;
    }
  }
}
/** Da altezze in metri a quattro valori per punto: pendenza verso est, verso nord, altezza in km, 1. R: raggio in km. */
export function slopes(h: Float32Array, r: Region, N: number, R: number, out: Float32Array) {
  const rad = Math.PI / 180, dy = ((2 * r.b) / N) * rad * R * 1000, round = r.a >= 180;
  for (let j = 0; j < N; j++) {
    const lat = r.lat - r.b + ((j + 0.5) / N) * 2 * r.b, dx = ((2 * r.a) / N) * rad * R * 1000 * Math.max(0.01, Math.cos(lat * rad)), lo = Math.max(0, j - 1), hi = Math.min(N - 1, j + 1);
    // vicino ai poli i punti si affollano in longitudine: si misura la pendenza su un tratto lungo come in latitudine
    const m = Math.max(1, Math.min(N >> 3, Math.round(dy / dx)));
    for (let i = 0; i < N; i++) { const w = round ? (i - m + N) % N : Math.max(0, i - m), e = round ? (i + m) % N : Math.min(N - 1, i + m), k = j * N + i, n = round ? 2 * m : e - w; out[k * 4] = (h[j * N + e] - h[j * N + w]) / (n * dx); out[k * 4 + 1] = (h[hi * N + i] - h[lo * N + i]) / ((hi - lo) * dy); out[k * 4 + 2] = h[k] / 1000; out[k * 4 + 3] = 1; }
  }
}
