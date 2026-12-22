import { NextGlobalSolarEclipse, NextLunarEclipse, Observer, SearchGlobalSolarEclipse, SearchLocalSolarEclipse, SearchLunarEclipse, type EclipseKind } from 'astronomy-engine';
import { cross, dot, len, mul, sub, unit, type Vec3 } from './math';
import { MOONS, moonOffset } from './moons';
import { PLANETS, bodyAxes, planetPosition } from './planets';
import { tdb, toJd, toMs } from './time';

export const KIND: Record<string, string> = { partial: 'parziale', total: 'totale', annular: 'anulare', penumbral: 'penombrale' };
export interface Eclipse { type: 'sole' | 'luna'; kind: EclipseKind; jd: number; lat?: number; lon?: number; /** minuti di totalita' o di fase parziale */ minutes?: number }
export function eclipses(from: number, count = 5, lunar = count): { sun: Eclipse[]; moon: Eclipse[] } {
  const sun: Eclipse[] = [], moon: Eclipse[] = []; let s = SearchGlobalSolarEclipse(new Date(toMs(from))), l = SearchLunarEclipse(new Date(toMs(from)));
  while (sun.length < count) { sun.push({ type: 'sole', kind: s.kind, jd: toJd(s.peak.date.getTime()), lat: s.latitude, lon: s.longitude }); s = NextGlobalSolarEclipse(s.peak); }
  while (moon.length < lunar) { moon.push({ type: 'luna', kind: l.kind, jd: toJd(l.peak.date.getTime()), minutes: 2 * (l.sd_total || l.sd_partial || l.sd_penum) }); l = NextLunarEclipse(l.peak); }
  return { sun, moon };
}
/** Prossima eclissi di Sole visibile da un luogo: quota di disco coperta e altezza al massimo. */
export function localEclipse(from: number, lat: number, lon: number): { jd: number; covered: number; altitude: number; kind: EclipseKind } {
  const e = SearchLocalSolarEclipse(new Date(toMs(from)), new Observer(lat, lon, 0));
  return { jd: toJd(e.peak.time.date.getTime()), covered: e.obscuration, altitude: e.peak.altitude, kind: e.kind };
}

const JUP = PLANETS[4], G = [501, 502, 503, 504].map((id) => MOONS.find((m) => m.id === id)!);
/** Quanto il centro dell'ombra della luna passa vicino al centro del disco di Giove (1 = bordo), o null se e' dietro. */
function shadowMiss(k: number, jd: number): number | null {
  const t = tdb(jd), o = moonOffset(G[k], t), sun = unit(mul(planetPosition(JUP, t), -1)); if (dot(o, sun) < 0) return null;
  const z = bodyAxes(JUP.spin, t).z, e = unit(cross(z, sun)), n = cross(sun, e), p = sub(o, mul(sun, dot(o, sun)));
  return Math.hypot(dot(p, e) / JUP.radius, dot(p, n) / JUP.polar);
}
export interface Transit { moon: string; id: number; start: number; end: number }
/** Passaggi dell'ombra delle lune galileiane sul disco di Giove. */
export function shadowTransits(from: number, count = 6): Transit[] {
  const out: Transit[] = [], on = (k: number, j: number) => { const m = shadowMiss(k, j); return m !== null && m < 1; }, step = 0.02;
  const edge = (k: number, a: number, b: number) => { const v = on(k, a); for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (on(k, m) === v) a = m; else b = m; } return (a + b) / 2; };
  const open: (number | null)[] = G.map((_, k) => (on(k, from) ? from : null));
  for (let j = from; j < from + 40 && out.length < count + 3; j += step) for (let k = 0; k < 4; k++) {
    const v = on(k, j + step); if (v && open[k] === null) open[k] = edge(k, j, j + step); else if (!v && open[k] !== null) { out.push({ moon: G[k].name, id: G[k].id, start: open[k]!, end: edge(k, j, j + step) }); open[k] = null; }
  }
  return out.sort((a, b) => a.start - b.start).slice(0, count);
}
/** Frazione del disco solare visibile da un punto, dietro una sfera di raggio R in posizione c (dal punto); s e' il raggio angolare del Sole. */
export function sunVisible(c: Vec3, R: number, sun: Vec3, s: number): number {
  const along = dot(c, sun); if (along <= 0) return 1; const d = len(sub(c, mul(sun, along))) / along, r = R / along;
  if (d >= r + s) return 1; if (d <= r - s) return 0; if (d <= s - r) return 1 - (r / s) ** 2;
  const a = Math.acos((d * d + s * s - r * r) / (2 * d * s)), b = Math.acos((d * d + r * r - s * s) / (2 * d * r));
  return 1 - (s * s * (a - Math.sin(2 * a) / 2) + r * r * (b - Math.sin(2 * b) / 2)) / (Math.PI * s * s);
}
