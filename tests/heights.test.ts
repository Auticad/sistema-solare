import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { HEIGHTS, fill, heightAt, levelFor, regionAt, slopes, tilesFor, unpackMars, unpackMoon } from '../src/engine/heights';
const S = HEIGHTS['m:301'], store = new Map<string, Float32Array>(), find = (z: number, y: number, x: number) => store.get(`${z}/${y}/${x}`);
beforeAll(async () => { for (const z of [1, 4]) for (let y = 0; y < 2 ** z; y++) for (let x = 0; x < 2 ** (z + 1); x++) { const b = readFileSync(`public/rilievo/luna/${z}/${y}/${x}.bin`); store.set(`${z}/${y}/${x}`, await unpackMoon(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer)); } }, 60000);
describe('altezze', () => {
  it('quote note della Luna (LOLA)', () => {
    expect(heightAt(S, find, 5.41, -158.63)).toBeGreaterThan(10300); // punto piu' alto
    const floor = heightAt(S, find, -43.0, -10.3), rim = Math.max(...Array.from({ length: 72 }, (_, k) => heightAt(S, find, -43.3 + 1.4 * Math.sin((k * Math.PI) / 36), -11.2 + (1.4 / 0.728) * Math.cos((k * Math.PI) / 36)))); expect(rim - floor).toBeGreaterThan(3500); expect(rim - floor).toBeLessThan(6000); // Tycho, circa 4,7 km
    expect(heightAt(S, find, 0.67, 23.47)).toBeLessThan(-1500); expect(heightAt(S, find, 0.67, 23.47)).toBeGreaterThan(-2300); // Apollo 11, circa -1930 m
  });
  it('i riquadri vicini combaciano sul bordo, anche a 180 gradi', () => { const a = find(4, 5, 31)!, b = find(4, 5, 0)!; for (let j = 0; j < 256; j += 5) expect(Math.abs(a[j * 256 + 255] - b[j * 256])).toBeLessThanOrEqual(6); });
  it('il ritaglio riproduce le altezze, anche a cavallo dei 180 gradi e ai poli', () => {
    const N = 64, h = new Float32Array(N * N); for (const [lat, lon] of [[10, 20], [-20, 179.5], [88, 40], [-89, -120]]) { const r = regionAt(lat, lon, 4); fill(S, find, r, N, 4, h); for (const [i, j] of [[0, 0], [31, 40], [63, 12]]) expect(h[j * N + i]).toBeCloseTo(heightAt(S, find, r.lat - r.b + ((j + 0.5) / N) * 2 * r.b, r.lon - r.a + ((i + 0.5) / N) * 2 * r.a), 0); expect(r.lat + r.b).toBeLessThanOrEqual(90.0001); }
  });
  it('pendenze: un piano inclinato da\' il valore esatto', () => { const N = 32, r = regionAt(30, 10, 2), h = new Float32Array(N * N), o = new Float32Array(N * N * 4), rad = Math.PI / 180, R = 1737.4; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = 0.1 * ((j / N) * 2 * r.b * rad * R * 1000); slopes(h, r, N, R, o); expect(o[(16 * N + 16) * 4 + 1]).toBeCloseTo(0.1, 5); expect(o[(16 * N + 16) * 4]).toBeCloseTo(0, 6); });
  it('pochi riquadri per ritaglio', () => { for (const s of Object.values(HEIGHTS)) for (const half of [0.4, 2, 10, 40, 85]) for (const lat of [0, 50, -88]) { const r = regionAt(lat, 170, half), z = levelFor(s, r, 640), l = tilesFor(r, z); expect(new Set(l.map(String)).size).toBe(l.length); if (z < s.max && lat === 0) expect(l.length).toBeLessThanOrEqual(24); } });
  it('legge il formato LERC di Marte', () => {
    const W = 513, b = new ArrayBuffer(34 + 16 + 16 + 1 + W * W * 4), v = new DataView(b); [...'CntZImage '].forEach((c, i) => v.setUint8(i, c.charCodeAt(0))); v.setInt32(10, 11, true); v.setInt32(14, 8, true); v.setInt32(18, W, true); v.setInt32(22, W, true); v.setFloat64(26, 0.5, true); v.setFloat32(46, 1, true); v.setInt32(50, 1, true); v.setInt32(54, 1, true); v.setInt32(58, 1 + W * W * 4, true); v.setFloat32(62, 30000, true); for (let i = 0; i < W * W; i++) v.setFloat32(67 + i * 4, i % 5000, true);
    const h = unpackMars(b); expect(h[7]).toBe(7); expect(h[W * W - 1]).toBe((W * W - 1) % 5000);
  });
});
