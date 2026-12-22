import raw from '../data/lune.json';
import { RAD, cross, eccentric, eqToEcl, fromRaDec, orbitAxes, type Vec3 } from './math';
import { moonPosition, type PlanetId } from './planets';
import { galilean } from './precise';

interface Raw { id: number; n: string; p: string; el: number[]; pole: number[] | null; r: number | null; q: number }
export interface Moon {
  id: number; name: string; planet: PlanetId; a: number; e: number; period: number; i: number;
  /** raggio medio in km; null se JPL non lo riporta */ radius: number | null;
  /** 2: agganciata a Horizons 2024-2030, 1: verificata, 0: fase indicativa */ quality: number;
  /** lune interne in rotazione sincrona; le irregolari sono oggetti catturati, lontani */ regular: boolean;
  el: number[]; frame: [Vec3, Vec3, Vec3] | null;
}
const IT: Record<string, string> = { Moon: 'Luna', Europa: 'Europa', Ganymede: 'Ganimede', Callisto: 'Callisto', Amalthea: 'Amaltea', Thebe: 'Tebe', Metis: 'Metis', Enceladus: 'Encelado', Tethys: 'Teti', Titan: 'Titano', Hyperion: 'Iperione', Iapetus: 'Giapeto', Phoebe: 'Febe', Janus: 'Giano', Epimetheus: 'Epimeteo', Atlas: 'Atlante', Prometheus: 'Prometeo', Triton: 'Tritone', Nereid: 'Nereide', Proteus: 'Proteo', Charon: 'Caronte', Nix: 'Notte', Hydra: 'Idra', Kerberos: 'Cerbero', Styx: 'Stige', Himalia: 'Imalia', Rhea: 'Rea', Helene: 'Elena', Dione: 'Dione', Pandora: 'Pandora' };

function frameOf(pole: number[] | null): Moon['frame'] {
  if (!pole) return null;
  const z = eqToEcl(fromRaDec(pole[0], pole[1])), x = eqToEcl(fromRaDec(pole[0] + 90, 0));
  return [x, cross(z, x), z];
}
/** Lune interne o grandi: orbita quasi equatoriale. Le altre sono «irregolari». */
const LIMIT: Partial<Record<PlanetId, number>> = { earth: 1e6, mars: 1e6, jupiter: 3e6, saturn: 4e6, uranus: 1e6, neptune: 1e6, pluto: 1e6 };

export const MOONS: Moon[] = (raw as Raw[]).map((m) => ({
  id: m.id, name: IT[m.n] ?? m.n, planet: m.p as PlanetId, a: m.el[1], e: m.el[2], i: m.el[3], period: m.id === 301 ? 27.3217 : 360 / (m.el[7] + m.el[8] + (Math.cos(m.el[3] * RAD) < 0 ? -1 : 1) * m.el[9]),
  radius: m.r, quality: m.id === 301 || (m.id > 500 && m.id < 505) ? 2 : m.q, regular: m.el[1] < (LIMIT[m.p as PlanetId] ?? 1e6), el: m.el, frame: frameOf(m.pole)
}));
const byPlanet = new Map<PlanetId, Moon[]>();
for (const m of MOONS) { const l = byPlanet.get(m.planet); if (l) l.push(m); else byPlanet.set(m.planet, [m]); }
export const moonsOf = (p: PlanetId): Moon[] => byPlanet.get(p) ?? [];

const toEcl = (m: Moon, v: Vec3): Vec3 => {
  const f = m.frame; if (!f) return v;
  return [f[0][0] * v[0] + f[1][0] * v[1] + f[2][0] * v[2], f[0][1] * v[0] + f[1][1] * v[1] + f[2][1] * v[2], f[0][2] * v[0] + f[1][2] * v[1] + f[2][2] * v[2]];
};
/** Assi dell'orbita all'istante t: pericentro e nodo si spostano lentamente. */
export function moonAxes(m: Moon, t: number): { P: Vec3; Q: Vec3 } {
  const d = t - m.el[0], o = orbitAxes(m.el[3], m.el[5] + m.el[9] * d, m.el[4] + m.el[8] * d);
  return { P: toEcl(m, o.P), Q: toEcl(m, o.Q) };
}
/** Posizione rispetto al pianeta. */
export function moonOffset(m: Moon, t: number): Vec3 {
  if (m.id === 301) return moonPosition(t);
  if (m.id > 500 && m.id < 505) return galilean(m.id, t);
  return meanOffset(m, t);
}
/** Posizione sull'ellisse media. */
export function meanOffset(m: Moon, t: number): Vec3 {
  const { P, Q } = moonAxes(m, t), M = ((m.el[6] + m.el[7] * (t - m.el[0])) % 360) * RAD, E = eccentric(M, m.e);
  const x = m.a * (Math.cos(E) - m.e), y = m.a * Math.sqrt(1 - m.e * m.e) * Math.sin(E);
  return [P[0] * x + Q[0] * y, P[1] * x + Q[1] * y, P[2] * x + Q[2] * y];
}
