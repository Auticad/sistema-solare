import { describe, expect, it } from 'vitest';
import { SOURCES, choose, onBody, tileAt } from '../src/engine/tiles';
import { PLACED, places } from '../src/data/luoghi';
import type { Vec3 } from '../src/engine/math';
const holds = (t: { w: number; n: number; d: number }, lat: number, lon: number) => [lon, lon - 360].some((l) => l >= t.w && l < t.w + t.d) && lat <= t.n && lat > t.n - t.d;
const above = (lat: number, lon: number, h: number): [Vec3, Vec3] => { const v = onBody(lat, lon); return [v.map((c) => c * (1 + h)) as Vec3, v.map((c) => -c) as Vec3]; };
describe('superfici', () => {
  it('la griglia copre la sfera e ogni riquadro si divide in quattro', () => {
    for (const s of Object.values(SOURCES)) { const p = tileAt(s, s.z0, 1, 1), c = tileAt(s, s.z0 + 1, 3, 2); expect(c.w).toBeCloseTo(p.w + p.d / 2, 9); expect(c.n).toBeCloseTo(p.n, 9); expect(c.d).toBeCloseTo(p.d / 2, 9); }
  });
  it('sotto la camera sceglie il livello giusto, e sempre un riquadro che contiene il punto', () => {
    for (const [id, s] of Object.entries(SOURCES)) for (const [lat, lon] of [[10, 20], [-44, -11], [60, 170], [-85, 100], [0.5, -179.5]]) for (const h of [0.05, 0.3, 1.2]) {
      const l = choose(s, ...above(lat, lon, h), 0.6, 1038), at = l.filter((t) => holds(t, lat, lon)); expect(at.length, `${id} ${lat} ${lon} ${h}`).toBe(1); expect(l.length).toBeLessThanOrEqual(140);
      const texel = (at[0].d * at[0].thin * Math.PI) / 180 / s.px, screen = h / 1038; if (at[0].z < s.z1) expect(texel).toBeLessThanOrEqual(screen * 1.26); if (at[0].z > s.z0) expect(texel * 2).toBeGreaterThan(screen * 0.6);
    }
  });
  it('non chiede riquadri oltre l’orizzonte', () => { for (const t of choose(SOURCES.mars, ...above(0, 0, 0.1), 0.9, 1038)) expect(Math.abs(t.w + t.d / 2)).toBeLessThan(60); });
  it('i luoghi sono nel sistema delle mappe dell’app', () => {
    const f = (b: string, n: string) => places(b).find((p) => p.name === n)!;
    expect(PLACED.sort()).toEqual(Object.keys(SOURCES).sort());
    expect(f('mercury', 'Raditladi').lon).toBeCloseTo(119.1); expect(f('m:502', 'Pwyll').lon).toBeCloseTo(88.6); expect(f('a:4', 'Marcia').lon).toBeCloseTo(-170.5); expect(f('m:301', 'Tycho').lon).toBeCloseTo(-11.2);
    for (const b of PLACED) for (const p of places(b)) { expect(Math.abs(p.lat)).toBeLessThanOrEqual(90); expect(Math.abs(p.lon)).toBeLessThanOrEqual(180); expect(p.kind, p.name).toBeTruthy(); expect(Number.isFinite(p.size)).toBe(true); }
  });
});
