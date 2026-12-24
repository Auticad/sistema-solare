import { describe, expect, it } from 'vitest';
import { ARMS, GALACTIC_YEAR, MARKS, R0, SUN, armRadius, build, cloudAt, CLOUDS, eclToGal, eqToGal, isMeasured, polar, warp } from '../src/engine/milkyway';
import { HOLES, SHADOW, bend, facts } from '../src/engine/blackhole';
import { fromRaDec } from '../src/engine/math';
describe('Via Lattea', () => {
  it('coordinate galattiche: centro e polo nord dove devono stare', () => {
    const c = eqToGal(fromRaDec(266.405, -28.936)), p = eqToGal(fromRaDec(192.859, 27.128)); expect(c[0]).toBeGreaterThan(0.99999); expect(p[2]).toBeGreaterThan(0.99999);
    const n = eclToGal([0, 0, 1]); expect(Math.asin(n[2]) * 180 / Math.PI).toBeCloseTo(29.81, 1); // il polo dell'eclittica e' a 29,8 gradi di latitudine galattica
  });
  it('bracci: valori della tabella 2 di Reid e altri 2019', () => {
    const f = (id: string) => ARMS.find((a) => a.id === id)!;
    expect(armRadius(f('perseo'), 40)).toBeCloseTo(8.87, 2); expect(armRadius(f('sagittario'), 24)).toBeCloseTo(6.04, 2); expect(armRadius(f('scudo'), 23)).toBeCloseTo(4.91, 2); expect(armRadius(f('locale'), 9)).toBeCloseTo(8.26, 2); expect(armRadius(f('norma'), 18)).toBeCloseTo(12.24, 2); expect(armRadius(f('norma'), 378)).toBeCloseTo(4.46, 2);
    expect(armRadius(f('locale'), 0) - R0).toBeGreaterThan(0.2); expect(armRadius(f('locale'), 0) - R0).toBeLessThan(0.6); // il Sole e' sul bordo interno del braccio Locale
    expect(armRadius(f('sagittario'), 0 + 2)).toBeLessThan(R0); expect(armRadius(f('perseo'), 0)).toBeGreaterThan(R0);
    // il tratto non misurato fra Esterno e Norma ha la stessa inclinazione di quello misurato (9,4 gradi), entro un grado
    const a = f('norma'), pitch = Math.atan(Math.log(armRadius(a, 100) / armRadius(a, 340)) / ((240 * Math.PI) / 180)) * 180 / Math.PI; expect(Math.abs(pitch - 9.4)).toBeLessThan(1);
    for (const x of ARMS) for (let b = x.knots[0][0]; b < x.knots[x.knots.length - 1][0]; b += 3) { const R = armRadius(x, b), R2 = armRadius(x, b + 3); expect(R).toBeGreaterThan(3.3); expect(R).toBeLessThan(16); if (Number.isFinite(R2)) expect(R2).toBeLessThan(R * 1.02); } // spirali che si stringono verso il centro
    expect(isMeasured(f('perseo'), 50)).toBe(true); expect(isMeasured(f('perseo'), 180)).toBe(false);
  });
  it('Sole, anno galattico, incurvatura, Nubi di Magellano', () => {
    expect(SUN).toEqual(polar(0, R0)); expect(SUN[0]).toBeCloseTo(-8.15); expect(GALACTIC_YEAR).toBeGreaterThan(205); expect(GALACTIC_YEAR).toBeLessThan(220);
    expect(warp(7, 100)).toBe(0); expect(warp(16, 107.5)).toBeGreaterThan(0.8); expect(warp(16, 107.5)).toBeLessThan(1.2); expect(warp(16, 287.5)).toBeLessThan(-0.8);
    const l = cloudAt(CLOUDS[0]); expect(Math.hypot(l[0] + R0, l[1], l[2])).toBeCloseTo(49.6, 1); expect(l[2]).toBeLessThan(-20);
    expect(MARKS.every((m) => m.at.every(Number.isFinite))).toBe(true);
  });
  it('il modello e\' ripetibile, sottile e con il Sole dentro il disco', () => {
    const a = build(0.05), b = build(0.05); expect(a.stars.n).toBe(b.stars.n); expect(a.stars.data[700]).toBe(b.stars.data[700]); expect(a.stars.n).toBeGreaterThan(10000); expect(a.dust.n).toBeGreaterThan(1200);
    let thin = 0, disc = 0; for (let i = 0; i < a.stars.n; i++) { const [x, y, z] = a.stars.data.subarray(i * 7, i * 7 + 3), R = Math.hypot(x, y); if (R > 3 && R < 12) { disc++; if (Math.abs(z) < 0.6) thin++; } expect(Number.isFinite(x + y + z)).toBe(true); } expect(thin / disc).toBeGreaterThan(0.93);
  });
});
describe('buchi neri', () => {
  it('la luce che passa entro 2,598 raggi viene catturata', () => { expect(SHADOW).toBeCloseTo(2.598, 3); expect(bend(2.55)).toBeNull(); expect(bend(2.5)).toBeNull(); expect(bend(2.65)).not.toBeNull(); expect(bend(2.65)!).toBeGreaterThan(3); });
  it('lontano dal buco nero la deviazione e\' quella di Einstein', () => { for (const b of [30, 60, 150]) { const want = 2 / b + ((15 * Math.PI) / 16) / (b * b); expect(bend(b)! / want).toBeGreaterThan(0.97); expect(bend(b)! / want).toBeLessThan(1.03); } });
  it('dimensioni: Sgr A* dentro l\'orbita di Mercurio, M87* oltre quella di Plutone', () => {
    const s = facts(HOLES[0]), m = facts(HOLES[1]); expect(s.shadowAu).toBeLessThan(0.3075); expect(s.rsAu).toBeCloseTo(0.085, 2); expect(m.rsAu).toBeGreaterThan(49.3); expect(m.rsAu).toBeCloseTo(128, -1);
    expect(s.microarcsec).toBeGreaterThan(48); expect(s.microarcsec).toBeLessThan(58); expect(m.microarcsec).toBeGreaterThan(36); expect(m.microarcsec).toBeLessThan(44); // anelli misurati da EHT: circa 52 e 42
  });
});
