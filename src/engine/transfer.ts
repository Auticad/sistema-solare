/** Viaggi fra pianeti: problema di Lambert (che orbita porta da un punto a un altro in un tempo dato) e ricerca delle finestre di lancio.
 *  Nessuna dipendenza dalla grafica. Posizioni in km, velocita' in km/s, tempi in giorni giuliani (TDB). */
import { AU, cross, dot, len, sub, unit, type Vec3 } from './math';
import { PLANETS, planetPosition, type Planet } from './planets';

export const MU_SUN = 1.32712440018e11;
const DAY = 86400;
/** Costante gravitazionale per massa dei pianeti, km^3/s^2. */
export const GM: Record<string, number> = { mercury: 22032, venus: 324859, earth: 398600.4, mars: 42828.4, jupiter: 126686534, saturn: 37931187, uranus: 5793939, neptune: 6836529, pluto: 870.3 };
/** Hanno una superficie attorno a cui parcheggiare in orbita bassa: per questi si calcola anche la spinta dei motori. */
export const ROCKY = new Set(['mercury', 'venus', 'earth', 'mars']);
/** Quota dell'orbita di parcheggio, km. */
export const PARKING = 300;

const stumpC = (z: number) => (z > 1e-6 ? (1 - Math.cos(Math.sqrt(z))) / z : z < -1e-6 ? (Math.cosh(Math.sqrt(-z)) - 1) / -z : 0.5 - z / 24);
const stumpS = (z: number) => { if (z > 1e-6) { const s = Math.sqrt(z); return (s - Math.sin(s)) / (s * s * s); } if (z < -1e-6) { const s = Math.sqrt(-z); return (Math.sinh(s) - s) / (s * s * s); } return 1 / 6 - z / 120; };
/** Lambert con le variabili universali (Curtis, Orbital Mechanics, algoritmo 5.2): velocita' alla partenza e all'arrivo. `tof` in secondi. Meno di un giro. */
export function lambert(r1: Vec3, r2: Vec3, tof: number, mu = MU_SUN, prograde = true): { v1: Vec3; v2: Vec3; angle: number } | null {
  const a = len(r1), b = len(r2), c = cross(r1, r2); let th = Math.acos(Math.max(-1, Math.min(1, dot(r1, r2) / (a * b)))); if (prograde ? c[2] < 0 : c[2] >= 0) th = 2 * Math.PI - th;
  const A = Math.sin(th) * Math.sqrt((a * b) / (1 - Math.cos(th))); if (!(Math.abs(A) > 1e-9) || !(tof > 0)) return null;
  const y = (z: number) => a + b + (A * (z * stumpS(z) - 1)) / Math.sqrt(stumpC(z)), F = (z: number) => { const v = y(z); return v < 0 ? -Infinity : (v / stumpC(z)) ** 1.5 * stumpS(z) + A * Math.sqrt(v) - Math.sqrt(mu) * tof; };
  let hi = 4 * Math.PI * Math.PI - 1e-6, lo = -1; while (F(lo) > 0 && lo > -1e5) lo *= 2; if (F(lo) > 0 || F(hi) < 0) return null;
  for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; if (F(m) > 0) hi = m; else lo = m; }
  const Y = y((lo + hi) / 2); if (!(Y > 0)) return null; const f = 1 - Y / a, g = A * Math.sqrt(Y / mu), gd = 1 - Y / b;
  return { v1: [(r2[0] - f * r1[0]) / g, (r2[1] - f * r1[1]) / g, (r2[2] - f * r1[2]) / g], v2: [(gd * r2[0] - r1[0]) / g, (gd * r2[1] - r1[1]) / g, (gd * r2[2] - r1[2]) / g], angle: th };
}
/** Posizione e velocita' di un pianeta rispetto al Sole. */
export function state(p: Planet, t: number): { r: Vec3; v: Vec3 } { const h = 0.02, a = planetPosition(p, t - h), b = planetPosition(p, t + h); return { r: planetPosition(p, t), v: [(b[0] - a[0]) / (2 * h * DAY), (b[1] - a[1]) / (2 * h * DAY), (b[2] - a[2]) / (2 * h * DAY)] }; }

export interface Trip {
  from: string; to: string; dep: number; arr: number; days: number; r1: Vec3; v1: Vec3; r2: Vec3; angle: number;
  /** velocita' in eccesso rispetto al pianeta, alla partenza e all'arrivo, km/s */ vInfDep: number; vInfArr: number; /** energia caratteristica, km^2/s^2 */ c3: number;
  /** spinta dei motori da un'orbita bassa di partenza e per entrare in un'orbita bassa all'arrivo, km/s; null per i giganti gassosi */ dvDep: number | null; dvArr: number | null;
}
const burn = (p: Planet, vInf: number): number | null => { if (!ROCKY.has(p.id)) return null; const r = p.radius + PARKING, mu = GM[p.id]; return Math.sqrt(vInf * vInf + (2 * mu) / r) - Math.sqrt(mu / r); };
/** La rotta fra due pianeti per una data di partenza e una durata. Null se non esiste un'ellisse ragionevole. */
export function trip(a: Planet, b: Planet, dep: number, days: number): Trip | null {
  const A = state(a, dep), B = state(b, dep + days), l = lambert(A.r, B.r, days * DAY); if (!l) return null;
  const v2 = dot(l.v1, l.v1), energy = v2 / 2 - MU_SUN / len(A.r); if (energy >= 0) return null; // via di fuga: non e' un trasferimento
  const vd = len(sub(l.v1, A.v)), va = len(sub(l.v2, B.v));
  return { from: a.id, to: b.id, dep, arr: dep + days, days, r1: A.r, v1: l.v1, r2: B.r, angle: l.angle, vInfDep: vd, vInfArr: va, c3: vd * vd, dvDep: burn(a, vd), dvArr: burn(b, va) };
}
/** Quanto costa un viaggio: la somma delle due velocita' in eccesso. E' il criterio con cui si cercano le finestre. */
export const cost = (t: Trip): number => t.vInfDep + t.vInfArr;
/** Trasferimento di Hohmann fra orbite circolari: durata in giorni e intervallo fra due finestre (periodo sinodico). */
export function hohmann(a: Planet, b: Planet): { days: number; synodic: number } { const r1 = a.el[0] * AU, r2 = b.el[0] * AU, P = (r: number) => (2 * Math.PI * Math.sqrt(r ** 3 / MU_SUN)) / DAY; return { days: P((r1 + r2) / 2) / 2, synodic: 1 / Math.abs(1 / P(r1) - 1 / P(r2)) }; }

