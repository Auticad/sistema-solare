import { Body, Equator, Horizon, Illumination, Observer, RotateVector, Rotation_EQJ_HOR, Vector, type RotationMatrix } from 'astronomy-engine';
import { RAD, dot, len, sub, unit, mul, type Vec3 } from './math';
import { planetPosition, PLANETS, SUN, bodyAxes } from './planets';
import { satOffset, type Sat } from './satellites';
import { astro } from './precise';
import { tdb, toMs } from './time';

export interface Place { name: string; lat: number; lon: number }
export const PLACES: Place[] = [['Mantova', 45.1564, 10.7914], ['Torino', 45.0703, 7.6869], ['Milano', 45.4642, 9.19], ['Verona', 45.4384, 10.9916], ['Venezia', 45.4408, 12.3155], ['Bologna', 44.4949, 11.3426], ['Firenze', 43.7696, 11.2558], ['Roma', 41.9028, 12.4964], ['Napoli', 40.8518, 14.2681], ['Bari', 41.1171, 16.8719], ['Cagliari', 39.2238, 9.1217], ['Palermo', 38.1157, 13.3615]].map(([name, lat, lon]) => ({ name, lat, lon } as Place));
export interface AltAz { alt: number; az: number }
export const SKY_BODIES: [Body, string, string][] = [[Body.Sun, 'Sole', '#ffd873'], [Body.Moon, 'Luna', '#e6e4de'], [Body.Mercury, 'Mercurio', '#d0c5b8'], [Body.Venus, 'Venere', '#fff3cf'], [Body.Mars, 'Marte', '#ff9468'], [Body.Jupiter, 'Giove', '#ffe0b8'], [Body.Saturn, 'Saturno', '#f3dfae'], [Body.Uranus, 'Urano', '#a9e8ea'], [Body.Neptune, 'Nettuno', '#8fa8ff']];
const WINDS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest'];
export const wind = (az: number): string => WINDS[Math.round((((az % 360) + 360) % 360) / 45) % 8];

export const observer = (p: Place): Observer => new Observer(p.lat, p.lon, 20);
export function altAz(b: Body, jd: number, o: Observer): AltAz { const d = new Date(toMs(jd)), e = Equator(b, d, o, true, true), h = Horizon(d, o, e.ra, e.dec, 'normal'); return { alt: h.altitude, az: h.azimuth }; }
/** Rotazione da coordinate J2000 all'orizzonte: per le stelle e il radiante. */
export const skyRotation = (jd: number, o: Observer): RotationMatrix => Rotation_EQJ_HOR(new Date(toMs(jd)), o);
export function starAltAz(rot: RotationMatrix, ra: number, dec: number): AltAz { const c = Math.cos(dec * RAD), v = RotateVector(rot, new Vector(c * Math.cos(ra * RAD), c * Math.sin(ra * RAD), Math.sin(dec * RAD), astro(2451545))); return { alt: Math.asin(v.z) / RAD, az: (Math.atan2(-v.y, v.x) / RAD + 360) % 360 }; }

/** Osservatore rispetto al centro della Terra, km, eclittica J2000. */
function ground(p: Place, jd: number): { at: Vec3; up: Vec3; north: Vec3; east: Vec3 } {
  const a = bodyAxes(PLANETS[2].spin, tdb(jd)), la = p.lat * RAD, lo = p.lon * RAD, f = 1 / 298.257, N = 6378.137 / Math.sqrt(1 - (2 * f - f * f) * Math.sin(la) ** 2);
  const mix = (x: number, y: number, z: number): Vec3 => [0, 1, 2].map((k) => a.x[k] * x + a.y[k] * y + a.z[k] * z) as Vec3;
  return { at: mix(N * Math.cos(la) * Math.cos(lo), N * Math.cos(la) * Math.sin(lo), N * (1 - f) ** 2 * Math.sin(la)), up: mix(Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)), north: mix(-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)), east: mix(-Math.sin(lo), Math.cos(lo), 0) };
}
/** Satellite visto da terra: altezza, direzione e se e' illuminato dal Sole. */
export function satAltAz(s: Sat, jd: number, p: Place): (AltAz & { lit: boolean; range: number }) | null {
  const o = satOffset(s, jd); if (!o) return null; const g = ground(p, jd), v = sub(o, g.at), r = len(v), sun = unit(mul(planetPosition(PLANETS[2], tdb(jd)), -1)), along = dot(o, sun);
  return { alt: Math.asin(dot(v, g.up) / r) / RAD, az: (Math.atan2(dot(v, g.east), dot(v, g.north)) / RAD + 360) % 360, lit: along > 0 || len(sub(o, mul(sun, along))) > 6371, range: r };
}
export interface Pass { start: number; end: number; peak: number; max: number; from: string; to: string }
/** Passaggi visibili a occhio nudo: satellite al Sole, cielo scuro, almeno 10 gradi sull'orizzonte. */
export function visiblePasses(s: Sat, from: number, days: number, p: Place): Pass[] {
  const o = observer(p), out: Pass[] = [], step = 20 / 86400; let cur: Pass | null = null, dark = false, checked = -1;
  for (let j = from; j < from + days; j += step) {
    const slot = Math.floor(j * 144); if (slot !== checked) { checked = slot; dark = altAz(Body.Sun, j, o).alt < -5; } // il Sole si controlla ogni 10 minuti
    if (!dark && !cur) { j += step * 14; continue; }
    const a = satAltAz(s, j, p); if (!a) break; const ok = dark && a.lit && a.alt >= 10;
    if (ok) { if (!cur) cur = { start: j, end: j, peak: j, max: a.alt, from: wind(a.az), to: '' }; cur.end = j; cur.to = wind(a.az); if (a.alt > cur.max) { cur.max = a.alt; cur.peak = j; } }
    else if (cur) { if (cur.max >= 15 && cur.end - cur.start > 1 / 1440) out.push(cur); cur = null; }
    else if (a.alt < -30) j += step * 12;
  }
  return out;
}

