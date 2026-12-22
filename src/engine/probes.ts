import raw from '../data/sonde.json';
import { AU, GAUSS, add, mul, type Vec3 } from './math';
import type { PlanetId } from './planets';

/** GM dei pianeti incontrati, km³/s². */
const MU: Partial<Record<PlanetId, number>> = { earth: 398600.435, jupiter: 126686531.9, saturn: 37931206.23, uranus: 5793951.3, neptune: 6835099.97 };
const SUN_MU = GAUSS * GAUSS * AU ** 3 / 86400 ** 2;
/** Nodo: istante e stato (posizione in km, velocita' in km/s) da JPL Horizons. */
type Node = [number, number, number, number, number, number, number];
const nodes = (a: number[]): Node[] => Array.from({ length: a.length / 7 }, (_, k) => a.slice(k * 7, k * 7 + 7) as Node);
export interface Encounter { host: PlanetId; nodes: Node[]; /** istante (TDB) e distanza dal centro nel punto piu' vicino */ jd: number; km: number }
export interface Probe {
  id: string; name: string; launch: string; /** esce dal sistema solare: dopo i dati JPL la rotta si puo' prolungare */ leaving: boolean; /** attorno al punto L2, seguito rispetto alla Terra */ l2: boolean; /** la prua guarda la Terra o il Sole */ aim: 'earth' | 'sun';
  size: string; note: string; nodes: Node[]; start: number; end: number; encounters: Encounter[];
}

