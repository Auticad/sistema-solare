import raw from '../data/comete.json';
import { AU, GAUSS, orbitAxes, type Vec3 } from './math';

export interface Comet { id: string; name: string; e: number; q: number; i: number; node: number; peri: number; tp: number; /** giorni; null se l'orbita non e' chiusa */ period: number | null; M1: number | null; K1: number | null; P: Vec3; Q: Vec3; /** 1/a in 1/au: negativo per le iperboli */ alpha: number }
type Row = [string, number, number, number, number, number, number, number | null, number | null, number | null];
export const COMETS_DATE: string = raw.aggiornate;
export const COMETS: Comet[] = (raw.dati as Row[]).map(([name, e, q, i, node, peri, tp, period, M1, K1]) =>
  ({ id: `c:${name}`, name, e, q, i, node, peri, tp, period, M1, K1, ...orbitAxes(i, node, peri), alpha: (1 - e) / q }));

/** Funzioni di Stumpff c2 e c3: una sola formula per ellissi, parabole e iperboli. */
function stumpff(z: number): [number, number] {
  if (Math.abs(z) < 1e-4) return [0.5 - z / 24 + z * z / 720, 1 / 6 - z / 120 + z * z / 5040];
  if (z > 0) { const r = Math.sqrt(z); return [(1 - Math.cos(r)) / z, (r - Math.sin(r)) / (z * r)]; }
  const r = Math.sqrt(-z); return [(Math.cosh(r) - 1) / -z, (Math.sinh(r) - r) / (-z * r)];
}
/** Anomalia universale s dopo dt giorni dal perielio (Newton con ripiego per bisezione). */
export function universal(c: Comet, dt: number): number {
  if (c.period) dt = dt - c.period * Math.floor(dt / c.period + 0.5);
  const tau = GAUSS * Math.abs(dt), f = (s: number) => { const [c2, c3] = stumpff(c.alpha * s * s); return [c.q * s + c.e * s * s * s * c3 - tau, c.q + c.e * s * s * c2]; };
  let lo = 0, hi = 1; while (f(hi)[0] < 0) { lo = hi; hi *= 2; }
  let s = (lo + hi) / 2;
  for (let k = 0; k < 60; k++) {
    const [v, d] = f(s); if (v > 0) hi = s; else lo = s;
    let n = s - v / d; if (!(n > lo && n < hi)) n = (lo + hi) / 2;
    if (Math.abs(n - s) < 1e-12 * (1 + s)) { s = n; break; } s = n;
  }
  return dt < 0 ? -s : s;
}
/** Giorni dal perielio per il valore s: l'inverso di universal, valido anche oltre un giro. */
export const cometDays = (c: Comet, s: number): number => (c.q * s + c.e * s * s * s * stumpff(c.alpha * s * s)[1]) / GAUSS;
/** Posizione eliocentrica in km per il valore s. */
export function cometPoint(c: Comet, s: number): Vec3 {
  const z = c.alpha * s * s, [c2, c3] = stumpff(z), x = (c.q - s * s * c2) * AU, y = Math.sqrt(c.q * (1 + c.e)) * s * (1 - z * c3) * AU;
  return [c.P[0] * x + c.Q[0] * y, c.P[1] * x + c.Q[1] * y, c.P[2] * x + c.Q[2] * y];
}
export const cometPosition = (c: Comet, t: number): Vec3 => cometPoint(c, universal(c, t - c.tp));
/** Valore di s a cui la cometa arriva alla distanza r (au), o all'afelio se non ci arriva. */
export function reach(c: Comet, r: number): number {
  const top = c.alpha > 0 ? Math.PI / Math.sqrt(c.alpha) : Infinity, dist = (s: number) => c.q + c.e * s * s * stumpff(c.alpha * s * s)[0];
  if (top < Infinity && dist(top) <= r) return top;
  if (r <= c.q) return 0;
  let lo = 0, hi = 1; while (hi < top && dist(hi) < r) hi *= 2;
  hi = Math.min(hi, top);
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (dist(m) < r) lo = m; else hi = m; }
  return lo;
}
/** Magnitudine totale stimata: distanze dal Sole e dalla Terra in au. */
export const cometMagnitude = (c: Comet, r: number, d: number): number | null => (c.M1 === null ? null : c.M1 + 5 * Math.log10(d) + (c.K1 ?? 10) * Math.log10(r));
