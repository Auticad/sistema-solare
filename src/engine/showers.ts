import { Body, Illumination, SearchSunLongitude, SunPosition } from 'astronomy-engine';
import { cometPoint, universal, type Comet } from './comets';
import { AU, GAUSS, J2000, RAD, cross, dot, eqToEcl, fromRaDec, len, mul, orbitAxes, sub, unit, type Vec3 } from './math';
import { astro, preciseEarth } from './precise';
import { toJd } from './time';

const YEAR = 365.2568984;
const comet = (name: string, e: number, q: number, i: number, node: number, peri: number, tp: number, period: number | null): Comet => ({ id: `p:${name}`, name, e, q, i, node, peri, tp, period, M1: null, K1: null, ...orbitAxes(i, node, peri), alpha: (1 - e) / q });
const HALLEY = comet('cometa 1P/Halley', 0.9679359957, 0.57486383, 162.190530, 59.098947, 112.241431, 2446469.973616, 27728.046);

export interface Shower {
  id: string; name: string; /** genere e numero per i testi: «delle Perseidi» */ of: string;
  /** mese (0-11) e giorno da cui cercare il massimo */ month: number; day: number;
  /** longitudine solare J2000 del massimo */ lon: number;
  /** radiante J2000 in gradi e velocita' d'ingresso in km/s, dalla tabella IMO */ ra: number; dec: number; v: number;
  /** semiasse maggiore dello sciame in au: con il radiante fissa l'orbita */ a: number;
  /** attivita': picco stretto (core) che decade di 10^(-B·gradi) prima e dopo, piu' una base larga */ core: number; B: [number, number]; wide: number; W: [number, number];
  /** giorni dal massimo in cui lo sciame e' attivo (IMO) */ from: number; to: number;
  /** dispersione delle particelle: inclinazione e perielio in gradi, dimensione relativa */ spread: [number, number, number];
  parent: Comet; note?: string;
}
/** Tabella 5 del calendario IMO 2027; orbite dei progenitori: JPL Small-Body Database. */
export const SHOWERS: Shower[] = [
  { id: 'QUA', name: 'Quadrantidi', of: 'delle Quadrantidi', month: 0, day: 1, lon: 283.15, ra: 230, dec: 49, v: 41, a: 3.1, core: 74, B: [2.5, 2.5], wide: 6, W: [3.5, 3.5], from: -7, to: 8, spread: [0.8, 1.2, 0.012], parent: comet('asteroide 2003 EH1', 0.6186585375, 1.190914555, 70.87465484, 283.00121788, 171.33885395, 2460759.7651896, 2015.80394), note: 'Il picco dura poche ore: bastano mezza giornata di anticipo o di ritardo per perderlo.' },
  { id: 'LYR', name: 'Liridi', of: 'delle Liridi', month: 3, day: 15, lon: 32.32, ra: 271, dec: 34, v: 49, a: 55, core: 16, B: [0.35, 0.35], wide: 2, W: [4, 4], from: -9, to: 7, spread: [0.6, 1, 0.01], parent: comet('cometa C/1861 G1 (Thatcher)', 0.983465, 0.9207, 79.7733, 31.8674, 213.4496, 2400930.3899, 151578.75) },
  { id: 'ETA', name: 'Eta Aquaridi', of: 'delle Eta Aquaridi', month: 3, day: 28, lon: 45.5, ra: 338, dec: -1, v: 66, a: 17.9, core: 40, B: [0.075, 0.075], wide: 10, W: [9, 12], from: -17, to: 22, spread: [1, 2, 0.02], parent: HALLEY, note: 'Dall\'Italia il radiante sorge poco prima dell\'alba: se ne vede solo una piccola parte.' },
  { id: 'PER', name: 'Perseidi', of: 'delle Perseidi', month: 7, day: 5, lon: 140.05, ra: 48, dec: 58, v: 59, a: 26, core: 88, B: [0.35, 0.35], wide: 12, W: [13, 6], from: -27, to: 11, spread: [0.7, 1.1, 0.011], parent: comet('cometa 109P/Swift-Tuttle', 0.963225755, 0.959516155, 113.453817, 139.38119, 152.98217, 2448968.49978, 48681.193) },
  { id: 'ORI', name: 'Orionidi', of: 'delle Orionidi', month: 9, day: 12, lon: 208, ra: 95, dec: 16, v: 66, a: 17.9, core: 13, B: [0.12, 0.12], wide: 7, W: [9, 9], from: -20, to: 16, spread: [1, 2, 0.02], parent: HALLEY },
  { id: 'LEO', name: 'Leonidi', of: 'delle Leonidi', month: 10, day: 8, lon: 235.27, ra: 152, dec: 22, v: 71, a: 10.3, core: 12, B: [0.39, 0.39], wide: 3, W: [5, 5], from: -12, to: 12, spread: [0.6, 1.2, 0.01], parent: comet('cometa 55P/Tempel-Tuttle', 0.905552721, 0.9764279155, 162.486575, 235.270989, 172.500274, 2450872.597734, 12141.561), note: 'Attorno al ritorno della cometa, nel 2031, sono possibili piogge più intense: il modello non le prevede.' },
  { id: 'GEM', name: 'Geminidi', of: 'delle Geminidi', month: 11, day: 5, lon: 262.2, ra: 112, dec: 33, v: 35, a: 1.31, core: 142, B: [0.39, 0.81], wide: 8, W: [6, 3], from: -10, to: 6, spread: [0.9, 1.2, 0.02], parent: comet('asteroide 3200 Fetonte', 0.8896722829, 1.271464621 * (1 - 0.8896722829), 22.31052712, 265.0988062, 322.3001681, 2461200.5 - (301.4858242 / 360) * 523.659, 523.659), note: 'È uno dei pochi sciami legati a un asteroide e non a una cometa.' }
];
export const showerOf = (id: string | null): Shower | null => SHOWERS.find((s) => s.id === id) ?? null;

