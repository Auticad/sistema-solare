/** Puntamento del cielo: dall'orientamento del telefono alla direzione in cui guarda, e da li' allo schermo. Nessuna dipendenza dalla grafica.
 *  Riferimento locale: x = est, y = nord, z = alto. Angoli in gradi; azimut da nord verso est. */
import { RAD, cross, dot, unit, type Vec3 } from './math';

/** Dove guarda lo schermo: f = avanti (fuori dal retro del telefono), r = destra dello schermo, u = alto dello schermo. */
export interface Basis { f: Vec3; r: Vec3; u: Vec3 }
export const dirOf = (alt: number, az: number): Vec3 => [Math.cos(alt * RAD) * Math.sin(az * RAD), Math.cos(alt * RAD) * Math.cos(az * RAD), Math.sin(alt * RAD)];

/** Dagli angoli del sensore (specifica W3C DeviceOrientation: rotazioni Z, X', Y'' con alpha assoluto, zero a nord) alla base dello schermo.
 *  `screen` e' l'angolo di rotazione dello schermo (0 verticale, 90 o 270 orizzontale). */
export function fromDevice(alpha: number, beta: number, gamma: number, screen = 0): Basis {
  const a = alpha * RAD, b = beta * RAD, g = gamma * RAD, cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
  const x: Vec3 = [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG], y: Vec3 = [-cB * sA, cA * cB, sB], z: Vec3 = [cG * sA * sB + cA * sG, sA * sG - cA * cG * sB, cB * cG];
  const s = screen * RAD, c = Math.cos(s), n = Math.sin(s);
  return { f: [-z[0], -z[1], -z[2]], r: [x[0] * c - y[0] * n, x[1] * c - y[1] * n, x[2] * c - y[2] * n], u: [x[0] * n + y[0] * c, x[1] * n + y[1] * c, x[2] * n + y[2] * c] };
}
/** Senza sensori: si guarda verso un azimut e un'altezza, con l'orizzonte in piano. */
export function fromLook(az: number, alt: number): Basis { const f = dirOf(alt, az), r: Vec3 = [Math.cos(az * RAD), -Math.sin(az * RAD), 0]; return { f, r, u: cross(r, f) }; }
/** Ruota la base attorno alla verticale: serve a correggere la bussola. Gradi, positivi verso est. */
export function turn(b: Basis, deg: number): Basis { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), t = (v: Vec3): Vec3 => [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]]; return { f: t(b.f), r: t(b.r), u: t(b.u) }; }
/** Passaggio morbido da una base all'altra (k fra 0 e 1), per togliere il tremolio del sensore. */
export function blend(a: Basis, b: Basis, k: number): Basis {
  const mix = (p: Vec3, q: Vec3): Vec3 => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k], f = unit(mix(a.f, b.f)), u0 = mix(a.u, b.u), r = unit(cross(f, u0));
  return { f, r, u: cross(r, f) };
}
/** Altezza e azimut del centro dello schermo. */
export const pointing = (b: Basis): { alt: number; az: number } => ({ alt: Math.asin(Math.max(-1, Math.min(1, b.f[2]))) / RAD, az: (Math.atan2(b.f[0], b.f[1]) / RAD + 360) % 360 });
/** Proiezione gnomonica (come un obiettivo senza distorsione): pixel rispetto al centro, y verso il basso. Null se il punto e' dietro. F = distanza focale in pixel. */
export function project(b: Basis, v: Vec3, F: number): [number, number] | null { const z = dot(v, b.f); if (z < 0.08) return null; return [(dot(v, b.r) / z) * F, (-dot(v, b.u) / z) * F]; }
/** Verso dove girare il telefono per trovare un punto: versore sullo schermo (y in basso) e angolo che manca, in gradi. */
export function toward(b: Basis, v: Vec3): { x: number; y: number; off: number } { const x = dot(v, b.r), y = -dot(v, b.u), l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l, off: Math.acos(Math.max(-1, Math.min(1, dot(v, b.f)))) / RAD }; }
/** Linea dell'orizzonte sullo schermo: e' una retta. Restituisce y (dal centro, in basso) in funzione di x, e da che parte sta il terreno; null se l'orizzonte non attraversa lo schermo in modo utile. */
export function horizon(b: Basis, F: number): { at: (x: number) => number; below: 1 | -1 } | { all: 'cielo' | 'terra' } {
  if (Math.abs(b.u[2]) < 1e-3) return { all: b.f[2] > 0 ? 'cielo' : 'terra' };
  return { at: (x: number) => (b.f[2] * F + b.r[2] * x) / b.u[2], below: b.u[2] > 0 ? 1 : -1 };
}
/** Angolo alpha assoluto da un evento del sensore. iOS non lo da': usa la bussola (webkitCompassHeading, in senso orario). Null se la direzione nord non e' nota. */
export function absoluteAlpha(e: { alpha: number | null; absolute?: boolean; webkitCompassHeading?: number | null }): number | null {
  if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) return (360 - e.webkitCompassHeading) % 360;
  return e.absolute && e.alpha !== null ? e.alpha : null;
}