export interface Chart { from: string; to: string; dep0: number; depStep: number; nDep: number; tof0: number; tofStep: number; nTof: number; /** costo per ogni coppia partenza/durata, riga per riga dalla durata piu' breve; NaN dove non c'e' rotta */ cost: Float32Array; min: number }
/** Il diagramma delle finestre: costo del viaggio per ogni data di partenza e ogni durata. */
export function chart(a: Planet, b: Planet, from: number, nDep = 220, nTof = 64): Chart {
  const h = hohmann(a, b), span = Math.min(2.5 * h.synodic, 365.25 * 12), tof0 = h.days * 0.45, tof1 = h.days * 1.7, g: Chart = { from: a.id, to: b.id, dep0: from, depStep: span / (nDep - 1), nDep, tof0, tofStep: (tof1 - tof0) / (nTof - 1), nTof, cost: new Float32Array(nDep * nTof), min: Infinity };
  for (let j = 0; j < nTof; j++) for (let i = 0; i < nDep; i++) { const t = trip(a, b, g.dep0 + i * g.depStep, g.tof0 + j * g.tofStep), c = t ? cost(t) : NaN; g.cost[j * nDep + i] = c; if (c < g.min) g.min = c; }
  return g;
}
/** Le finestre di lancio: i minimi del diagramma, uno per periodo sinodico, rifiniti al giorno. */
export function windows(a: Planet, b: Planet, g: Chart, max = 3): Trip[] {
  const best = new Array<[number, number]>(g.nDep); for (let i = 0; i < g.nDep; i++) { let m = Infinity, at = 0; for (let j = 0; j < g.nTof; j++) { const c = g.cost[j * g.nDep + i]; if (c < m) { m = c; at = j; } } best[i] = [m, at]; }
  const gap = Math.max(3, Math.round((0.45 * hohmann(a, b).synodic) / g.depStep)), out: Trip[] = [];
  for (let i = 1; i < g.nDep - 1 && out.length < max; i++) {
    let low = Number.isFinite(best[i][0]); for (let k = Math.max(0, i - gap); low && k <= Math.min(g.nDep - 1, i + gap); k++) if (best[k][0] < best[i][0]) low = false; if (!low) continue;
    // rifinitura: si prova a spostare partenza e durata di passi via via piu' piccoli
    let d = g.dep0 + i * g.depStep, f = g.tof0 + best[i][1] * g.tofStep, cur = trip(a, b, d, f); if (!cur) continue;
    for (let s = Math.max(g.depStep, g.tofStep); s > 0.2; s /= 2) for (let moved = true; moved; ) { moved = false; for (const [dx, dy] of [[s, 0], [-s, 0], [0, s], [0, -s]]) { const t = trip(a, b, d + dx, f + dy); if (t && cost(t) < cost(cur) - 1e-9) { cur = t; d += dx; f += dy; moved = true; } } }
    out.push(cur); i += gap;
  }
  return out;
}
/** Elementi dell'ellisse di trasferimento, per disegnarla e per sapere dov'e' la sonda in un dato momento. */
export function conic(t: Trip): { a: number; e: number; P: Vec3; Q: Vec3; nu1: number; at: (jd: number) => Vec3; path: (n: number) => Vec3[] } {
  const h = cross(t.r1, t.v1), r = len(t.r1), ev: Vec3 = (() => { const c = cross(t.v1, h); return [c[0] / MU_SUN - t.r1[0] / r, c[1] / MU_SUN - t.r1[1] / r, c[2] / MU_SUN - t.r1[2] / r]; })(), e = len(ev), p = dot(h, h) / MU_SUN, a = p / (1 - e * e);
  const P = e > 1e-8 ? unit(ev) : unit(t.r1), Q = unit(cross(unit(h), P)), nu1 = Math.atan2(dot(t.r1, Q), dot(t.r1, P)), pos = (nu: number): Vec3 => { const d = p / (1 + e * Math.cos(nu)), x = d * Math.cos(nu), y = d * Math.sin(nu); return [P[0] * x + Q[0] * y, P[1] * x + Q[1] * y, P[2] * x + Q[2] * y]; };
  const n = Math.sqrt(MU_SUN / a ** 3), M = (nu: number) => { const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2)); return E - e * Math.sin(E); }, M1 = M(nu1);
  const time = (nu: number) => { let d = M(nu) - M1; while (d < 0) d += 2 * Math.PI; return d / n / DAY; };
  const at = (jd: number): Vec3 => { const want = Math.max(0, Math.min(t.days, jd - t.dep)); let lo = 0, hi = t.angle; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (time(nu1 + m) < want) lo = m; else hi = m; } return pos(nu1 + (lo + hi) / 2); };
  return { a, e, P, Q, nu1, at, path: (k: number) => Array.from({ length: k + 1 }, (_, i) => pos(nu1 + (t.angle * i) / k)) };
}
export const TRAVEL = PLANETS.filter((p) => p.id !== 'pluto');
