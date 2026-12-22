import { AU, J2000, RAD, TAU, add, eccentric, eqToEcl, fromRaDec, mul, orbitAxes, cross, type Vec3 } from './math';

import { preciseEarth, preciseMoon } from './precise';

export type PlanetId = 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'pluto';
export interface Spin { /** polo: ascensione retta e declinazione (gradi), con variazione per secolo */ ra: number; dec: number; dra: number; ddec: number; /** meridiano zero e gradi al giorno */ w: number; dw: number }
export interface Planet { id: PlanetId; name: string; el: number[]; rate: number[]; radius: number; polar: number; spin: Spin; color: string; year: number }

const P = (id: PlanetId, name: string, el: number[], rate: number[], radius: number, polar: number, s: number[], color: string, year: number): Planet =>
  ({ id, name, el, rate, radius, polar, spin: { ra: s[0], dec: s[1], dra: s[2], ddec: s[3], w: s[4], dw: s[5] }, color, year });

/** Elementi JPL (Standish, tabella 1, 1800-2050): a, e, i, L, longitudine del perielio, nodo. Raggi e rotazioni: IAU, kernel NAIF pck00011 (per Marte sono gia' sommati i termini periodici lunghi). */
export const PLANETS: Planet[] = [
  P('mercury', 'Mercurio', [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081], 2440.53, 2438.26, [281.0103, 61.4155, -0.0328, -0.0049, 329.5988, 6.1385108], '#b9aea3', 87.969),
  P('venus', 'Venere', [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418], 6051.8, 6051.8, [272.76, 67.16, 0, 0, 160.2, -1.4813688], '#e8c98a', 224.701),
  P('earth', 'Terra', [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0], 6378.1366, 6356.7519, [0, 90, -0.641, -0.557, 190.147, 360.9856235], '#6fa8ff', 365.256),
  P('mars', 'Marte', [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343], 3396.19, 3376.2, [317.68104, 52.88632, -0.1061, -0.0609, 176.63182, 350.891982443297], '#ef7a50', 686.98),
  P('jupiter', 'Giove', [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106], 71492, 66854, [268.056595, 64.495303, -0.006499, 0.002413, 284.95, 870.536], '#dcae84', 4332.59),
  P('saturn', 'Saturno', [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794], 60268, 54364, [40.589, 83.537, -0.036, -0.004, 38.9, 810.7939024], '#ead6a4', 10759.22),
  P('uranus', 'Urano', [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589], 25559, 24973, [257.311, -15.175, 0, 0, 203.81, -501.1600928], '#9fe3e6', 30688.5),
  P('neptune', 'Nettuno', [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664], 24764, 24341, [299.36, 43.46, 0, 0, 249.978, 541.1397757], '#6c8cff', 60182),
  P('pluto', 'Plutone', [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684], [-0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482], 1188.3, 1188.3, [132.993, -6.163, 0, 0, 302.695, 56.3625225], '#d8bfa4', 90560)
];
export const SUN = { radius: 695700, spin: { ra: 286.13, dec: 63.87, dra: 0, ddec: 0, w: 84.176, dw: 14.1844 } as Spin };
const byId = new Map(PLANETS.map((p) => [p.id, p]));
export const planet = (id: PlanetId): Planet => byId.get(id)!;

export interface Conic { a: number; e: number; P: Vec3; Q: Vec3; M: number }
/** Ellisse istantanea del pianeta (per la Terra: baricentro Terra-Luna). a in km, M in radianti. */
export function planetConic(p: Planet, t: number): Conic {
  const T = (t - J2000) / 36525, v = p.el.map((x, k) => x + p.rate[k] * T);
  return { a: v[0] * AU, e: v[1], ...orbitAxes(v[2], v[5], v[4] - v[5]), M: (v[3] - v[4]) * RAD };
}
export function conicPoint(c: Conic, E: number): Vec3 {
  const x = c.a * (Math.cos(E) - c.e), y = c.a * Math.sqrt(1 - c.e * c.e) * Math.sin(E);
  return [c.P[0] * x + c.Q[0] * y, c.P[1] * x + c.Q[1] * y, c.P[2] * x + c.Q[2] * y];
}
export function planetPosition(p: Planet, t: number): Vec3 {
  if (p.id === 'earth') return preciseEarth(t);
  const c = planetConic(p, t); return conicPoint(c, eccentric(c.M, c.e));
}

/** Posizione della Luna rispetto alla Terra. */
export const moonPosition = preciseMoon;
/** Luna con la serie abbreviata dell'Astronomical Almanac (circa 0,3 gradi): veloce, serve solo a disegnare il percorso. */
export function roughMoon(t: number): Vec3 {
  const T = (t - J2000) / 36525, s = (a: number, b: number) => Math.sin((a + b * T) * RAD), c = (a: number, b: number) => Math.cos((a + b * T) * RAD);
  const lon = 218.32 + 481267.881 * T + 6.29 * s(135, 477198.87) - 1.27 * s(259.3, -413335.36) + 0.66 * s(235.7, 890534.22) + 0.21 * s(269.9, 954397.74) - 0.19 * s(357.5, 35999.05) - 0.11 * s(186.5, 966404.03) - 1.397 * T;
  const lat = 5.13 * s(93.3, 483202.02) + 0.28 * s(228.2, 960400.89) - 0.28 * s(318.3, 6003.15) - 0.17 * s(217.6, -407332.21);
  const par = 0.9508 + 0.0518 * c(135, 477198.87) + 0.0095 * c(259.3, -413335.36) + 0.0078 * c(235.7, 890534.22) + 0.0028 * c(269.9, 954397.74);
  return mul(fromRaDec(lon, lat), 6378.14 / Math.sin(par * RAD));
}

/** Assi del corpo nel sistema eclittico: x meridiano zero, z polo nord IAU, y = z × x. */
export function bodyAxes(s: Spin, t: number, freezeAt?: number): { x: Vec3; y: Vec3; z: Vec3 } {
  const T = (t - J2000) / 36525, ra = s.ra + s.dra * T, dec = s.dec + s.ddec * T;
  const z = eqToEcl(fromRaDec(ra, dec)), n = eqToEcl(fromRaDec(ra + 90, 0)), m = cross(z, n);
  const W = ((s.w + s.dw * ((freezeAt ?? t) - J2000)) % 360) * RAD, cw = Math.cos(W), sw = Math.sin(W);
  const x = add(mul(n, cw), mul(m, sw));
  return { x, y: cross(z, x), z };
}
/** Inclinazione dell'asse sull'orbita, in gradi: oltre 90 la rotazione e' retrograda. */
export function obliquity(p: Planet, t: number): number {
  const c = planetConic(p, t), n = cross(c.P, c.Q), z = bodyAxes(p.spin, t).z, north = Math.sign(p.spin.dw);
  return Math.acos(Math.max(-1, Math.min(1, (n[0] * z[0] + n[1] * z[1] + n[2] * z[2]) * north))) / RAD;
}
export const turn = (rad: number): number => ((rad % TAU) + TAU) % TAU;
