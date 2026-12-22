import raw from '../data/asteroidi.json';
import { AU, GAUSS, RAD, TAU, eccentric, orbitAxes, type Vec3 } from './math';

export interface Asteroid { id: string; des: string; name: string; cls: string; H: number; diameter: number | null; rotation: number | null; epoch: number; a: number; e: number; i: number; M: number; /** gradi al giorno */ n: number; P: Vec3; Q: Vec3; period: number }
type Row = [string, string, string, number, number | null, number | null, number, number, number, number, number, number, number];
const motion = (a: number) => GAUSS / RAD / a ** 1.5;
export const ASTEROIDS: Asteroid[] = (raw.nominati as Row[]).map(([des, name, cls, H, diameter, rotation, epoch, a, e, i, om, w, M]) => ({ id: `a:${des}`, des, name, cls, H, diameter, rotation, epoch, a, e, i, M, n: motion(a), ...orbitAxes(i, om, w), period: 360 / motion(a) }));
export const DWARFS = new Set(['1', '136199', '136108', '136472', '225088', '50000', '90377', '90482']);
/** I cinque riconosciuti dall'Unione astronomica internazionale (Plutone e' fra i pianeti dell'app). */
export const OFFICIAL_DWARFS = new Set(['1', '136199', '136108', '136472']);
export const classOf = (a: Asteroid): string => (OFFICIAL_DWARFS.has(a.des) ? 'Pianeta nano' : DWARFS.has(a.des) ? 'Candidato pianeta nano' : a.cls === 'TNO' ? 'Oggetto transnettuniano' : a.cls === 'TJN' ? 'Troiano di Giove' : a.cls === 'CEN' ? 'Centauro' : ['AMO', 'APO', 'ATE', 'IEO'].includes(a.cls) ? 'Asteroide vicino alla Terra' : 'Asteroide della fascia principale');

interface Track { des: string; inizio: number; passo: number; km: number[] }
const TRACKS = raw.traiettorie as Track[];
const hasTrack = (des: string): boolean => TRACKS.some((x) => x.des === des);
export interface Approach { des: string; name: string; jd: number; km: number; v: number; H: number; diameter: number | null; body: Asteroid | null; /** traiettoria Horizons disponibile */ exact: boolean }
export const APPROACHES: Approach[] = (raw.passaggi as [string, string, number, number, number, number, number | null][]).map(([des, name, jd, km, v, H, diameter]) => { const body = ASTEROIDS.find((a) => a.des === des) ?? null; return { des, name: body && !/^\d/.test(body.name) ? body.name : name.replace(/^\((.*)\)$/, '$1'), jd, km, v, H, diameter, body, exact: hasTrack(des) }; });
export const ASTEROIDS_DATE: string = raw.aggiornati;
/** Diametro stimato dalla magnitudine assoluta: da scuro (riflette il 25%) a chiaro (5%). */
export const guessDiameter = (H: number): [number, number] => [1329 / Math.sqrt(0.25) * 10 ** (-H / 5), 1329 / Math.sqrt(0.05) * 10 ** (-H / 5)];

export interface Ellipse { a: number; e: number; P: Vec3; Q: Vec3; M: number }
export const asteroidConic = (a: Asteroid, t: number): Ellipse => ({ a: a.a * AU, e: a.e, P: a.P, Q: a.Q, M: (((a.M + a.n * (t - a.epoch)) % 360) * RAD) });
export function asteroidPosition(a: Asteroid, t: number): Vec3 {
  const c = asteroidConic(a, t), E = eccentric(c.M, c.e), x = c.a * (Math.cos(E) - c.e), y = c.a * Math.sqrt(1 - c.e * c.e) * Math.sin(E);
  return [a.P[0] * x + a.Q[0] * y, a.P[1] * x + a.Q[1] * y, a.P[2] * x + a.Q[2] * y];
}
/** Passaggi piu' stretti: posizione geocentrica Horizons, a intervalli di 30 o 60 minuti. L'ellisse attorno al Sole non basta,
 *  perche' in pochi anni sbaglia di alcune distanze lunari. Restituisce anche il peso, che sfuma alle estremita'. */
export function flyby(des: string, t: number): { at: Vec3; weight: number } | null {
  const q = TRACKS.find((x) => x.des === des && t >= x.inizio && t < x.inizio + (x.km.length / 3 - 1) * x.passo); if (!q) return null;
  const { inizio, passo, km } = q, n = km.length / 3, x = (t - inizio) / passo;
  const k = Math.min(n - 3, Math.max(1, Math.floor(x))), f = x - k, p = (j: number, c: number) => km[(k + j) * 3 + c];
  const at = [0, 1, 2].map((c) => { const a = p(-1, c), b = p(0, c), d = p(1, c), e = p(2, c); return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))); }) as Vec3;
  return { at, weight: Math.min(1, x * passo, (n - 1 - x) * passo) };
}

/** Nube: asteroidi veri senza nome nell'app. Gruppo 0 fascia, 1 troiani, 2 vicini alla Terra, 3 transnettuniani. */
export class Cloud {
  readonly n = raw.nube.length / 7; readonly group = new Uint8Array(this.n); readonly pos = new Float64Array(this.n * 3);
  private readonly k = new Float64Array(this.n * 9); private at = NaN;
  constructor() {
    for (let j = 0; j < this.n; j++) {
      const [g, a, e, i, om, w, M] = raw.nube.slice(j * 7, j * 7 + 7), { P, Q } = orbitAxes(i, om, w), b = a * AU * Math.sqrt(1 - e * e); this.group[j] = g;
      this.k.set([e, M * RAD, motion(a) * RAD, P[0] * a * AU, P[1] * a * AU, P[2] * a * AU, Q[0] * b, Q[1] * b, Q[2] * b], j * 9);
    }
  }
  update(t: number) {
    if (Math.abs(t - this.at) < 0.05) return; this.at = t; const k = this.k, p = this.pos, d = t - raw.epoca;
    for (let j = 0, o = 0, q = 0; j < this.n; j++, o += 9, q += 3) {
      const e = k[o]; let M = k[o + 1] + k[o + 2] * d; M -= TAU * Math.floor(M / TAU + 0.5);
      let E = M + e * Math.sin(M) * (1 + e * Math.cos(M)); for (let i = 0; i < (e > 0.4 ? 6 : 2); i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      const c = Math.cos(E) - e, s = Math.sin(E); p[q] = k[o + 3] * c + k[o + 6] * s; p[q + 1] = k[o + 4] * c + k[o + 7] * s; p[q + 2] = k[o + 5] * c + k[o + 8] * s;
    }
  }
}
