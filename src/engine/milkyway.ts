/** Modello della Via Lattea ricavato dalle misure. Nessuna dipendenza dalla grafica.
 *  Coordinate galattocentriche in kiloparsec: x dal Sole verso il centro e oltre, y nel verso della rotazione al Sole, z verso il polo nord galattico.
 *  Il Sole sta in (-R0, 0, 0). */
import { CE, RAD, SE, type Vec3 } from './math';

/** anni luce in un kiloparsec */ export const KPC = 3261.56;
/** Distanza del Sole dal centro, kpc, e velocita' di rotazione, km/s: Reid e altri 2019. */
export const R0 = 8.15, SUN_SPEED = 236;
/** Durata di un giro del Sole attorno al centro, in milioni di anni. */
export const GALACTIC_YEAR = (2 * Math.PI * R0 * 3.0857e16) / SUN_SPEED / 3.15576e7 / 1e6;
// da equatoriale J2000 a galattico: righe della matrice (polo nord galattico a 192,859 e +27,128 gradi)
const A = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]];
export const eqToGal = (v: Vec3): Vec3 => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as Vec3;
export const eclToGal = (v: Vec3): Vec3 => eqToGal([v[0], CE * v[1] - SE * v[2], SE * v[1] + CE * v[2]]);
/** Direzione dal Sole, date longitudine e latitudine galattiche in gradi. */
export const fromLb = (l: number, b: number): Vec3 => [Math.cos(b * RAD) * Math.cos(l * RAD), Math.cos(b * RAD) * Math.sin(l * RAD), Math.sin(b * RAD)];
/** Punto del piano galattico: beta e' l'azimut visto dal centro, zero verso il Sole, crescente nel verso della rotazione (gradi). */
export const polar = (beta: number, R: number): Vec3 => [-R * Math.cos(beta * RAD), R * Math.sin(beta * RAD), 0];
export const SUN: Vec3 = polar(0, R0);

/** Un braccio: spirale logaritmica a tratti. ln(R / Rk) = -(beta - beta_k) tan(psi), come in Reid e altri 2019, tabella 2. */
export interface Arm { id: string; name: string; /** nodi (beta, R) da fuori verso dentro */ knots: [number, number][]; /** intervalli di beta coperti dalle misure */ measured: [number, number][]; /** dove mettere il nome */ label: number; /** larghezza al Sole, kpc */ width: number; weight: number }
/** Raggio di una spirale misurata: nodo (bk, Rk), inclinazioni prima e dopo il nodo. */
const fit = (bk: number, Rk: number, lo: number, hi: number) => (b: number) => Rk * Math.exp(-(b - bk) * RAD * Math.tan((b < bk ? lo : hi) * RAD));
const outer = fit(18, 12.24, 3.0, 9.4), norma = fit(18, 4.46, -1.0, 19.5), sct = fit(23, 4.91, 14.1, 12.1), sgr = fit(24, 6.04, 17.1, 1.0), per = fit(40, 8.87, 10.3, 8.7), loc = fit(9, 8.26, 11.4, 11.4);
/** Quattro bracci principali e lo sperone locale. I tratti fuori da `measured` prolungano le spirali misurate: lato lontano e bordi non hanno distanze dirette. */
export const ARMS: Arm[] = [
  // la Norma, dopo un giro attorno al centro, diventa con ogni probabilita' il braccio Esterno: qui e' una spirale sola
  { id: 'norma', name: 'Braccio della Norma ed Esterno', knots: [[-80, 15.2], [-16, outer(-16)], [18, 12.24], [71, outer(71)], [365, norma(5)], [378, 4.46], [414, norma(54)]], measured: [[-16, 71], [365, 414]], label: 45, width: 0.4, weight: 1 },
  { id: 'scudo', name: 'Braccio dello Scudo-Centauro', knots: [[-280, 15.5], [0, sct(0)], [23, 4.91], [104, sct(104)]], measured: [[0, 104]], label: 75, width: 0.23, weight: 1.15 },
  { id: 'sagittario', name: 'Braccio del Sagittario-Carena', knots: [[-164, 14], [2, sgr(2)], [24, 6.04], [97, sgr(97)], [160, 5.2]], measured: [[2, 97]], label: 60, width: 0.27, weight: 0.85 },
  { id: 'perseo', name: 'Braccio di Perseo', knots: [[-126, 15], [-23, per(-23)], [40, 8.87], [115, per(115)], [210, 4.6]], measured: [[-23, 115]], label: -15, width: 0.35, weight: 1.15 },
  { id: 'locale', name: 'Braccio Locale (di Orione)', knots: [[-8, loc(-8)], [9, 8.26], [34, loc(34)]], measured: [[-8, 34]], label: 25, width: 0.31, weight: 0.3 }
];
/** Raggio del braccio all'azimut beta (fuori dai nodi: NaN). */
export function armRadius(a: Arm, beta: number): number {
  const k = a.knots; if (beta < k[0][0] || beta > k[k.length - 1][0]) return NaN; let i = 1; while (i < k.length - 1 && beta > k[i][0]) i++;
  const [b0, r0] = k[i - 1], [b1, r1] = k[i]; return Math.exp(Math.log(r0) + ((beta - b0) / (b1 - b0)) * Math.log(r1 / r0));
}
export const isMeasured = (a: Arm, beta: number) => a.measured.some(([lo, hi]) => beta >= lo && beta <= hi);
/** Barra centrale: semilunghezza e angolo rispetto alla linea Sole-centro, con l'estremo vicino nel primo quadrante. */
export const BAR = { half: 4.6, angle: 28 };
/** Incurvatura del disco oltre 7,7 kpc, in kpc: legge di potenza dalle Cefeidi (Chen e altri 2019). Sale verso longitudini attorno a 90 gradi. */
export const warp = (R: number, beta: number) => (R > 7.72 ? 0.06 * (R - 7.72) ** 1.33 * Math.sin((beta - 17.5) * RAD) : 0);
/** Nubi di Magellano: longitudine, latitudine, distanza in kpc. */
export const CLOUDS = [{ id: 'lmc', name: 'Grande Nube di Magellano', l: 280.47, b: -32.89, d: 49.6, size: 1.5, n: 5000 }, { id: 'smc', name: 'Piccola Nube di Magellano', l: 302.81, b: -44.33, d: 62.4, size: 0.9, n: 2400 }];
export const cloudAt = (c: { l: number; b: number; d: number }): Vec3 => { const v = fromLb(c.l, c.b); return [v[0] * c.d - R0, v[1] * c.d, v[2] * c.d]; };

