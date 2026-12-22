/** Preferenze nel browser. Se la memoria non e' disponibile l'app funziona lo stesso. */
export interface Prefs { orbits: boolean; axes: boolean; names: boolean; minor: boolean; sats: boolean; comets: 'no' | 'giove' | 'tutte'; scale: number }
export const DEFAULTS: Prefs = { orbits: true, axes: true, names: true, minor: true, sats: true, comets: 'giove', scale: 1 };
export const SCALES = [1, 10, 50];
const KEY = 'sistema-solare-v1';
export function load(): Prefs {
  const d = { ...DEFAULTS };
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Prefs> | null; if (!v) return d;
    for (const k of ['orbits', 'axes', 'names', 'minor', 'sats'] as const) if (typeof v[k] === 'boolean') d[k] = v[k];
    if (v.comets === 'no' || v.comets === 'giove' || v.comets === 'tutte') d.comets = v.comets;
    if (SCALES.includes(v.scale as number)) d.scale = v.scale as number;
  } catch { /* memoria assente o illeggibile */ }
  return d;
}
export function save(p: Prefs): void { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* memoria non disponibile */ } }
