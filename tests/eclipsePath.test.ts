import { describe, expect, it } from 'vitest';
import { centralPath, localView, solarEclipses, summary } from '../src/engine/eclipsePath';
import { toJd } from '../src/engine/time';

const from = toJd(Date.UTC(2026, 11, 26));
describe('Percorso delle eclissi di Sole', () => {
  const list = solarEclipses(from, 6), e27 = list.find((x) => Math.abs(x.jd - toJd(Date.UTC(2027, 7, 2, 10))) < 1)!, path = centralPath(e27.jd);
  it('elenco: l\'eclisse totale del 2 agosto 2027 c\'è', () => { expect(e27.kind).toBe('total'); expect(list.length).toBe(6); });
  it('la linea centrale passa dal punto di massimo indicato dalla libreria', () => { const near = path.reduce((a, b) => (Math.abs(b.jd - e27.jd) < Math.abs(a.jd - e27.jd) ? b : a)); expect(near.lat).toBeCloseTo(e27.lat!, 0); expect(Math.abs(near.lon - e27.lon!)).toBeLessThan(0.6); });
  it('2 agosto 2027: totale, oltre 6 minuti vicino a Luxor, fascia larga circa 258 km', () => {
    const s = summary(path)!; expect(s.total).toBe(true); expect(s.best.seconds).toBeGreaterThan(360); expect(s.best.seconds).toBeLessThan(400); expect(s.best.width).toBeGreaterThan(235); expect(s.best.width).toBeLessThan(280); expect(s.best.lat).toBeGreaterThan(23); expect(s.best.lat).toBeLessThan(28); expect(s.best.lon).toBeGreaterThan(30); expect(s.best.lon).toBeLessThan(36);
  });
  it('la fascia attraversa lo stretto di Gibilterra e l\'Egitto, da ovest a est', () => {
    const hit = (lat: number, lon: number) => path.some((p) => Math.abs(p.lat - lat) < 1.2 && Math.abs(p.lon - lon) < 1.2); expect(hit(36, -5.5)).toBe(true); expect(hit(25.7, 32.6)).toBe(true); expect(hit(45, 10)).toBe(false);
    expect(path[0].lon).toBeLessThan(path[path.length - 1].lon); for (const p of path) { expect(p.north[0]).toBeGreaterThan(p.south[0] - 1e-6); expect(Number.isFinite(p.width)).toBe(true); }
  });
  it('da Luxor è totale per oltre 6 minuti; da Mantova è parziale; da Sydney non si vede', () => {
    const l = localView(e27.jd, 25.69, 32.64)!; expect(l.kind).toBe('total'); expect(l.steps.length).toBe(5); const d = (l.steps[3].jd - l.steps[1].jd) * 86400; expect(d).toBeGreaterThan(360); expect(d).toBeLessThan(390);
    const m = localView(e27.jd, 45.16, 10.79)!; expect(m.kind).toBe('partial'); expect(m.covered).toBeGreaterThan(0.4); expect(m.covered).toBeLessThan(0.8); expect(m.steps.length).toBe(3); expect(m.seen).toBe(true);
    const s = localView(e27.jd, -33.87, 151.21); expect(s === null || !s.seen).toBe(true);
  });
  it('un\'eclisse anulare ha raggio dell\'ombra negativo; una solo parziale non ha linea centrale', () => {
    const more = solarEclipses(from, 14), ann = more.find((x) => x.kind === 'annular')!, part = more.find((x) => x.kind === 'partial'); const p = centralPath(ann.jd, 3); expect(p.length).toBeGreaterThan(10); expect(summary(p)!.total).toBe(false);
    if (part) expect(centralPath(part.jd, 5).length).toBe(0);
  });
});
