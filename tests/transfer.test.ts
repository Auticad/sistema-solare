import { describe, expect, it } from 'vitest';
import { len, sub } from '../src/engine/math';
import { planet, planetPosition } from '../src/engine/planets';
import { toJd } from '../src/engine/time';
import { chart, conic, cost, hohmann, lambert, state, trip, windows } from '../src/engine/transfer';

const E = planet('earth'), M = planet('mars'), V = planet('venus'), J = planet('jupiter'), jd = (y: number, m: number, d: number) => toJd(Date.UTC(y, m - 1, d));
describe('Viaggi fra pianeti', () => {
  it('Lambert: esempio 5.2 del manuale di Curtis', () => {
    const l = lambert([5000, 10000, 2100], [-14600, 2500, 7000], 3600, 398600)!;
    [-5.9925, 1.9254, 3.2456].forEach((v, i) => expect(l.v1[i]).toBeCloseTo(v, 3)); [-3.3125, -4.1966, -0.38529].forEach((v, i) => expect(l.v2[i]).toBeCloseTo(v, 3));
  });
  it('Lambert ritrova l\'orbita di un pianeta: da Marte a Marte un mese dopo', () => { const a = state(M, jd(2027, 3, 1)), b = state(M, jd(2027, 4, 1)), l = lambert(a.r, b.r, 31 * 86400)!; expect(len(sub(l.v1, a.v))).toBeLessThan(0.02); expect(len(sub(l.v2, b.v))).toBeLessThan(0.02); });
  it('Hohmann: Terra-Marte circa 259 giorni, finestre ogni 26 mesi; Terra-Venere 146 giorni e 19 mesi', () => { const h = hohmann(E, M); expect(h.days).toBeGreaterThan(255); expect(h.days).toBeLessThan(262); expect(h.synodic).toBeGreaterThan(775); expect(h.synodic).toBeLessThan(785); const v = hohmann(E, V); expect(v.days).toBeCloseTo(146, 0); expect(v.synodic).toBeCloseTo(584, 0); });
  it('finestre per Marte: fine 2026, poi fine 2028 o inizio 2029, con velocita\' di partenza realistiche', () => {
    const g = chart(E, M, jd(2026, 6, 1)), w = windows(E, M, g); expect(w.length).toBeGreaterThanOrEqual(2);
    expect(w[0].dep).toBeGreaterThan(jd(2026, 10, 1)); expect(w[0].dep).toBeLessThan(jd(2027, 1, 5)); expect(w[1].dep - w[0].dep).toBeGreaterThan(730); expect(w[1].dep - w[0].dep).toBeLessThan(830);
    for (const t of w) { expect(t.vInfDep).toBeGreaterThan(2.7); expect(t.vInfDep).toBeLessThan(4.5); expect(t.days).toBeGreaterThan(150); expect(t.days).toBeLessThan(360); expect(t.dvDep!).toBeGreaterThan(3.4); expect(t.dvDep!).toBeLessThan(4.3); expect(t.c3).toBeCloseTo(t.vInfDep ** 2, 9); }
    expect(g.min).toBeLessThanOrEqual(cost(w[0]) + 0.3); expect(cost(w[0])).toBeLessThan(7.5);
  });
  it('la rotta parte dalla Terra e arriva su Marte nel giorno previsto', () => {
    const t = windows(E, M, chart(E, M, jd(2026, 6, 1)))[0], c = conic(t), p = c.path(60); expect(len(sub(p[0], t.r1))).toBeLessThan(1); expect(len(sub(p[60], planetPosition(M, t.arr)))).toBeLessThan(2000); expect(len(sub(c.at(t.arr), t.r2))).toBeLessThan(2000); expect(len(sub(c.at(t.dep), t.r1))).toBeLessThan(2000);
    expect(c.e).toBeGreaterThan(0.1); expect(c.e).toBeLessThan(0.4); const mid = len(c.at(t.dep + t.days / 2)) / 149597870.7; expect(mid).toBeGreaterThan(1); expect(mid).toBeLessThan(1.6);
  });
  it('funziona anche verso l\'interno e verso i giganti; una rotta impossibile non viene inventata', () => {
    const v = windows(E, V, chart(E, V, jd(2026, 6, 1))); expect(v.length).toBeGreaterThanOrEqual(2); expect(v[0].vInfDep).toBeLessThan(4.5); expect(v[0].days).toBeGreaterThan(80); expect(v[0].days).toBeLessThan(220);
    const j = windows(E, J, chart(E, J, jd(2026, 6, 1), 120, 40)); expect(j.length).toBeGreaterThanOrEqual(1); expect(j[0].vInfDep).toBeGreaterThan(8); expect(j[0].vInfDep).toBeLessThan(10.5); expect(j[0].dvArr).toBeNull();
    expect(trip(E, M, jd(2026, 11, 1), 12)).toBeNull();
  });
});