/** Longitudine solare J2000 al tempo t. */
export const sunLongitude = (t: number): number => { const T = (t - J2000) / 36525; return (((SunPosition(astro(t)).elon - 1.397 * T) % 360) + 360) % 360; };
/** Meteore all'ora in condizioni ideali: modello indicativo tarato sui valori IMO. */
export function zhr(s: Shower, t: number): number {
  const d = ((sunLongitude(t) - s.lon + 540) % 360) - 180, k = d < 0 ? 0 : 1; if (d < s.from - 1 || d > s.to + 1) return 0;
  return s.core * 10 ** (-s.B[k] * Math.abs(d)) + s.wide * Math.exp(-((d / s.W[k]) ** 2));
}
/** Giorno giuliano UTC del massimo nell'anno. */
export function peakOf(s: Shower, year: number): number {
  const of = (s.lon + 0.0139697 * (year + (s.month + s.day / 30) / 12 - 2000)) % 360;
  return toJd(SearchSunLongitude(of, new Date(Date.UTC(year, s.month, s.day) - (s.month ? 0 : 5 * 864e5)), 30)!.date.getTime());
}
const yearOf = (jd: number) => new Date((jd - 2440587.5) * 864e5).getUTCFullYear();
export const nextPeak = (s: Shower, jd: number): number => { const y = yearOf(jd), p = peakOf(s, y); return p > jd - 1 ? p : peakOf(s, y + 1); };
/** Il massimo piu' vicino alla data: a dicembre quello delle Quadrantidi e' a gennaio dell'anno dopo. */
export const nearestPeak = (s: Shower, jd: number): number => { const y = yearOf(jd); return [y - 1, y, y + 1].map((n) => peakOf(s, n)).reduce((a, b) => (Math.abs(b - jd) < Math.abs(a - jd) ? b : a)); };
export const moonLight = (jd: number): number => Illumination(Body.Moon, new Date((jd - 2440587.5) * 864e5)).phase_fraction;

const GM = GAUSS * GAUSS * AU ** 3 / 86400 ** 2; // km³/s²
const earthVelocity = (t: number): Vec3 => mul(sub(preciseEarth(t + 0.05), preciseEarth(t - 0.05)), 1 / 8640);
export interface Swarm { orbit: Comet; /** velocita' eliocentrica delle particelle all'incontro */ vel: Vec3; /** velocita' relativa alla Terra prima dell'attrazione terrestre, km/s */ vg: number }
const swarms = new Map<string, Swarm>();
/** Orbita media dello sciame. Non e' presa da un catalogo: passa per la Terra al massimo, arriva dalla direzione del radiante
 *  osservato e ha l'energia del semiasse dato. La velocita' che ne esce si puo' confrontare con quella misurata. */
