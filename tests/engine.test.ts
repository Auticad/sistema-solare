import { describe, expect, it } from 'vitest';
import { eciToGeodetic, gstime, propagate } from 'satellite.js';
import hz from './horizons.json';
import { COMETS, cometPoint, cometPosition, reach } from '../src/engine/comets';
import { AU, RAD, dot, len, mul, sub, unit, type Vec3 } from '../src/engine/math';
import { MOONS, meanOffset, moonAxes, moonOffset, moonsOf } from '../src/engine/moons';
import { PLANETS, bodyAxes, obliquity, planetPosition } from '../src/engine/planets';
import { Satellites, parseTle, satOffset } from '../src/engine/satellites';
import { tdb, toJd, toMs } from '../src/engine/time';

const angle = (a: Vec3, b: Vec3) => Math.acos(Math.min(1, dot(unit(a), unit(b)))) / RAD;
const rows = hz.corpi as [string, number, number, number, number][];
const PID: Record<string, string> = { 199: 'mercury', 399: 'earth', 499: 'mars', 599: 'jupiter', 699: 'saturn', 999: 'pluto' };

describe('pianeti e Horizons', () => {
  for (const [id, t, ...v] of rows.filter((r) => PID[r[0]])) it(`${PID[id]} al giorno ${t}`, () => {
    const p = planetPosition(PLANETS.find((x) => x.id === PID[id])!, t);
    expect(angle(p, v)).toBeLessThan(id === '999' ? 0.05 : 0.2);
    expect(Math.abs(len(p) / len(v) - 1)).toBeLessThan(0.002);
  });
});
describe('lune e Horizons', () => {
  // tolleranza in gradi: Iperione ha moto caotico, Imalia e' una luna irregolare perturbata dal Sole
  const TOL: Record<string, number> = { 607: 25, 506: 100, 301: 0.01, 501: 0.05, 502: 0.05, 503: 0.05, 504: 0.05, 608: 2.5, 601: 1.5, 609: 2 };
  for (const [id, t, ...v] of rows.filter((r) => Number(r[0]) % 100 < 99 && Number(r[0]) > 300)) it(`luna ${id} al giorno ${t}`, () => {
    const p = moonOffset(MOONS.find((m) => m.id === Number(id))!, t);
    expect(angle(p, v)).toBeLessThan(TOL[id] ?? 0.8);
  });
  it('il catalogo ha 460 lune, senza doppioni', () => { expect(MOONS).toHaveLength(460); expect(new Set(MOONS.map((m) => m.id)).size).toBe(460); expect(moonsOf('saturn')).toHaveLength(292); expect(moonsOf('earth')[0].name).toBe('Luna'); });
  it('la posizione sta sempre sull\'orbita disegnata', () => {
    for (const m of MOONS.filter((x) => x.id !== 301)) {
      const t = 2461400, { P, Q } = moonAxes(m, t), v = meanOffset(m, t), x = dot(v, P) / m.a + m.e, y = dot(v, Q) / (m.a * Math.sqrt(1 - m.e ** 2));
      expect(x * x + y * y).toBeCloseTo(1, 6);
    }
  });
  it('periodi siderali noti', () => { for (const [n, d] of [['Io', 1.769], ['Luna', 27.322], ['Titano', 15.945], ['Caronte', 6.387], ['Tritone', 5.877], ['Encelado', 1.370]] as const) expect(MOONS.find((m) => m.name === n)!.period).toBeCloseTo(d, 2); });
});
describe('comete', () => {
  for (const [id, t, ...v] of rows.filter((r) => r[0].startsWith('C/'))) it(`${id} e Horizons`, () => {
    const c = COMETS.find((x) => x.name.startsWith(id))!;
    expect(len(sub(cometPosition(c, t), v)) / len(v)).toBeLessThan(0.005);
  });
  it('sono tutte entro l\'orbita di Nettuno alla data dei dati', () => { const t = 2461397; expect(COMETS.length).toBeGreaterThan(300); for (const c of COMETS) expect(len(cometPosition(c, t)) / AU).toBeLessThan(30.2); });
  it('al perielio la distanza e\' q', () => { for (const c of COMETS) expect(len(cometPosition(c, c.tp)) / AU).toBeCloseTo(c.q, 6); });
  it('reach restituisce la distanza richiesta o l\'afelio', () => {
    for (const c of COMETS) { const r = len(cometPoint(c, reach(c, 35))) / AU, ap = c.alpha > 0 ? c.q * (1 + c.e) / (1 - c.e) : Infinity; expect(r).toBeCloseTo(Math.min(35, ap), 3); }
  });
});
describe('rotazione', () => {
  it('inclinazione degli assi', () => { for (const [id, d] of [['earth', 23.4], ['mars', 25.2], ['venus', 177.4], ['uranus', 97.8], ['jupiter', 3.1], ['saturn', 26.7]] as const) expect(Math.abs(obliquity(PLANETS.find((p) => p.id === id)!, 2461397) - d)).toBeLessThan(0.3); });
  it('a mezzogiorno UTC il Sole e\' sul meridiano di Greenwich', () => {
    const jd = toJd(Date.UTC(2026, 11, 25, 12)), t = tdb(jd), p = PLANETS.find((x) => x.id === 'earth')!, s = unit(mul(planetPosition(p, t), -1)), a = bodyAxes(p.spin, t);
    expect(Math.abs(Math.atan2(dot(s, a.y), dot(s, a.x)) / RAD)).toBeLessThan(1);
    expect(Math.asin(dot(s, a.z)) / RAD).toBeCloseTo(-23.4, 1);
  });
});
describe('satelliti artificiali', () => {
  const S = new Satellites(), iss = S.list.find((s) => s.id === 's:25544')!, jd = 2461397;
  it('la ISS e\' alla quota giusta', () => { const h = len(satOffset(iss, jd)!) - 6371; expect(iss.name).toBe('ISS'); expect(h).toBeGreaterThan(380); expect(h).toBeLessThan(450); });
  it('sorvola lo stesso punto calcolato da satellite.js', () => {
    const p = PLANETS.find((x) => x.id === 'earth')!, v = unit(satOffset(iss, jd)!), a = bodyAxes(p.spin, tdb(jd)), d = new Date(toMs(jd));
    const g = eciToGeodetic((propagate(iss.rec, d) as { position: { x: number; y: number; z: number } }).position, gstime(d));
    expect(Math.atan2(dot(v, a.y), dot(v, a.x))).toBeCloseTo(g.longitude, 2); expect(Math.asin(dot(v, a.z))).toBeCloseTo(g.latitude, 1);
  });
  it('fuori dal periodo valido non inventa posizioni', () => expect(satOffset(iss, jd + 90)).toBeNull());
  it('legge il formato TLE e scarta stadi e detriti', () => { const m = new Map(); parseTle('stations', `ISS (ZARYA)\r\n${'1 25544U'.padEnd(69)}\r\n${'2 25544'.padEnd(69)}\r\nSL-16 R/B\r\n1 11111U\r\n2 11111\r\n`, m); expect([...m.keys()]).toEqual(['25544']); });
});
