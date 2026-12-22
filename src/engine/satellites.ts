import { gstime, propagate, twoline2satrec, type SatRec } from 'satellite.js';
import raw from '../data/satelliti.json';
import { J2000, RAD, eqToEcl, type Vec3 } from './math';
import { toMs } from './time';

export type Group = 'stations' | 'visual' | 'weather' | 'gps' | 'galileo';
export interface Sat { id: string; name: string; group: Group; rec: SatRec; /** giorno giuliano dei dati orbitali */ epoch: number; period: number; star: boolean }
type Row = [string, string, string, string];
export const GROUPS: Record<Group, string> = { stations: 'Stazioni e veicoli', visual: 'I più luminosi', weather: 'Meteorologici', gps: 'GPS', galileo: 'Galileo' };
/** Oltre questo intervallo dai dati la posizione calcolata non e' piu' attendibile. */
export const VALID_DAYS = 30;
const NICE: Record<string, string> = { 25544: 'ISS', 48274: 'Tiangong', 20580: 'Hubble' };
const SKIP = /R\/B| DEB\b|OBJECT|POISK|NAUKA|WENTIAN|MENGTIAN|MODULE/;

function make([group, name, a, b]: Row): Sat | null {
  const rec = twoline2satrec(a, b); if (rec.error) return null;
  const id = a.slice(2, 7).trim();
  return { id: `s:${id}`, name: NICE[id] ?? name, group: (id === '20580' ? 'visual' : group) as Group, rec, epoch: rec.jdsatepoch, period: (2 * Math.PI) / rec.no / 1440, star: id in NICE };
}
const build = (rows: Row[]): Sat[] => rows.map(make).filter((s): s is Sat => !!s).sort((x, y) => +y.star - +x.star);

const KEY = 'sistema-solare-tle', URLS: [Group, string][] = [['stations', 'stations'], ['visual', 'visual'], ['weather', 'weather'], ['gps', 'gps-ops'], ['galileo', 'galileo']];
interface Stored { at: number; rows: Row[] }
const readStored = (): Stored | null => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored | null; return v && Array.isArray(v.rows) && v.rows.length > 50 && typeof v.at === 'number' ? v : null; } catch { return null; } };

export class Satellites {
  list: Sat[]; date: number;
  constructor() {
    const s = readStored(), shipped = Date.parse(raw.aggiornati);
    if (s && s.at > shipped) { this.list = build(s.rows); this.date = s.at; if (this.list.some((x) => x.id === 's:25544')) return; }
    this.list = build(raw.dati as Row[]); this.date = shipped;
  }
  /** Riscarica le orbite da CelesTrak, al massimo ogni 12 ore. Restituisce true se i dati sono cambiati. */
  async refresh(now = Date.now()): Promise<boolean> {
    if (now - this.date < 12 * 3600e3) return false;
    const rows = new Map<string, Row>();
    for (const [g, q] of URLS) {
      const r = await fetch(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${q}&FORMAT=tle`); if (!r.ok) return false;
      parseTle(g, await r.text(), rows);
    }
    const list = build([...rows.values()]); if (list.length < 50 || !rows.has('25544')) return false;
    this.list = list; this.date = now;
    try { localStorage.setItem(KEY, JSON.stringify({ at: now, rows: [...rows.values()] } satisfies Stored)); } catch { /* memoria non disponibile */ }
    return true;
  }
}
export function parseTle(g: Group, text: string, into: Map<string, Row>): void {
  const l = text.split(/\r?\n/);
  for (let k = 0; k + 2 < l.length; k += 3) {
    const name = l[k].trim(), a = l[k + 1].trimEnd(), b = l[k + 2].trimEnd(); if (!a.startsWith('1 ') || !b.startsWith('2 ')) continue;
    const id = a.slice(2, 7).trim(); if (!into.has(id) && !SKIP.test(name)) into.set(id, [g, name, a, b]);
  }
}

/** Dall'equatore della data all'eclittica J2000: si toglie la precessione accumulata dal 2000. */
function toEcl(p: { x: number; y: number; z: number }, jd: number): Vec3 {
  const v = eqToEcl([p.x, p.y, p.z]), a = -1.397 * ((jd - J2000) / 36525) * RAD, c = Math.cos(a), s = Math.sin(a);
  return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
}
/** Posizione rispetto alla Terra (SGP4), null se il calcolo non e' valido. */
export function satOffset(s: Sat, jd: number): Vec3 | null {
  if (Math.abs(jd - s.epoch) > VALID_DAYS) return null;
  const r = propagate(s.rec, new Date(toMs(jd))), p = r && r.position;
  return p && typeof p === 'object' && Number.isFinite(p.x) ? toEcl(p, jd) : null;
}
export { gstime };
