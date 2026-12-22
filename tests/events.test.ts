import { Body, Horizon, Equator } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import hz from './horizons.json';
import { APPROACHES, ASTEROIDS, Cloud, flyby, asteroidPosition } from '../src/engine/asteroids';
import { eclipses, localEclipse, shadowTransits, sunVisible } from '../src/engine/events';
import { AU, RAD, dot, len, mul, sub, unit, type Vec3 } from '../src/engine/math';
import { MOONS, moonOffset } from '../src/engine/moons';
import { STREAM, SWIFT_TUTTLE, Stream, distanceToStream, moonLight, peakOf, relativeVelocity, zhr } from '../src/engine/perseids';
import { PLANETS, SUN, bodyAxes, moonPosition, planetPosition } from '../src/engine/planets';
import { Satellites } from '../src/engine/satellites';
import { PLACES, altAz, observer, satAltAz, skyRotation, starAltAz, sunMoon, tonight, visiblePasses } from '../src/engine/sky';
import { tdb, toJd } from '../src/engine/time';
import { eqToEcl, fromRaDec } from '../src/engine/math';

type Row = [string, number, number, number, number];
const angle = (a: Vec3, b: Vec3) => Math.acos(Math.min(1, dot(unit(a), unit(b)))) / RAD, earth = PLANETS[2], home = PLACES[0];
describe('posizioni precise', () => {
  it('Io entro 0,05 gradi da Horizons', () => { for (const [, t, ...v] of hz.galileiane as Row[]) expect(angle(moonOffset(MOONS.find((m) => m.id === 501)!, t), v)).toBeLessThan(0.05); });
  it('Luna entro 0,01 gradi da Horizons', () => { for (const [, t, ...v] of (hz.corpi as Row[]).filter((r) => r[0] === '301')) expect(angle(moonPosition(t), v)).toBeLessThan(0.01); });
  it('Terra entro 0,002 gradi da Horizons', () => { for (const [, t, ...v] of (hz.corpi as Row[]).filter((r) => r[0] === '399')) expect(angle(planetPosition(earth, t), v)).toBeLessThan(0.002); });
});
describe('eclissi', () => {
  const e = eclipses(toJd(Date.UTC(2027, 0, 1)), 6);
  it('2 agosto 2027: totale, massimo in Egitto', () => { const x = e.sun[1]; expect(new Date((x.jd - 2440587.5) * 864e5).toISOString().slice(0, 13)).toBe('2027-08-02T10'); expect(x.kind).toBe('total'); expect(x.lat).toBeCloseTo(25.5, 0); expect(x.lon).toBeCloseTo(33.2, 0); });
  it('nella scena l\'ombra cade nel punto previsto', () => {
    const x = e.sun[1], t = tdb(x.jd), p = planetPosition(earth, t), m = moonPosition(t), sun = unit(mul(p, -1)), a = bodyAxes(earth.spin, t);
    // asse dell'ombra: dalla Luna in direzione opposta al Sole, fino alla superficie
    const ms = unit(sub(mul(p, -1), m)), b = dot(m, ms), c = dot(m, m) - 6371 ** 2, hit = sub(m, mul(ms, b - Math.sqrt(b * b - c))), u = unit(hit);
    expect(Math.asin(dot(u, a.z)) / RAD).toBeCloseTo(x.lat!, 0); expect(Math.atan2(dot(u, a.y), dot(u, a.x)) / RAD).toBeCloseTo(x.lon!, 0);
    expect(sunVisible(sub(m, hit), 1737.4, sun, SUN.radius / len(p))).toBeLessThan(0.01);
  });
  it('a Mantova la stessa eclissi copre circa il 62% del Sole', () => { const l = localEclipse(toJd(Date.UTC(2027, 5, 1)), home.lat, home.lon); expect(l.covered).toBeCloseTo(0.62, 1); expect(sunMoon(l.jd, home).covered).toBeCloseTo(l.covered, 2); });
  it('31 dicembre 2028: totale di Luna', () => { const x = e.moon.find((v) => v.kind === 'total')!; expect(new Date((x.jd - 2440587.5) * 864e5).toISOString().slice(0, 10)).toBe('2028-12-31'); });
  it('ombre su Giove: ordinate, di durata plausibile, Io ogni 1,77 giorni', () => { const l = shadowTransits(2461397, 12); for (const x of l) { expect(x.end - x.start).toBeGreaterThan(0); expect((x.end - x.start) * 24).toBeLessThan(6); } const io = l.filter((x) => x.id === 501); expect(io[1].start - io[0].start).toBeCloseTo(1.77, 1); });
});
describe('asteroidi', () => {
  it('Cerere sta nella fascia principale, Eris oltre Nettuno', () => { const r = (d: string) => len(asteroidPosition(ASTEROIDS.find((a) => a.des === d)!, 2461397)) / AU; expect(r('1')).toBeGreaterThan(2.5); expect(r('1')).toBeLessThan(3); expect(r('136199')).toBeGreaterThan(90); });
  it('Apophis segue Horizons nel passaggio del 2029', () => { for (const [, t, ...v] of (hz.passaggi as Row[]).filter((r) => r[0] === '99942')) { const f = flyby('99942', t + 1e-6); if (f) expect(len(sub(f.at, v))).toBeLessThan(20); } expect(flyby('99942', 2462200)).toBeNull(); });
  it('i passaggi con traiettoria tornano alla distanza minima JPL', () => { const l = APPROACHES.filter((x) => x.exact); expect(l.length).toBe(9); for (const x of l) { let m = Infinity; for (let j = x.jd - 0.3; j < x.jd + 0.3; j += 0.002) m = Math.min(m, len(flyby(x.des, j)!.at)); expect(Math.abs(m / x.km - 1)).toBeLessThan(0.01); } });
  it('2001 WN5 segue Horizons', () => { for (const [, t, ...v] of (hz.passaggi as Row[]).filter((r) => r[0] === '153814')) expect(len(sub(flyby('153814', t)!.at, v))).toBeLessThan(50); });
  it('passaggi in ordine di data, con Apophis a 38.000 km', () => { expect(APPROACHES.every((x, i, l) => !i || x.jd >= l[i - 1].jd)).toBe(true); expect(APPROACHES.find((x) => x.des === '99942')!.km).toBeCloseTo(38012, -3); });
  it('la nube ha posizioni sensate', () => { const c = new Cloud(); c.update(2461397); for (let j = 0; j < c.n; j++) { const r = Math.hypot(c.pos[j * 3], c.pos[j * 3 + 1], c.pos[j * 3 + 2]) / AU; expect(r).toBeGreaterThan(0.08); if (c.group[j] === 0) expect(r).toBeLessThan(6); } });
});
describe('Perseidi', () => {
  it('massimo 2027 il 13 agosto fra le 8 e le 10 UTC, come da calendario IMO', () => { const d = new Date((peakOf(2027) - 2440587.5) * 864e5); expect(d.toISOString().slice(0, 10)).toBe('2027-08-13'); expect(d.getUTCHours()).toBeGreaterThanOrEqual(8); expect(d.getUTCHours()).toBeLessThanOrEqual(10); });
  it('la Terra attraversa lo sciame al massimo', () => { const p = tdb(peakOf(2027)); expect(distanceToStream(p)).toBeLessThan(0.004); expect(distanceToStream(p - 10)).toBeGreaterThan(0.05); });
  it('l\'orbita della cometa passa a meno di 0,002 au dalla Terra', () => { expect(Math.abs(SWIFT_TUTTLE.q * (1 + SWIFT_TUTTLE.e) / (1 + SWIFT_TUTTLE.e * Math.cos((180 - SWIFT_TUTTLE.peri) * RAD)) - 1.0135)).toBeLessThan(0.002); });
  it('velocita\' e radiante coincidono con quelli osservati', () => { const v = relativeVelocity(tdb(peakOf(2027))); expect(Math.hypot(len(v), 11.2)).toBeGreaterThan(58); expect(Math.hypot(len(v), 11.2)).toBeLessThan(61.5); expect(angle(mul(v, -1), eqToEcl(fromRaDec(48, 58)))).toBeLessThan(3); });
  it('attivita\': 100 al massimo, bassa a meta\' luglio e a fine agosto', () => { const p = tdb(peakOf(2027)); expect(zhr(p)).toBeCloseTo(100, 0); expect(zhr(p - 27)).toBeLessThan(2); expect(zhr(p + 12)).toBeLessThan(2); expect(moonLight(peakOf(2026))).toBeLessThan(0.05); });
  it('le particelle passano vicino alla Terra soltanto in agosto', () => { const s = new Stream(), near = (t: number) => { s.update(t); const e = planetPosition(earth, t); let n = 0; for (let j = 0; j < s.n; j++) if (Math.hypot(s.pos[j * 3] - e[0], s.pos[j * 3 + 1] - e[1], s.pos[j * 3 + 2] - e[2]) < 0.06 * AU) n++; return n; }, p = tdb(peakOf(2027)); expect(near(p)).toBeGreaterThan(3); expect(near(p - 60)).toBe(0); expect(STREAM.node).toBe(140.05); });
});
describe('cielo da Mantova', () => {
  const o = observer(home), jd = toJd(Date.UTC(2026, 11, 22, 19));
  it('stelle: la Polare e\' a nord, alta quanto la latitudine', () => { const p = starAltAz(skyRotation(jd, o), 37.95, 89.26); expect(p.alt).toBeGreaterThan(44); expect(p.alt).toBeLessThan(46.5); expect(Math.min(p.az, 360 - p.az)).toBeLessThan(2); });
  it('stelle e pianeti usano lo stesso orizzonte', () => { const d = new Date(Date.UTC(2026, 11, 22, 19)), j = Equator(Body.Jupiter, d, o, false, true), a = starAltAz(skyRotation(jd, o), j.ra * 15, j.dec), b = altAz(Body.Jupiter, jd, o), h = Horizon(d, o, Equator(Body.Jupiter, d, o, true, true).ra, Equator(Body.Jupiter, d, o, true, true).dec); expect(Math.abs(a.alt - h.altitude)).toBeLessThan(0.1); expect(Math.abs(a.az - b.az)).toBeLessThan(0.1); });
  it('stasera: la notte dura piu\' di 13 ore e ci sono astri osservabili', () => { const n = tonight(jd, home)!; expect((n.dawn - n.dusk) * 24).toBeGreaterThan(13); expect(n.list.length).toBeGreaterThan(1); });
  it('passaggi della ISS: visibili, al buio, di durata plausibile', () => { const s = new Satellites().list.find((x) => x.id === 's:25544')!, l = visiblePasses(s, jd, 12, home); for (const p of l) { expect((p.end - p.start) * 1440).toBeLessThan(8); expect(p.max).toBeLessThanOrEqual(90); expect(altAz(Body.Sun, p.peak, o).alt).toBeLessThan(-3); expect(satAltAz(s, p.peak, home)!.range).toBeLessThan(1600); } console.log('passaggi ISS in 12 giorni:', l.length); });
});
