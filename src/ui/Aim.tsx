import { useEffect, useRef, useState } from 'react';
import { Body } from 'astronomy-engine';
import lines from '../data/costellazioni.json';
import stars from '../data/stelle.json';
import { absoluteAlpha, blend, dirOf, fromDevice, fromLook, horizon, pointing, project, toward, turn, type Basis } from '../engine/aim';
import { GALAXIES } from '../engine/galaxies';
import { CE, SE, RAD, dot, len, sub, type Vec3 } from '../engine/math';
import { PLANETS, planetPosition } from '../engine/planets';
import { PROBES, probeCruise, probeKnown } from '../engine/probes';
import { SHOWERS, zhr } from '../engine/showers';
import { SKY_BODIES, altAz, observer, satAltAz, skyRotation, starAltAz, wind, type Place } from '../engine/sky';
import { tdb } from '../engine/time';
import type { Space } from '../render/space';

export type Grant = 'ok' | 'negato' | 'assente';
/** Chiede l'uso dei sensori di orientamento. Va chiamata dentro un clic: su iPhone il permesso si puo' chiedere solo cosi'. */
export async function askSensors(): Promise<Grant> {
  const D = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent; if (!D) return 'assente';
  if (typeof D.requestPermission === 'function') { try { return (await D.requestPermission()) === 'granted' ? 'ok' : 'negato'; } catch { return 'negato'; } }
  return 'ok';
}
type Kind = 'astro' | 'satellite' | 'sonda' | 'galassia' | 'sciame';
interface Item { name: string; kind: Kind; v: Vec3; alt: number; color: string; size: number }
const WHAT: Record<Kind, string> = { astro: '', satellite: 'satellite', sonda: 'sonda', galassia: 'galassia', sciame: 'sciame di meteore' };
const tint = (bv: number) => { const k = Math.max(0, Math.min(1, (bv + 0.2) / 1.8)); return `rgb(${Math.round(190 + 65 * Math.min(1, k * 2.2))},${Math.round(212 + 22 * k)},${Math.round(255 - 95 * k)})`; };
const CARD = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const screenAngle = () => (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number;

/** Il cielo nella direzione in cui punta il telefono. Senza sensori (computer) si trascina. */
export function Aim({ space, place, grant, msg, onLocate }: { space: Space; place: Place; grant: Grant; msg: string; onLocate: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), read = useRef<HTMLParagraphElement>(null), [mode, setMode] = useState<'attesa' | 'sensori' | 'mano'>(grant === 'assente' ? 'mano' : 'attesa'), [north, setNorth] = useState(true), [list, setList] = useState<string[]>([]);
  const [opt, setOpt] = useState({ probes: true, galaxies: true, names: true }), [target, setTarget] = useState(''), live = useRef({ place, opt, target, hand: false }); live.current.place = place; live.current.opt = opt; live.current.target = target;
  const [sensed, setSensed] = useState(false);
  const hand = (v: boolean) => { live.current.hand = v; setMode(v ? 'mano' : 'sensori'); };

  useEffect(() => {
    const c = canvas.current!, x = c.getContext('2d')!; let raf = 0, last = 0, w = 0, h = 0, r = 1, fov = 62, offset = 0, sensor: Basis | null = null, sawAbs = false, hasNorth = true, basis = fromLook(180, 25), names = '';
    const look = { az: 180, alt: 25 }, scene: { key: string; items: Item[]; stars: Float32Array; lines: Vec3[][]; labels: [string, Vec3, number][]; sun: number } = { key: '', items: [], stars: new Float32Array(0), lines: [], labels: [], sun: 0 };
    const fit = () => { const b = c.parentElement!.getBoundingClientRect(); r = Math.min(2, devicePixelRatio || 1); w = b.width; h = b.height; c.width = w * r; c.height = h * r; last = 0; }; const ro = new ResizeObserver(fit); ro.observe(c.parentElement!); fit();
    const onTurn = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return; const abs = absoluteAlpha(e as DeviceOrientationEvent & { webkitCompassHeading?: number }); if (e.type === 'deviceorientationabsolute') sawAbs = true; else if (sawAbs && abs === null) return;
      const first = !sensor; sensor = fromDevice(abs ?? e.alpha ?? 0, e.beta, e.gamma, screenAngle()); if (first || hasNorth !== (abs !== null)) { hasNorth = abs !== null; setNorth(hasNorth); } if (first) { basis = turn(sensor, offset); setSensed(true); if (!live.current.hand) setMode('sensori'); }
    };
    let wait = 0; if (grant !== 'assente') { window.addEventListener('deviceorientationabsolute', onTurn as EventListener); window.addEventListener('deviceorientation', onTurn); wait = window.setTimeout(() => { if (!sensor) { live.current.hand = true; setMode('mano'); } }, 2500); } else live.current.hand = true;
    // trascinare: a mano gira lo sguardo; con i sensori corregge la bussola. Due dita o rotella: ingrandimento.
    const touch = new Map<number, [number, number]>(); let pinch = 0;
    const down = (e: PointerEvent) => { c.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; }, up = (e: PointerEvent) => { touch.delete(e.pointerId); pinch = 0; };
    const move = (e: PointerEvent) => {
      const a = touch.get(e.pointerId); if (!a) return; const k = fov / h; touch.set(e.pointerId, [e.clientX, e.clientY]);
      if (touch.size === 2) { const [p, q] = [...touch.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pinch) fov = Math.max(20, Math.min(100, (fov * pinch) / d)); pinch = d; return; }
      if (sensor && !live.current.hand) offset -= (e.clientX - a[0]) * k; else { look.az = (look.az - (e.clientX - a[0]) * k + 360) % 360; look.alt = Math.max(-89, Math.min(89, look.alt + (e.clientY - a[1]) * k)); }
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); fov = Math.max(20, Math.min(100, fov * Math.exp(Math.sign(e.deltaY) * 0.08))); };
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', wheel, { passive: false });

    /** Direzioni di tutto cio' che si puo' vedere: si ricalcolano quando il cielo si e' mosso abbastanza, non a ogni fotogramma. */
    const rebuild = (t: number, p: Place, o: typeof live.current.opt) => {
      const ob = observer(p), rot = skyRotation(t, ob), at = (ra: number, de: number) => { const q = starAltAz(rot, ra, de); return { v: dirOf(q.alt, q.az), alt: q.alt }; }, items: Item[] = [];
      for (const [b, name, color] of SKY_BODIES) { const q = altAz(b, t, ob); items.push({ name, kind: 'astro', v: dirOf(q.alt, q.az), alt: q.alt, color, size: b === Body.Sun ? 12 : b === Body.Moon ? 11 : b === Body.Venus || b === Body.Jupiter ? 6 : b === Body.Uranus || b === Body.Neptune ? 3 : 4.5 }); }
      scene.sun = items[0].alt;
      if (o.probes) { const T = tdb(t), earth = planetPosition(PLANETS[2], T); for (const pr of PROBES) { if (!probeKnown(pr, T)) continue; const e = pr.l2 ? probeCruise(pr, T) : sub(probeCruise(pr, T), earth), l = len(e); if (!(l > 0)) continue; const q: Vec3 = [e[0], CE * e[1] - SE * e[2], SE * e[1] + CE * e[2]], k = at(Math.atan2(q[1], q[0]) / RAD, Math.asin(q[2] / l) / RAD); items.push({ name: pr.name, kind: 'sonda', ...k, color: '#9fe0c0', size: 3 }); } }
      if (o.galaxies) { for (const g of GALAXIES) items.push({ name: g.name, kind: 'galassia', ...at(g.ra, g.dec), color: '#c9b8ff', size: 4 }); items.push({ name: 'Centro della Via Lattea', kind: 'galassia', ...at(266.417, -29.008), color: '#c9b8ff', size: 4 }); }
      for (const s of SHOWERS) if (zhr(s, tdb(t)) >= 2) items.push({ name: `Radiante ${s.of}`, kind: 'sciame', ...at(s.ra, s.dec), color: '#ffe08a', size: 5 });
      const st = new Float32Array((stars.length / 4) * 5); let n = 0; for (let k = 0; k < stars.length; k += 4) { const q = at(stars[k], stars[k + 1]); if (q.alt < -3) continue; st.set([q.v[0], q.v[1], q.v[2], stars[k + 2], stars[k + 3]], n); n += 5; }
      scene.stars = st.subarray(0, n); scene.lines = lines.linee.map((l) => l.map(([ra, de]) => at(ra, de).v)); scene.labels = (lines.nomi as [string, number, number, number][]).map(([nm, ra, de, k]) => [nm.replace(/\u2005/g, ' '), at(ra, de).v, k]); scene.items = items;
      const nl = items.filter((i) => i.kind !== 'sciame').map((i) => i.name).join('|'); if (nl !== names) { names = nl; setList(nl.split('|')); }
    };
    const paint = () => {
      const L = live.current, t = space.jd, key = `${Math.round(t * 4320)}|${L.place.lat}|${L.place.lon}|${L.opt.probes}|${L.opt.galaxies}`; if (key !== scene.key) { scene.key = key; rebuild(t, L.place, L.opt); }
      const useSensor = !!sensor && !L.hand; basis = useSensor ? blend(basis, turn(sensor!, offset), 0.3) : fromLook(look.az, look.alt);
      const F = h / 2 / Math.tan((fov * RAD) / 2), X = w / 2, Y = h / 2, on = (v: Vec3, pad = 0): [number, number] | null => { const q = project(basis, v, F); if (!q) return null; const a = X + q[0], b = Y + q[1]; return a < -pad || a > w + pad || b < -pad || b > h + pad ? null : [a, b]; };
      const day = Math.max(0, Math.min(1, (scene.sun + 14) / 18)), full = Math.max(0, Math.min(1, (scene.sun + 3) / 12)), dim = 1 - Math.max(0, Math.min(1, (scene.sun + 15) / 12)), mix = (a: number[], b: number[], k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k)), top = mix(mix([9, 12, 24], [28, 42, 84], day), [70, 128, 198], full);
      x.setTransform(r, 0, 0, r, 0, 0); x.fillStyle = `rgb(${top})`; x.fillRect(0, 0, w, h);
      const taken: [number, number, number][] = [], label = (s: string, a: number, b: number, col: string, bold = false, dx = 9) => { x.font = `${bold ? 600 : 400} ${bold ? 15 : 13}px Barlow, sans-serif`; const n = x.measureText(s).width; let lx = a + dx; if (lx + n > w - 4) lx = a - dx - n; if (taken.some(([u, v, m]) => lx < u + m + 6 && lx + n > u - 6 && Math.abs(v - b) < 15)) return; taken.push([lx, b, n]); x.lineWidth = 3; x.strokeStyle = 'rgba(9,12,24,.7)'; x.strokeText(s, lx, b + 4); x.fillStyle = col; x.fillText(s, lx, b + 4); };
      if (dim > 0.02) {
        x.strokeStyle = `rgba(150,170,220,${0.25 * dim})`; x.lineWidth = 1; x.beginPath(); for (const l of scene.lines) { let pen = false; for (const v of l) { const q = on(v, 400); if (!q) { pen = false; continue; } if (pen) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); pen = true; } } x.stroke();
        const lim = 2.4 + 3.4 * dim + Math.max(0, (60 - fov) / 30), S = scene.stars, zoom = Math.sqrt(62 / fov); for (let k = 0; k < S.length; k += 5) { const m = S[k + 3]; if (m > lim) continue; const q = on([S[k], S[k + 1], S[k + 2]]); if (!q) continue; x.globalAlpha = dim * Math.min(1, 1.2 - m * 0.13); x.fillStyle = tint(S[k + 4]); x.beginPath(); x.arc(q[0], q[1], Math.max(0.7, (3.1 - m * 0.42) * zoom), 0, 7); x.fill(); } x.globalAlpha = 1;
      }
      // satelliti: si muovono in fretta, vanno calcolati a ogni fotogramma
      const sats: Item[] = []; for (const s of space.sats.list.filter((q) => q.star)) { const v = satAltAz(s, t, L.place); if (v) sats.push({ name: s.name, kind: 'satellite', v: dirOf(v.alt, v.az), alt: v.alt, color: v.lit ? '#fbdc4c' : '#a9a591', size: 3.5 }); }
      const all = [...scene.items, ...sats], shown: [Item, number, number][] = [];
      for (const i of [...all].reverse()) {
        const q = on(i.v, 30); if (!q) continue; const [a, b] = q, low = i.alt < 0; x.globalAlpha = low ? 0.55 : 1;
        if (i.name === 'Sole') { const g = x.createRadialGradient(a, b, 4, a, b, 70); g.addColorStop(0, 'rgba(255,240,190,.9)'); g.addColorStop(1, 'rgba(255,230,160,0)'); x.fillStyle = g; x.fillRect(a - 70, b - 70, 140, 140); }
        x.fillStyle = i.color; x.strokeStyle = i.color; x.lineWidth = 1.5; x.beginPath();
        if (i.kind === 'galassia') { x.ellipse(a, b, 9, 5, -0.5, 0, 7); x.stroke(); } else if (i.kind === 'sonda') { x.moveTo(a, b - 6); x.lineTo(a + 5, b); x.lineTo(a, b + 6); x.lineTo(a - 5, b); x.closePath(); x.stroke(); } else if (i.kind === 'sciame') { x.arc(a, b, 7, 0, 7); x.stroke(); } else { x.arc(a, b, i.size, 0, 7); x.fill(); }
        x.globalAlpha = 1; shown.push([i, a, b]);
      }
      // terreno: in questa proiezione l'orizzonte e' una retta
      const hz = horizon(basis, F); x.fillStyle = 'rgba(16,18,24,.8)';
      if ('all' in hz) { if (hz.all === 'terra') x.fillRect(0, 0, w, h); } else { const y0 = Y + hz.at(-X), y1 = Y + hz.at(X), far = hz.below > 0 ? h + 4000 : -4000; x.beginPath(); x.moveTo(0, y0); x.lineTo(w, y1); x.lineTo(w, far); x.lineTo(0, far); x.closePath(); x.fill(); x.strokeStyle = 'rgba(243,240,232,.55)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, y0); x.lineTo(w, y1); x.stroke(); }
      x.textAlign = 'center'; for (let az = 0; az < 360; az += 15) { const q = on(dirOf(0, az)); if (!q) continue; const main = az % 45 === 0, up = on(dirOf(main ? 2.2 : 1, az)) ?? q; x.strokeStyle = 'rgba(243,240,232,.6)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(q[0], q[1]); x.lineTo(up[0], up[1]); x.stroke(); if (main) { const tp = on(dirOf(4.6, az)); if (tp) { x.font = '600 16px Barlow, sans-serif'; x.fillStyle = az % 90 === 0 ? '#fbdc4c' : '#f3f0e8'; x.fillText(CARD[az / 45], tp[0], tp[1] + 5); } } }
      const z = on([0, 0, 1]); if (z) { x.strokeStyle = 'rgba(243,240,232,.5)'; x.beginPath(); x.moveTo(z[0] - 7, z[1]); x.lineTo(z[0] + 7, z[1]); x.moveTo(z[0], z[1] - 7); x.lineTo(z[0], z[1] + 7); x.stroke(); x.font = '400 13px Barlow, sans-serif'; x.fillStyle = 'rgba(243,240,232,.7)'; x.fillText('Zenit', z[0], z[1] + 22); } x.textAlign = 'left';
      for (const [i, a, b] of shown.reverse()) label(i.alt < 0 ? `${i.name}, sotto l'orizzonte` : i.name, a, b, i.color, true, i.size + 7);
      if (dim > 0.4 && L.opt.names) for (const [nm, v, k] of scene.labels) { if (k > (fov < 45 ? 3 : 2) || v[2] < 0.1) continue; const q = on(v); if (q) label(nm, q[0] - x.measureText(nm).width / 2, q[1], `rgba(160,176,220,${0.75 * dim})`, false, 0); }
      // mirino, astro al centro e freccia verso cio' che si cerca
      x.strokeStyle = 'rgba(251,220,76,.9)'; x.lineWidth = 1.5; x.beginPath(); x.arc(X, Y, 16, 0, 7); x.moveTo(X - 26, Y); x.lineTo(X - 10, Y); x.moveTo(X + 10, Y); x.lineTo(X + 26, Y); x.moveTo(X, Y - 26); x.lineTo(X, Y - 10); x.moveTo(X, Y + 10); x.lineTo(X, Y + 26); x.stroke();
      let best: Item | null = null, gap = 4.5; for (const i of all) { const d = Math.acos(Math.max(-1, Math.min(1, dot(i.v, basis.f)))) / RAD; if (d < gap) { gap = d; best = i; } }
      const P = pointing(basis), goal = L.target ? all.find((i) => i.name === L.target) ?? null : null; let hint = '';
      if (goal) { const g = toward(basis, goal.v), q = on(goal.v, -30); if (q) { x.strokeStyle = '#fbdc4c'; x.lineWidth = 2; x.beginPath(); x.arc(q[0], q[1], 24, 0, 7); x.stroke(); hint = g.off < 3 ? `${goal.name}: al centro` : `${goal.name}: a ${Math.round(g.off)}° dal centro`; } else { const R = Math.min(w, h) / 2 - 46, a = X + g.x * R, b = Y + g.y * R, an = Math.atan2(g.y, g.x); x.save(); x.translate(a, b); x.rotate(an); x.fillStyle = '#fbdc4c'; x.beginPath(); x.moveTo(20, 0); x.lineTo(-10, -13); x.lineTo(-3, 0); x.lineTo(-10, 13); x.closePath(); x.fill(); x.restore(); hint = `${goal.name}: gira di ${Math.round(g.off)}° seguendo la freccia${goal.alt < 0 ? ' (ora è sotto l\'orizzonte)' : ''}`; } }
      const txt = `Altezza ${P.alt >= 0 ? '+' : '−'}${Math.abs(Math.round(P.alt))}°, verso ${wind(P.az)} (${Math.round(P.az) % 360}°)${best ? ` · Al centro: ${best.name}${WHAT[best.kind] ? `, ${WHAT[best.kind]}` : ''}` : ''}${hint ? `\n${hint}` : ''}`; if (read.current && read.current.textContent !== txt) read.current.textContent = txt;
      (window as unknown as { punta?: unknown }).punta = { alt: P.alt, az: P.az, fov, sensori: useSensor, nord: hasNorth, centro: best?.name ?? null, oggetti: all.length, visibili: shown.map(([i]) => i.name), indizio: hint };
    };
    const loop = (now: number) => { raf = requestAnimationFrame(loop); if (now - last < 33) return; last = now; paint(); }; raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); clearTimeout(wait); window.removeEventListener('deviceorientationabsolute', onTurn as EventListener); window.removeEventListener('deviceorientation', onTurn); c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); c.removeEventListener('wheel', wheel); delete (window as unknown as { punta?: unknown }).punta; };
  }, [space, grant]);

  const note = msg || (mode === 'attesa' ? 'Attendo i sensori del telefono...' : mode === 'sensori' ? (north ? 'Sensori attivi. Se la direzione non torna, trascina di lato per correggere la bussola.' : 'Il telefono non indica il nord: trascina di lato finché i punti cardinali coincidono con quelli veri.') : sensed ? 'Sensori in pausa: trascina per guardarti attorno.' : grant === 'negato' ? 'Sensori non disponibili: trascina per guardarti attorno.' : 'Trascina per guardarti attorno. Con un telefono puoi puntarlo verso il cielo.');
  const check = (k: keyof typeof opt, l: string) => <label className="check"><input type="checkbox" checked={opt[k]} onChange={(e) => setOpt({ ...opt, [k]: e.target.checked })} />{l}</label>;
  return (<>
    <canvas ref={canvas} className="aim" aria-label="Il cielo nella direzione in cui punta il telefono" />
    <div className="aimtop"><p ref={read} className="aimread" aria-live="off" /><p className="small">{note} Luogo: {place.name}.</p></div>
    <div className="aimbar">
      <div className="group">
        <select aria-label="Trova nel cielo" value={target} onChange={(e) => setTarget(e.target.value)}><option value="">Trova...</option>{list.map((n) => <option key={n}>{n}</option>)}</select>
        {check('probes', 'Sonde')}{check('galaxies', 'Galassie')}{check('names', 'Costellazioni')}
        {sensed && <button className="btn" aria-pressed={mode === 'sensori'} onClick={() => hand(mode === 'sensori')}>Sensori</button>}
        <button className="btn" onClick={onLocate}>Dove sono</button>
      </div>
    </div>
  </>);
}