/** Moto a due corpi da uno stato noto, con la variabile universale: vale per ellissi e iperboli. dt in secondi. */
export function propagate(s: Node, dt: number, mu: number): Vec3 {
  const r: Vec3 = [s[1], s[2], s[3]], v: Vec3 = [s[4], s[5], s[6]]; if (dt === 0) return r;
  const q = Math.sqrt(mu), r0 = Math.hypot(...r), vr = (r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) / q, al = 2 / r0 - (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) / mu, T = q * dt; let C = 0.5, S = 1 / 6, d = r0;
  const f = (x: number) => {
    const z = al * x * x; if (Math.abs(z) < 1e-6) { C = 0.5 - z / 24; S = 1 / 6 - z / 120; } else if (z > 0) { const w = Math.sqrt(z); C = (1 - Math.cos(w)) / z; S = (w - Math.sin(w)) / w ** 3; } else { const w = Math.sqrt(-z); C = (Math.cosh(w) - 1) / -z; S = (Math.sinh(w) - w) / w ** 3; }
    d = vr * x * (1 - z * S) + (1 - al * r0) * x * x * C + r0; return vr * x * x * C + (1 - al * r0) * x ** 3 * S + r0 * x;
  };
  let lo = 0, hi = 0, step = Math.sqrt(r0) * Math.sign(dt); if (dt > 0) { hi = step; while (f(hi) < T) { lo = hi; hi *= 2; } } else { lo = step; while (f(lo) > T) { hi = lo; lo *= 2; } }
  let x = (lo + hi) / 2;
  for (let k = 0; k < 80; k++) { const e = f(x) - T; if (e > 0) hi = x; else lo = x; let n = x - e / d; if (!(n > lo && n < hi)) n = (lo + hi) / 2; if (Math.abs(n - x) < 1e-11 * Math.abs(x)) { x = n; break; } x = n; }
  f(x); const a = 1 - (x * x / r0) * C, b = dt - (x ** 3 / q) * S; return [a * r[0] + b * v[0], a * r[1] + b * v[1], a * r[2] + b * v[2]];
}
/** Indice del nodo che precede t. */
function before(l: Node[], t: number): number { let a = 0, b = l.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (l[m][0] <= t) a = m; else b = m; } return a; }
/** Fra due nodi: la rotta che parte dal primo e quella che arriva al secondo, mescolate con continuita'. */
function between(l: Node[], t: number, mu: number): Vec3 {
  const k = before(l, t), a = l[k], b = l[k + 1], p = propagate(a, (t - a[0]) * 86400, mu); if (t > b[0]) return propagate(b, (t - b[0]) * 86400, mu);
  const u = (t - a[0]) / (b[0] - a[0]), w = u * u * (3 - 2 * u), q = propagate(b, (t - b[0]) * 86400, mu); return add(mul(p, 1 - w), mul(q, w));
}
/** Vicino al punto L2 il moto a due corpi non vale: polinomio cubico su posizioni e velocita'. */
function hermite(l: Node[], t: number): Vec3 {
  const k = before(l, t), a = l[k], b = l[k + 1], h = (b[0] - a[0]) * 86400, u = (t - a[0]) / (b[0] - a[0]), u2 = u * u, u3 = u2 * u;
  return [1, 2, 3].map((c) => (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * a[c + 3] + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * b[c + 3]) as Vec3;
}
/** Plutone attrae troppo poco per piegare la rotta: basta il polinomio. */
const relative = (host: PlanetId, l: Node[], t: number): Vec3 => (host === 'pluto' ? hermite(l, t) : between(l, t, MU[host]!));
const closest = (host: PlanetId, l: Node[]): Encounter => {
  const d = (t: number) => Math.hypot(...relative(host, l, t)); let best = l[0][0], v = Infinity; const a = l[0][0], b = l[l.length - 1][0];
  for (let t = a; t <= b; t += 0.02) { const x = d(t); if (x < v) { v = x; best = t; } } for (let h = 0.01; h > 1e-6; h /= 2) for (const t of [best - h, best + h]) { const x = d(t); if (x < v) { v = x; best = t; } }
  return { host, nodes: l, jd: best, km: v };
};
type Info = [string, string, string, boolean, boolean, 'earth' | 'sun', string, string];
const LIST: Info[] = [
  ['-31', 'Voyager 1', '5 settembre 1977', true, false, 'earth', 'antenna di 3,7 m', 'L\'oggetto costruito dall\'uomo più lontano. Dal 2012 è nello spazio interstellare.'],
  ['-32', 'Voyager 2', '20 agosto 1977', true, false, 'earth', 'antenna di 3,7 m', 'L\'unica sonda che ha visitato Urano e Nettuno. Dal 2018 è nello spazio interstellare.'],
  ['-23', 'Pioneer 10', '3 marzo 1972', true, false, 'earth', 'antenna di 2,7 m', 'La prima a superare la fascia degli asteroidi e a raggiungere Giove. Ultimo segnale nel 2003.'],
  ['-24', 'Pioneer 11', '6 aprile 1973', true, false, 'earth', 'antenna di 2,7 m', 'La prima a raggiungere Saturno. I contatti si sono interrotti nel 1995.'],
  ['-98', 'New Horizons', '19 gennaio 2006', true, false, 'earth', 'antenna di 2,1 m', 'Ha raggiunto Plutone nel 2015 e Arrokoth nel 2019.'],
  ['-96', 'Parker Solar Probe', '12 agosto 2018', false, false, 'sun', 'scudo termico di 2,3 m', 'La sonda più veloce e quella passata più vicina al Sole.'],
  ['-144', 'Solar Orbiter', '10 febbraio 2020', false, false, 'sun', 'pannelli aperti: 18 m', 'Fotografa il Sole da vicino e, grazie a Venere, alza a poco a poco l\'orbita verso i suoi poli.'],
  ['-170', 'James Webb', '25 dicembre 2021', false, true, 'sun', 'schermo solare di 21 × 14 m', 'Il telescopio spaziale gira attorno al punto L2, a circa 1,5 milioni di km dalla Terra, dal lato opposto al Sole.'],
  ['-28', 'Juice', '14 aprile 2023', false, false, 'earth', 'pannelli aperti: 27 m', 'Sonda europea diretta a Giove e a Ganimede: l\'arrivo è previsto nel 2031.'],
  ['-159', 'Europa Clipper', '14 ottobre 2024', false, false, 'earth', 'pannelli aperti: 30 m', 'Diretta a Giove per studiare la luna Europa: l\'arrivo è previsto nel 2030.']
];
const data = raw.sonde as unknown as Record<string, { nodi: number[]; incontri: [PlanetId, number[]][] }>;
export const PROBES_DATE: string = raw.aggiornate;
export const PROBES: Probe[] = LIST.map(([n, name, launch, leaving, l2, aim, size, note]) => { const l = nodes(data[n].nodi); return { id: `v:${n}`, name, launch, leaving, l2, aim, size, note, nodes: l, start: l[0][0], end: l[l.length - 1][0], encounters: data[n].incontri.map(([h, k]) => closest(h, nodes(k))) }; });

/** Vero se la rotta e' nota (o prolungabile) al tempo t. */
export const probeKnown = (p: Probe, t: number): boolean => t >= p.start && (p.leaving || t <= p.end);
/** Rotta attorno al Sole; per James Webb posizione rispetto alla Terra. */
export const probeCruise = (p: Probe, t: number): Vec3 => (p.l2 ? hermite(p.nodes, t) : between(p.nodes, t, SUN_MU));
/** Durante un incontro: posizione rispetto al pianeta e peso, che sfuma nelle 24 ore alle estremita'. */
export function probeNear(p: Probe, t: number): { host: PlanetId; at: Vec3; weight: number } | null {
  for (const e of p.encounters) { const a = e.nodes[0][0], b = e.nodes[e.nodes.length - 1][0]; if (t > a && t < b) { const u = Math.min(1, t - a, b - t); return { host: e.host, at: relative(e.host, e.nodes, t), weight: u * u * (3 - 2 * u) }; } }
  return null;
}
