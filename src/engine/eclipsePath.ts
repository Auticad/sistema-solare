/** Eclissi di Sole sulla Terra: dove cade l'asse dell'ombra della Luna, quanto e' larga la fascia, che cosa si vede da un luogo.
 *  Nessuna dipendenza dalla grafica. Posizioni di Sole e Luna dalla libreria astronomy-engine; geometria dell'ombra calcolata qui. */
import { Body, GeoMoon, GeoVector, KM_PER_AU, MakeTime, NextGlobalSolarEclipse, Observer, RotateVector, Rotation_EQJ_EQD, SearchGlobalSolarEclipse, SearchLocalSolarEclipse, SiderealTime, type EclipseKind } from 'astronomy-engine';
import { RAD, cross, dot, len, sub, unit, type Vec3 } from './math';
import { toJd, toMs } from './time';

const RE = 6378.137, FLAT = 1 / 298.257223563, K = 1 / (1 - FLAT), R_SUN = 695700, R_MOON = 1737.4;
export interface ShadowPoint { jd: number; lat: number; lon: number; /** raggio dell'ombra sul piano perpendicolare all'asse, km: positivo totale, negativo anulare */ rho: number; /** altezza del Sole, gradi */ alt: number; /** larghezza della fascia, km */ width: number; /** durata della fase centrale sulla linea di mezzo, secondi */ seconds: number; north: [number, number]; south: [number, number] }
const geo = (p: Vec3): [number, number] => [Math.atan2(p[2] * K * K, Math.hypot(p[0], p[1])) / RAD, Math.atan2(p[1], p[0]) / RAD];
/** Sole e Luna in un riferimento solidale con la Terra (x verso Greenwich, z verso il polo nord), in km. */
function bodies(jd: number): { sun: Vec3; moon: Vec3 } {
  const t = MakeTime(new Date(toMs(jd))), rot = Rotation_EQJ_EQD(t), g = SiderealTime(t) * 15 * RAD, c = Math.cos(g), s = Math.sin(g);
  const fix = (v: { x: number; y: number; z: number }): Vec3 => { const q = RotateVector(rot, v as never); return [(q.x * c + q.y * s) * KM_PER_AU, (-q.x * s + q.y * c) * KM_PER_AU, q.z * KM_PER_AU]; };
  return { sun: fix(GeoVector(Body.Sun, t, true)), moon: fix(GeoMoon(t)) };
}
/** Il punto della Terra colpito dall'asse dell'ombra in un istante, con il raggio dell'ombra li'. Null se l'asse manca la Terra. */
export function axisPoint(jd: number): { p: Vec3; rho: number; alt: number; sunDir: Vec3; normal: Vec3 } | null {
  const { sun, moon } = bodies(jd), d = unit(sub(moon, sun)), m: Vec3 = [moon[0], moon[1], moon[2] * K], e: Vec3 = [d[0], d[1], d[2] * K];
  const a = dot(e, e), b = 2 * dot(m, e), c = dot(m, m) - RE * RE, disc = b * b - 4 * a * c; if (disc < 0) return null;
  const s = (-b - Math.sqrt(disc)) / (2 * a), p: Vec3 = [moon[0] + d[0] * s, moon[1] + d[1] * s, moon[2] + d[2] * s], normal = unit([p[0], p[1], p[2] * K * K]), sunDir: Vec3 = [-d[0], -d[1], -d[2]];
  return { p, rho: R_MOON - (s * (R_SUN - R_MOON)) / len(sub(moon, sun)), alt: Math.asin(Math.max(-1, Math.min(1, dot(sunDir, normal)))) / RAD, sunDir, normal };
}
/** La linea centrale dell'eclisse, minuto per minuto, con i bordi nord e sud della fascia. Vuota se l'eclisse e' solo parziale. */
export function centralPath(peak: number, stepMin = 1): ShadowPoint[] {
  const dt = stepMin / 1440, out: ShadowPoint[] = [], raw: { jd: number; q: NonNullable<ReturnType<typeof axisPoint>> }[] = [];
  for (let jd = peak - 0.16; jd <= peak + 0.16; jd += dt) { const q = axisPoint(jd); if (q) raw.push({ jd, q }); }
  for (let i = 0; i < raw.length; i++) {
    const { jd, q } = raw[i], a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)]; if (a === b) continue;
    const move = sub(b.q.p, a.q.p), speed = len(move) / ((b.jd - a.jd) * 86400), T = unit(sub(move, [q.normal[0] * dot(move, q.normal), q.normal[1] * dot(move, q.normal), q.normal[2] * dot(move, q.normal)])), n = cross(q.normal, T);
    // l'ombra a terra e' un'ellisse allungata verso il Sole di 1/sin(altezza): quanto si estende lungo una direzione v
    const k = dot(q.sunDir, q.normal), u = unit([q.sunDir[0] - q.normal[0] * k, q.sunDir[1] - q.normal[1] * k, q.sunDir[2] - q.normal[2] * k]), w = cross(q.normal, u), sinh = Math.max(0.03, k), r = Math.abs(q.rho);
    const ext = (v: Vec3) => r / Math.sqrt((dot(v, u) * sinh) ** 2 + dot(v, w) ** 2), half = ext(n), edge = (s: number) => geo([q.p[0] + n[0] * half * s, q.p[1] + n[1] * half * s, q.p[2] + n[2] * half * s]), [lat, lon] = geo(q.p);
    out.push({ jd, lat, lon, rho: q.rho, alt: q.alt, width: 2 * half, seconds: (2 * ext(T)) / speed, north: edge(1), south: edge(-1) });
  }
  return out;
}
export interface SolarEclipse { jd: number; kind: EclipseKind; lat?: number; lon?: number }
/** Le prossime eclissi di Sole da una data. */
export function solarEclipses(from: number, count = 8): SolarEclipse[] { const out: SolarEclipse[] = []; let s = SearchGlobalSolarEclipse(new Date(toMs(from))); while (out.length < count) { out.push({ jd: toJd(s.peak.date.getTime()), kind: s.kind, lat: s.latitude, lon: s.longitude }); s = NextGlobalSolarEclipse(s.peak); } return out; }
export interface LocalView { kind: EclipseKind; /** parte del disco coperta al massimo, da 0 a 1 */ covered: number; steps: { name: string; jd: number; alt: number }[]; /** il Sole e' sopra l'orizzonte in almeno un momento */ seen: boolean }
/** Che cosa si vede da un luogo durante l'eclisse con massimo in `peak`. Null se da li' non si vede nulla. */
export function localView(peak: number, lat: number, lon: number): LocalView | null {
  const e = SearchLocalSolarEclipse(new Date(toMs(peak - 0.5)), new Observer(lat, lon, 0)), at = toJd(e.peak.time.date.getTime()); if (Math.abs(at - peak) > 0.3) return null;
  const steps: LocalView['steps'] = [], add = (name: string, x?: { time: { date: Date }; altitude: number }) => { if (x) steps.push({ name, jd: toJd(x.time.date.getTime()), alt: x.altitude }); }, central = e.kind === 'annular' ? 'fase anulare' : 'totalità';
  add('Inizio della fase parziale', e.partial_begin); add(`Inizio della ${central}`, e.total_begin); add('Massimo', e.peak); add(`Fine della ${central}`, e.total_end); add('Fine della fase parziale', e.partial_end);
  return { kind: e.kind, covered: e.obscuration, steps, seen: steps.some((s) => s.alt > 0) };
}
/** Riassunto della fascia: punto di massima durata, larghezza li', durata. */
export function summary(path: ShadowPoint[]): { best: ShadowPoint; total: boolean } | null { if (!path.length) return null; const mid = path.filter((p) => p.alt > 5), best = (mid.length ? mid : path).reduce((a, b) => (b.seconds > a.seconds ? b : a)); return { best, total: best.rho > 0 }; }
