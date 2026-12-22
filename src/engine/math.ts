/** Vettori in km, sistema eclittico J2000 (x verso l'equinozio, z verso il polo nord dell'eclittica). */
export type Vec3 = [number, number, number];
export const RAD = Math.PI / 180, TAU = Math.PI * 2, AU = 149597870.7, J2000 = 2451545;
/** Gauss: radice di GM del Sole in au^1,5 al giorno. */
export const GAUSS = 0.01720209895;
export const EPS = 23.43928 * RAD, CE = Math.cos(EPS), SE = Math.sin(EPS);

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec3): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Da equatoriale (ICRF) a eclittico J2000. */
export const eqToEcl = (v: Vec3): Vec3 => [v[0], CE * v[1] + SE * v[2], -SE * v[1] + CE * v[2]];
export const fromRaDec = (ra: number, dec: number): Vec3 => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];

/** Anomalia eccentrica dall'anomalia media (radianti), orbite ellittiche. */
export function eccentric(M: number, e: number): number {
  M = M - TAU * Math.floor(M / TAU + 0.5);
  let E = e > 0.8 ? Math.PI * Math.sign(M || 1) : M + e * Math.sin(M);
  for (let k = 0; k < 30; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-12) break; }
  return E;
}
/** Assi dell'orbita: P verso il pericentro, Q a 90 gradi nel verso del moto. Angoli in gradi. */
export function orbitAxes(i: number, node: number, peri: number): { P: Vec3; Q: Vec3 } {
  const ci = Math.cos(i * RAD), si = Math.sin(i * RAD), cO = Math.cos(node * RAD), sO = Math.sin(node * RAD), cw = Math.cos(peri * RAD), sw = Math.sin(peri * RAD);
  return { P: [cw * cO - sw * sO * ci, cw * sO + sw * cO * ci, sw * si], Q: [-sw * cO - cw * sO * ci, -sw * sO + cw * cO * ci, cw * si] };
}