export function swarm(s: Shower): Swarm {
  const old = swarms.get(s.id); if (old) return old;
  const t = peakOf(s, 2027), r = preciseEarth(t), ve = earthVelocity(t), u = eqToEcl(fromRaDec(s.ra, s.dec)), R = len(r), v2 = GM * (2 / R - 1 / (s.a * AU));
  const b = dot(ve, u), vg = b + Math.sqrt(b * b - dot(ve, ve) + v2), v = sub(ve, mul(u, vg));
  const h = cross(r, v), ev = sub(mul(cross(v, h), 1 / GM), mul(r, 1 / R)), e = len(ev), H = len(h), i = Math.acos(h[2] / H) / RAD, n: Vec3 = [-h[1], h[0], 0], node = (Math.atan2(n[1], n[0]) / RAD + 360) % 360;
  const P = unit(ev), N = unit(n), peri = (Math.atan2(dot(cross(N, P), mul(h, 1 / H)), dot(N, P)) / RAD + 360) % 360;
  const orbit = comet(s.name, e, s.a * (1 - e), i, node, peri, 0, s.a ** 1.5 * YEAR), out = { orbit, vel: v, vg }; swarms.set(s.id, out); return out;
}
/** Distanza della Terra dal centro dello sciame, in au: 0 quando lo attraversa. */
export function distanceToStream(s: Shower, t: number): number {
  const o = swarm(s).orbit, e = preciseEarth(t), top = Math.min(3, Math.PI / Math.sqrt(o.alpha)), d = (x: number) => len(sub(cometPoint(o, x), e)); let best = Infinity, at = 0;
  for (let k = -60; k <= 60; k++) { const x = (k / 60) * top, v = d(x); if (v < best) { best = v; at = x; } }
  for (let h = top / 120; h > 1e-6; h /= 2) for (const x of [at - h, at + h]) { const v = d(x); if (v < best) { best = v; at = x; } }
  return best / AU;
}
/** Velocita' delle particelle rispetto alla Terra, km/s. */
export const relativeVelocity = (s: Shower, t: number): Vec3 => sub(swarm(s).vel, earthVelocity(t));
/** Da dove guardare il pianeta: versori verso il Sole e di traverso alla pioggia. */
export function viewpoint(s: Shower, t: number): { sun: Vec3; side: Vec3 } {
  const sun = unit(mul(preciseEarth(t), -1)); let side = cross(unit(relativeVelocity(s, t)), sun); if (len(side) < 0.2) side = [0, 0, 1]; side = unit(side); return { sun, side: side[2] < 0 ? mul(side, -1) : side };
}

/** Particelle dello sciame. Il moto e' quello vero; il numero e' simbolico: nella realta' distano centinaia di km una dall'altra. */
export class Stream {
  static readonly N = 9000; private static readonly STEPS = 2600;
  /** giorni coperti dalla tabella, centrati sul perielio: l'orbita intera se dura meno di sette anni */ readonly span: number;
  readonly n = Stream.N; readonly pos = new Float64Array(Stream.N * 3); private readonly k = new Float64Array(Stream.N * 7); private readonly tab = new Float64Array((Stream.STEPS + 1) * 2);
  constructor(readonly shower: Shower) {
    let seed = 20260813; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2831853 * rnd());
    const o = swarm(shower).orbit, [si, sw, sf] = shower.spread, flat = { ...o, P: [1, 0, 0] as Vec3, Q: [0, 1, 0] as Vec3 }, S = (this.span = Math.min(2600, o.period!));
    for (let j = 0; j <= Stream.STEPS; j++) { const p = cometPoint(flat, universal(flat, (j / Stream.STEPS - 0.5) * S * 0.999999)); this.tab[j * 2] = p[0]; this.tab[j * 2 + 1] = p[1]; }
    for (let j = 0; j < this.n; j++) {
      // nucleo denso che decade come l'attivita' osservata, piu' un alone largo
      const u = rnd() - 0.5, k = u < 0 ? 0 : 1, core = -Math.sign(u) * Math.log(1 - 2 * Math.abs(u) + 1e-9) / (shower.B[k] * Math.LN10), wide = gauss() * 0.55 * (shower.W[0] + shower.W[1]) / 2;
      const dn = Math.max(shower.from, Math.min(shower.to, rnd() < 0.72 ? core : wide)), q = orbitAxes(o.i + gauss() * si, o.node + dn, o.peri + gauss() * sw), f = 1 + gauss() * sf;
      this.k.set([rnd() * S, ...q.P.map((v) => v * f), ...q.Q.map((v) => v * f)], j * 7);
    }
  }
  update(t: number) {
    const S = this.span, N = Stream.STEPS, k = this.k, p = this.pos, tab = this.tab;
    for (let j = 0, o = 0, q = 0; j < this.n; j++, o += 7, q += 3) {
      let x = (k[o] + t) % S; if (x < 0) x += S; x *= N / S; const i = Math.min(N - 1, Math.floor(x)), f = x - i, a = tab[i * 2] + (tab[i * 2 + 2] - tab[i * 2]) * f, b = tab[i * 2 + 1] + (tab[i * 2 + 3] - tab[i * 2 + 1]) * f;
      p[q] = k[o + 1] * a + k[o + 4] * b; p[q + 1] = k[o + 2] * a + k[o + 5] * b; p[q + 2] = k[o + 3] * a + k[o + 6] * b;
    }
  }
}