/** Numeri casuali ripetibili. */
export function rng(seed: number) { let s = seed >>> 0; const u = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const g = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()); return { u, g }; }

/** Punti luminosi: posizione (kpc), colore e peso, misura in kpc. Sette numeri per punto: x y z r g b a, piu' la misura a parte. */
export interface Cloud { n: number; data: Float32Array; size: Float32Array }
export function bag(max: number) { const data = new Float32Array(max * 7), size = new Float32Array(max); let n = 0; return { put(p: Vec3, c: readonly [number, number, number], a: number, s: number) { if (n >= max) return; data.set([p[0], p[1], p[2], c[0], c[1], c[2], a], n * 7); size[n++] = s; }, done: (): Cloud => ({ n, data: data.subarray(0, n * 7), size: size.subarray(0, n) }) }; }
export const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Punti lungo un braccio, scelti in proporzione alla lunghezza e alla luminosita'. */
function alongArm(a: Arm, r: ReturnType<typeof rng>, count: number, each: (beta: number, R: number) => void) {
  const K = 600, b0 = a.knots[0][0], b1 = a.knots[a.knots.length - 1][0], cdf = new Float64Array(K + 1);
  for (let i = 0; i < K; i++) { const b = b0 + ((i + 0.5) / K) * (b1 - b0), R = armRadius(a, b); cdf[i + 1] = cdf[i] + R * smooth(16, 12, R) * smooth(3.3, 4.2, R) * (0.55 + 0.45 * Math.sin(b * 0.21 + a.width * 40) ** 2); }
  for (let n = 0; n < count; n++) { const x = r.u() * cdf[K]; let lo = 0, hi = K; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cdf[m] <= x) lo = m; else hi = m; } const b = b0 + ((lo + r.u()) / K) * (b1 - b0); each(b, armRadius(a, b)); }
}
/** Costruisce stelle e polvere. `amount` scala il numero dei punti. */
export function build(amount = 1, seed = 7): { stars: Cloud; dust: Cloud } {
  const r = rng(seed), N = (n: number) => Math.round(n * amount), stars = bag(N(232000) + 400), dust = bag(N(34000));
  const warm = [1, 0.86, 0.66] as const, blue = [0.62, 0.76, 1] as const, gold = [1, 0.78, 0.5] as const, pink = [1, 0.36, 0.55] as const;
  const lift = (p: Vec3): Vec3 => { const R = Math.hypot(p[0], p[1]); return [p[0], p[1], p[2] + warp(R, Math.atan2(p[1], -p[0]) / RAD)]; };
  // disco: densita' esponenziale, scala 2,6 kpc, troncato a 16; spessore 0,3 kpc
  for (let i = 0; i < N(78000); i++) { let R = 0; do R = -2.6 * Math.log(1 - r.u()) - 2.6 * Math.log(1 - r.u()); while (R > 16.5 || R < 0.4); const f = r.u() * 360, p = polar(f, R); p[2] = 0.26 * r.g() * (R > 14 ? 1.4 : 1); stars.put(lift(p), warm, 0.05 * smooth(16.5, 13, R), 0.17 + 0.1 * r.u()); }
  // bracci: stelle giovani azzurre, strette attorno alla cresta, e regioni di idrogeno rosate
  for (const a of ARMS) {
    const w = (R: number) => a.width * Math.max(0.75, 1 + 0.11 * (R - R0));
    alongArm(a, r, N(17000 * a.weight), (b, R) => { const p = polar(b + (r.g() * 0.35) / R / RAD, R + r.g() * w(R)); p[2] = 0.07 * r.g(); stars.put(lift(p), blue, 0.085, 0.11 + 0.09 * r.u()); });
    alongArm(a, r, N(7000 * a.weight), (b, R) => { const p = polar(b, R + r.g() * w(R) * 1.9); p[2] = 0.16 * r.g(); stars.put(lift(p), warm, 0.06, 0.16 + 0.08 * r.u()); });
    alongArm(a, r, N(650 * a.weight), (b, R) => { const p = polar(b, R + r.g() * w(R) * 0.6); p[2] = 0.04 * r.g(); stars.put(lift(p), pink, 0.5, 0.075 + 0.04 * r.u()); });
    // polvere sul bordo interno dei bracci
    alongArm(a, r, N(4600 * a.weight), (b, R) => { const p = polar(b, R - 1.3 * w(R) + r.g() * w(R) * 0.7); p[2] = 0.045 * r.g(); dust.put(lift(p), [0, 0, 0], 0.11, 0.2 + 0.14 * r.u()); });
  }
  // strato sottile di polvere in tutto il disco: e' la fascia scura che si vede di taglio
  for (let i = 0; i < N(13500); i++) { const R = 2.5 + 10.5 * Math.sqrt(r.u()), p = polar(r.u() * 360, R); p[2] = 0.05 * r.g(); dust.put(lift(p), [0, 0, 0], 0.085, 0.3 + 0.2 * r.u()); }
  // barra e rigonfiamento centrale
  const ca = Math.cos(BAR.angle * RAD), sa = Math.sin(BAR.angle * RAD), turn = (u: number, v: number, z: number): Vec3 => [-(u * ca) + v * sa, u * sa + v * ca, z];
  for (let i = 0; i < N(30000); i++) { const u = r.g() * BAR.half * 0.46, v = r.g() * 0.62, z = r.g() * 0.42 * (1 + 0.5 * Math.min(1, Math.abs(u) / 2)); if (Math.abs(u) > BAR.half * 1.05) continue; stars.put(turn(u, v, z), gold, 0.05, 0.15 + 0.08 * r.u()); }
  for (let i = 0; i < N(17000); i++) { const s = 0.85 * Math.abs(r.g()) ** 1.25, d: Vec3 = [r.g(), r.g(), r.g() * 0.8], l = Math.hypot(...d) || 1; stars.put([(d[0] / l) * s, (d[1] / l) * s, (d[2] / l) * s], gold, 0.06, 0.12 + 0.07 * r.u()); }
  for (let i = 0; i < 40; i++) stars.put([r.g() * 0.05, r.g() * 0.05, r.g() * 0.04], [1, 0.9, 0.75], 0.5, 0.5);
  // ammassi globulari nell'alone
  for (let i = 0; i < 160; i++) { const s = 1.2 + 24 * r.u() ** 2.6, d: Vec3 = [r.g(), r.g(), r.g()], l = Math.hypot(...d) || 1; stars.put([(d[0] / l) * s, (d[1] / l) * s, (d[2] / l) * s], [1, 0.9, 0.72], 0.7, 0.06); }
  // Nubi di Magellano
  for (const c of CLOUDS) { const o = cloudAt(c); for (let i = 0; i < N(c.n); i++) { const bar = i % 3 === 0; stars.put([o[0] + r.g() * c.size * (bar ? 0.9 : 0.75), o[1] + r.g() * c.size * (bar ? 0.28 : 0.75), o[2] + r.g() * c.size * 0.42], bar ? warm : blue, 0.06, 0.16 + 0.1 * r.u()); } }
  return { stars: stars.done(), dust: dust.done() };
}
/** Nomi da mostrare: posizione in kpc, importanza (prima i piu' importanti), distanze di vista in anni luce entro cui compaiono. */
export interface Mark { id: string; name: string; at: Vec3; rank: number; from: number; to: number; /** dove porta un clic: una galassia, o 'via' */ go?: string; /** nome sotto il punto, non sopra */ below?: boolean }
export const MARKS: Mark[] = [
  { id: 'sole', name: 'Sole: sei qui', at: SUN, rank: 0, from: 0, to: 1e9 },
  { id: 'centro', name: 'Centro galattico, Sgr A*', at: [0, 0, 0], rank: 1, from: 0, to: 1e9 },
  ...ARMS.map((a, i): Mark => ({ id: a.id, name: a.id === 'norma' ? 'Braccio Esterno' : a.name, at: polar(a.label, armRadius(a, a.label)), rank: 2 + i, from: 2500, to: 260000 })),
  { id: 'norma2', name: 'Braccio della Norma', at: polar(385, armRadius(ARMS[0], 385)), rank: 8, from: 2500, to: 70000 },
  { id: 'barra', name: 'Barra', at: polar(BAR.angle + 180, 2.6), rank: 7, from: 2500, to: 120000 },
  ...CLOUDS.map((c, i): Mark => ({ id: c.id, name: c.name, at: cloudAt(c), rank: 9 + i, from: 30000, to: 1e9 }))
];
