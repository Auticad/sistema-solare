/** Preferenze nel browser. Se la memoria non e' disponibile l'app funziona lo stesso. */
export interface Prefs { orbits: boolean; axes: boolean; names: boolean; minor: boolean; sats: boolean; asteroids: boolean; probes: boolean; /** dati al passaggio del mouse */ hover: boolean; /** sciame mostrato, o nessuno: non si salva */ shower: string | null; comets: 'no' | 'giove' | 'tutte'; scale: number }
export const DEFAULTS: Prefs = { orbits: true, axes: true, names: true, minor: true, sats: true, asteroids: true, probes: true, hover: true, shower: null, comets: 'giove', scale: 1 };
export const SCALES = [1, 10, 50];
const KEY = 'sistema-solare-v1';
export function load(): Prefs {
  const d = { ...DEFAULTS };
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Prefs> | null; if (!v) return d;
    for (const k of ['orbits', 'axes', 'names', 'minor', 'sats', 'asteroids', 'probes', 'hover'] as const) if (typeof v[k] === 'boolean') d[k] = v[k];
    if (v.comets === 'no' || v.comets === 'giove' || v.comets === 'tutte') d.comets = v.comets;
    if (SCALES.includes(v.scale as number)) d.scale = v.scale as number;
  } catch { /* memoria assente o illeggibile */ }
  return d;
}
export function save(p: Prefs): void { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* memoria non disponibile */ } }

const PLACE = 'sistema-solare-luogo';
export function loadPlace<T extends { name: string; lat: number; lon: number }>(fallback: T): { name: string; lat: number; lon: number } {
  try { const v = JSON.parse(localStorage.getItem(PLACE) ?? 'null'); if (v && typeof v.name === 'string' && Math.abs(v.lat) <= 90 && Math.abs(v.lon) <= 180) return v; } catch { /* resta il luogo predefinito */ } return fallback;
}
export function savePlace(p: { name: string; lat: number; lon: number }): void { try { localStorage.setItem(PLACE, JSON.stringify(p)); } catch { /* memoria non disponibile */ } }
