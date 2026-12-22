import { Body, Illumination, SearchSunLongitude, SunPosition } from 'astronomy-engine';
import { cometPoint, universal, type Comet } from './comets';
import { AU, GAUSS, J2000, RAD, orbitAxes, sub, type Vec3 } from './math';
import { astro, preciseEarth } from './precise';
import { toJd } from './time';

const make = (node: number, peri: number, q: number, i: number, tp: number, period: number | null): Comet => { const e = 0.963225755; return { id: 'c:109P', name: '109P/Swift-Tuttle', e, q, i, node, peri, tp, period, M1: null, K1: null, ...orbitAxes(i, node, peri), alpha: (1 - e) / q }; };
/** La cometa che ha lasciato lo sciame (elementi JPL, perielio dell'11 dicembre 1992). */
export const SWIFT_TUTTLE = make(139.38119, 152.98217, 0.959516155, 113.453817, 2448968.49978, 48681.193);
/** Longitudine solare (J2000) del massimo: IMO indica 140,0-140,1 gradi. */
export const PEAK_LON = 140.05;
/** Lo sciame segue l'orbita della cometa, ma il suo centro incontra la Terra al massimo di attivita'. */
export const STREAM = make(PEAK_LON, 152.6, 0.9585, 113.45, 0, null);
/** Radiante al massimo (IMO): ascensione retta e declinazione in gradi, e velocita' d'ingresso in km/s. */
export const RADIANT = { ra: 48, dec: 58, v: 59 };

/** Longitudine solare J2000 al tempo t. */
export const sunLongitude = (t: number): number => { const T = (t - J2000) / 36525; return (((SunPosition(astro(t)).elon - 1.397 * T) % 360) + 360) % 360; };
/** Meteore all'ora in condizioni ideali: modello indicativo tarato sul massimo di 100 e sul periodo 17 luglio - 24 agosto. */
export function zhr(t: number): number {
  const d = ((sunLongitude(t) - PEAK_LON + 540) % 360) - 180;
  return 88 * 10 ** (-0.35 * Math.abs(d)) + 12 * Math.exp(-((d < 0 ? d / 13 : d / 6) ** 2));
}
/** Giorno giuliano UTC del massimo nell'anno. */
export function peakOf(year: number): number {
  const of = PEAK_LON + 0.0139697 * (year + 0.6 - 2000), s = SearchSunLongitude(of, new Date(Date.UTC(year, 7, 5)), 20)!;
  return toJd(s.date.getTime());
}
export const nextPeak = (jd: number): number => { const y = new Date((jd - 2440587.5) * 864e5).getUTCFullYear(), p = peakOf(y); return p > jd - 1 ? p : peakOf(y + 1); };
export const moonLight = (jd: number): number => Illumination(Body.Moon, new Date((jd - 2440587.5) * 864e5)).phase_fraction;
/** Posizione della Terra rispetto al centro dello sciame, in au: 0 quando lo attraversa. */
export function distanceToStream(t: number): number {
  const e = preciseEarth(t); let best = Infinity, at = 0; for (let k = -60; k <= 60; k++) { const s = k * 0.05, p = cometPoint(STREAM, s), d = Math.hypot(...sub(p, e)); if (d < best) { best = d; at = s; } }
  for (let h = 0.025; h > 1e-6; h /= 2) for (const s of [at - h, at + h]) { const d = Math.hypot(...sub(cometPoint(STREAM, s), e)); if (d < best) { best = d; at = s; } }
  return best / AU;
}
/** Velocita' delle particelle rispetto alla Terra, km/s, nel punto dell'incontro. */
export function relativeVelocity(t: number): Vec3 {
  // al nodo discendente: anomalia vera 180 - perielio
  const nu = (180 - STREAM.peri) * RAD, p = STREAM.q * (1 + STREAM.e), k = (GAUSS / Math.sqrt(p)) * (AU / 86400), vx = -Math.sin(nu) * k, vy = (STREAM.e + Math.cos(nu)) * k, h = 0.01;
  const v: Vec3 = [0, 1, 2].map((c) => STREAM.P[c] * vx + STREAM.Q[c] * vy) as Vec3, a = preciseEarth(t - h), b = preciseEarth(t + h);
  return [0, 1, 2].map((c) => v[c] - (b[c] - a[c]) / (2 * h * 86400)) as Vec3;
}

/** Particelle dello sciame. Il moto e' quello vero; il numero e' simbolico: nella realta' distano centinaia di km una dall'altra. */
export class Stream {
  static readonly SPAN = 2600; // giorni coperti dalla tabella, centrati sul perielio
  readonly pos: Float64Array; private readonly k: Float64Array; private readonly tab: Float64Array; private static readonly STEPS = 2600;
  constructor(readonly n = 9000) {
    let seed = 20260813; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2831853 * rnd());
    this.pos = new Float64Array(n * 3); this.k = new Float64Array(n * 7); this.tab = new Float64Array((Stream.STEPS + 1) * 2);
    const flat = { ...STREAM, P: [1, 0, 0] as Vec3, Q: [0, 1, 0] as Vec3 };
    for (let j = 0; j <= Stream.STEPS; j++) { const p = cometPoint(flat, universal(flat, (j / Stream.STEPS - 0.5) * Stream.SPAN)); this.tab[j * 2] = p[0]; this.tab[j * 2 + 1] = p[1]; }
    for (let j = 0; j < n; j++) {
      // nucleo denso (dimezza in poco meno di un giorno) piu' un alone largo
      const u = rnd() - 0.5, core = -Math.sign(u) * Math.log(1 - 2 * Math.abs(u) + 1e-9) * 1.24, dn = rnd() < 0.72 ? core : gauss() * 7, o = orbitAxes(STREAM.i + gauss() * 0.7, STREAM.node + Math.max(-28, Math.min(16, dn)), STREAM.peri + gauss() * 1.1), f = 1 + gauss() * 0.011;
      this.k.set([rnd() * Stream.SPAN, ...o.P.map((v) => v * f), ...o.Q.map((v) => v * f)], j * 7);
    }
  }
  update(t: number) {
    const S = Stream.SPAN, N = Stream.STEPS, k = this.k, p = this.pos, tab = this.tab;
    for (let j = 0, o = 0, q = 0; j < this.n; j++, o += 7, q += 3) {
      let x = (k[o] + t) % S; if (x < 0) x += S; x *= N / S; const i = Math.min(N - 1, Math.floor(x)), f = x - i, a = tab[i * 2] + (tab[i * 2 + 2] - tab[i * 2]) * f, b = tab[i * 2 + 1] + (tab[i * 2 + 3] - tab[i * 2 + 1]) * f;
      p[q] = k[o + 1] * a + k[o + 4] * b; p[q + 1] = k[o + 2] * a + k[o + 5] * b; p[q + 2] = k[o + 3] * a + k[o + 6] * b;
    }
  }
}