export interface Evening { name: string; color: string; start: number; end: number; best: number; alt: number; dir: string; mag: number }
/** Notte che contiene (o segue) la data: dal tramonto all'alba, con i periodi in cui ogni astro e' osservabile. */
export function tonight(jd: number, p: Place): { dusk: number; dawn: number; list: Evening[]; missing: string[] } | null {
  const o = observer(p), S = 10 / 1440, sun = (j: number) => { const d = new Date(toMs(j)), e = Equator(Body.Sun, d, o, true, true); return Horizon(d, o, e.ra, e.dec).altitude; }; // altezza geometrica, come nel crepuscolo civile
   let a = jd;
  if (sun(jd) < -6) { while (sun(a) < -6 && jd - a < 1) a -= S; } else { while (sun(a) >= -6 && a - jd < 1.1) a += S; if (a - jd >= 1.1) return null; }
  // l'istante esatto non deve dipendere dall'ora di partenza della ricerca
  const edge = (lo: number, hi: number) => { const up = sun(hi) > sun(lo); for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if ((sun(m) >= -6) === up) hi = m; else lo = m; } return (lo + hi) / 2; };
  a = sun(a) >= -6 ? edge(a, a + S) : edge(a - S, a); let b = a + S * 2; while (sun(b) < -6 && b - a < 1) b += S; b = edge(b - S, b); const list: Evening[] = [], missing: string[] = [];
  for (const [body, name, color] of SKY_BODIES.slice(1, 7)) {
    let e: Evening | null = null; for (let j = a; j <= b; j += S) { const h = altAz(body, j, o); if (h.alt < 5) continue; if (!e) e = { name, color, start: j, end: j, best: j, alt: h.alt, dir: wind(h.az), mag: 0 }; e.end = j; if (h.alt > e.alt) { e.alt = h.alt; e.best = j; e.dir = wind(h.az); } }
    if (e && e.end > e.start) { e.mag = Illumination(body, new Date(toMs(e.best))).mag; list.push(e); } else missing.push(name);
  }
  return { dusk: a, dawn: b, list, missing };
}
/** Raggi angolari e separazione di Sole e Luna visti dal luogo, in gradi, con l'angolo della Luna rispetto alla verticale. */
export function sunMoon(jd: number, p: Place): { sep: number; rs: number; rm: number; dx: number; dy: number; covered: number; alt: number } {
  const o = observer(p), d = new Date(toMs(jd)), s = Equator(Body.Sun, d, o, true, true), m = Equator(Body.Moon, d, o, true, true), hs = Horizon(d, o, s.ra, s.dec), hm = Horizon(d, o, m.ra, m.dec);
  const rs = Math.asin(SUN.radius / (s.dist * 149597870.7)) / RAD, rm = Math.asin(1737.4 / (m.dist * 149597870.7)) / RAD, dx = ((((hm.azimuth - hs.azimuth + 540) % 360) - 180) * Math.cos(hs.altitude * RAD)), dy = hm.altitude - hs.altitude, sep = Math.hypot(dx, dy); let covered = 0;
  if (sep < rs + rm) { if (sep <= Math.abs(rm - rs)) covered = rm >= rs ? 1 : (rm / rs) ** 2; else { const A = Math.acos((sep * sep + rs * rs - rm * rm) / (2 * sep * rs)), B = Math.acos((sep * sep + rm * rm - rs * rs) / (2 * sep * rm)); covered = (rs * rs * (A - Math.sin(2 * A) / 2) + rm * rm * (B - Math.sin(2 * B) / 2)) / (Math.PI * rs * rs); } }
  return { sep, rs, rm, dx, dy, covered, alt: hs.altitude };
}
/** Notte migliore per uno sciame: l'istante buio in cui il radiante e' piu' alto, nelle 24 ore attorno al massimo. */
export function radiantNight(s: { ra: number; dec: number }, peak: number, p: Place): { jd: number; alt: number; dir: string } | null {
  const o = observer(p); let best: { jd: number; alt: number; dir: string } | null = null;
  for (let j = peak - 0.5; j <= peak + 0.5; j += 1 / 96) { if (altAz(Body.Sun, j, o).alt > -10) continue; const a = starAltAz(skyRotation(j, o), s.ra, s.dec); if (!best || a.alt > best.alt) best = { jd: j, alt: a.alt, dir: wind(a.az) }; }
  return best && best.alt > 0 ? best : null;
}
