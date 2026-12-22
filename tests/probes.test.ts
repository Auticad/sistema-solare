import { describe, expect, it } from 'vitest';
import { AU, RAD, dot, eqToEcl, fromRaDec, len, mul, sub, unit } from '../src/engine/math';
import { PLANETS, planetPosition } from '../src/engine/planets';
import { PROBES, probeCruise, probeKnown, probeNear } from '../src/engine/probes';
import { SHOWERS, Stream, distanceToStream, nearestPeak, peakOf, relativeVelocity, showerOf, swarm, zhr } from '../src/engine/showers';
import { tdb, toJd } from '../src/engine/time';

const probe = (n: string) => PROBES.find((p) => p.name === n)!, at = (iso: string) => tdb(toJd(Date.parse(iso))), earth = PLANETS[2];
describe('sonde', () => {
  it('Voyager 1 a un giorno luce il 18 novembre 2026 alle 10:16:07 UTC (NASA)', () => { const t = at('2026-11-18T10:16:07Z'), d = len(sub(probeCruise(probe('Voyager 1'), t), planetPosition(earth, t))); expect(Math.abs(d - 299792.458 * 86400) / 299792.458).toBeLessThan(1); });
  it('Europa Clipper: 3 dicembre 2026, 20:14 UTC, quota 3228 km (NASA)', () => { const e = probe('Europa Clipper').encounters[0]; expect(Math.abs(e.jd - at('2026-12-03T20:14:30Z')) * 1440).toBeLessThan(2); expect(Math.abs(e.km - 6371 - 3228)).toBeLessThan(40); });
  const facts: [string, string, string, number][] = [['Voyager 1', 'jupiter', '1979-03-05', 349000], ['Voyager 1', 'saturn', '1980-11-12', 184300], ['Voyager 2', 'jupiter', '1979-07-09', 721670], ['Voyager 2', 'saturn', '1981-08-26', 161000], ['Voyager 2', 'uranus', '1986-01-24', 107000], ['Voyager 2', 'neptune', '1989-08-25', 29240], ['Pioneer 10', 'jupiter', '1973-12-04', 203240], ['New Horizons', 'pluto', '2015-07-14', 13658]];
  it.each(facts)('%s, %s: %s a %d km', (n, h, day, km) => { const e = probe(n).encounters.find((x) => x.host === h)!; expect(new Date((e.jd - 2440587.5) * 864e5).toISOString().slice(0, 10)).toBe(day); expect(Math.abs(e.km / km - 1)).toBeLessThan(0.02); });
  it('la rotta e\' continua e concorda con quella vista dal pianeta', () => { for (const p of PROBES) for (const e of p.encounters) { const t = e.nodes[0][0] + 0.5, n = probeNear(p, t)!, d = len(sub(probeCruise(p, t), planetPosition(PLANETS.find((x) => x.id === e.host)!, t))); expect(Math.abs(d - len(n.at)) / AU, `${p.name} ${e.host}`).toBeLessThan(0.06); } });
  it('Parker: perielio del 24 dicembre 2024 a 0,046 au', () => { let m = 9; for (let k = -40; k < 40; k++) m = Math.min(m, len(probeCruise(probe('Parker Solar Probe'), at('2024-12-24T11:53:00Z') + k / 40)) / AU); expect(m).toBeGreaterThan(0.0455); expect(m).toBeLessThan(0.0465); });
  it('James Webb resta attorno a L2, dal lato notturno', () => { const p = probe('James Webb'); for (let t = at('2022-03-01T00:00:00Z'); t < p.end; t += 9) { const v = probeCruise(p, t); expect(len(v)).toBeGreaterThan(1.1e6); expect(len(v)).toBeLessThan(1.9e6); expect(dot(unit(v), unit(planetPosition(earth, t)))).toBeGreaterThan(0.75); } });
  it('prima del lancio e dopo i dati non si inventa nulla', () => { expect(probeKnown(probe('Voyager 1'), at('1977-01-01T00:00:00Z'))).toBe(false); expect(probeKnown(probe('Voyager 1'), at('2045-01-01T00:00:00Z'))).toBe(true); expect(probeKnown(probe('Juice'), at('2040-01-01T00:00:00Z'))).toBe(false); });
});
describe('sciami', () => {
  // date del calendario IMO 2027
  it.each([['QUA', '2027-01-04T03:25'], ['LYR', '2027-04-23T01:40'], ['ETA', '2027-05-06T09:00'], ['LEO', '2027-11-18T06:00'], ['GEM', '2027-12-14T20:00']])('%s: massimo del 2027 come nel calendario IMO', (id, iso) => { expect(Math.abs(peakOf(showerOf(id)!, 2027) - toJd(Date.parse(`${iso}:00Z`))) * 24).toBeLessThan(id === 'ETA' ? 7 : 1); }); // Eta Aquaridi: massimo largo piu' giorni, longitudine arrotondata
  it.each(SHOWERS.map((s) => [s.id, s] as const))('%s: la Terra attraversa il centro, dalla direzione del radiante e alla velocita\' misurata', (_, s) => {
    const t = tdb(peakOf(s, 2028)), v = relativeVelocity(s, t); expect(distanceToStream(s, t)).toBeLessThan(0.001); expect(distanceToStream(s, t + 15)).toBeGreaterThan(0.01);
    expect(Math.acos(dot(unit(mul(v, -1)), eqToEcl(fromRaDec(s.ra, s.dec)))) / RAD).toBeLessThan(1); expect(Math.abs(Math.hypot(len(v), 11.19) - s.v)).toBeLessThan(2.2);
  });
  it.each(SHOWERS.filter((s) => s.id !== 'QUA').map((s) => [s.id, s] as const))('%s: l\'orbita ricavata somiglia a quella del progenitore', (_, s) => { const o = swarm(s).orbit; expect(Math.abs(o.i - s.parent.i)).toBeLessThan(8); expect(Math.abs(o.q - s.parent.q)).toBeLessThan(0.08); });
  it('attivita\' al massimo come in tabella IMO, nulla fuori periodo', () => { for (const s of SHOWERS) { const t = tdb(peakOf(s, 2027)); expect(zhr(s, t)).toBeCloseTo(s.core + s.wide, 0); expect(zhr(s, t + 60)).toBe(0); } });
  it('a dicembre le Quadrantidi piu\' vicine sono quelle di gennaio', () => { expect(new Date((nearestPeak(showerOf('QUA')!, toJd(Date.UTC(2026, 11, 22))) - 2440587.5) * 864e5).getUTCFullYear()).toBe(2027); });
  it('le particelle circondano la Terra al massimo e non due mesi prima', () => { for (const s of SHOWERS) { const S = new Stream(s), near = (t: number) => { S.update(t); const e = planetPosition(earth, t); let n = 0; for (let j = 0; j < S.n; j++) if (Math.hypot(S.pos[j * 3] - e[0], S.pos[j * 3 + 1] - e[1], S.pos[j * 3 + 2] - e[2]) < 0.06 * AU) n++; return n; }, p = tdb(peakOf(s, 2027)); expect(near(p), s.id).toBeGreaterThan(2); expect(near(p - 60), s.id).toBeLessThan(near(p)); } });
});
