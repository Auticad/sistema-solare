/** Posizioni ad alta precisione con la libreria astronomy-engine: servono a eclissi, ombre e cielo locale. */
import { AstroTime, Body, GeoMoon, HelioVector, JupiterMoons } from 'astronomy-engine';
import { AU, J2000, eqToEcl, type Vec3 } from './math';
/** Istante della libreria dal tempo dinamico t (giorno giuliano). */
export const astro = (t: number): AstroTime => AstroTime.FromTerrestrialTime(t - J2000);
const km = (v: { x: number; y: number; z: number }): Vec3 => eqToEcl([v.x * AU, v.y * AU, v.z * AU]);
export const preciseMoon = (t: number): Vec3 => km(GeoMoon(astro(t)));
export const preciseEarth = (t: number): Vec3 => km(HelioVector(Body.Earth, astro(t)));
let last = NaN, held: Record<number, Vec3> = {};
/** Io, Europa, Ganimede e Callisto rispetto a Giove. */
export function galilean(id: number, t: number): Vec3 {
  if (t !== last) { const j = JupiterMoons(astro(t)); held = { 501: km(j.io), 502: km(j.europa), 503: km(j.ganymede), 504: km(j.callisto) }; last = t; }
  return held[id];
}
