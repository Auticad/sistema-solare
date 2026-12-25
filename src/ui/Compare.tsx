import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ASTEROIDS } from '../engine/asteroids';
import { MOONS } from '../engine/moons';
import { PLANETS, SUN } from '../engine/planets';
import { ASTEROID_MAPS, MAPPED, MOON_LOOKS, webp } from '../render/looks';
import { bodyMaterial, ringMaterial } from '../render/shaders';
import { num } from './dates';

interface Item { id: string; name: string; r: number; polar: number; tex: string; kind: string; x: number }
const RING: [number, number] = [68300, 140750];
/** Tutti i corpi con una mappa, dal piu' grande al piu' piccolo, affiancati sulla stessa linea. */
function line(): Item[] {
  const l: Omit<Item, 'x'>[] = [{ id: 'sun', name: 'Sole', r: SUN.radius, polar: SUN.radius, tex: 'sun.jpg', kind: 'stella' }];
  for (const p of PLANETS) l.push({ id: p.id, name: p.name, r: p.radius, polar: p.polar, tex: p.id === 'pluto' ? 'lune/pluto.jpg' : `${p.id}.jpg`, kind: p.id === 'pluto' ? 'pianeta nano' : 'pianeta' });
  for (const m of MOONS) if (m.radius && m.radius > 100 && (m.id === 301 || MAPPED.has(m.id))) l.push({ id: `m:${m.id}`, name: m.name, r: m.radius, polar: m.radius, tex: m.id === 301 ? 'moon.jpg' : `lune/${m.id}.jpg`, kind: m.planet === 'earth' ? 'luna della Terra' : `luna di ${PLANETS.find((p) => p.id === m.planet)!.name}` });
  for (const a of ASTEROIDS) if (['1', '4', '136199', '136108'].includes(a.des)) l.push({ id: a.id, name: a.name, r: a.diameter! / 2, polar: a.des === '4' ? 0.8 * a.diameter! / 2 : a.diameter! / 2, tex: `lune/${ASTEROID_MAPS[a.des]}.jpg`, kind: a.des === '4' ? 'asteroide' : 'pianeta nano' });
  l.sort((a, b) => b.r - a.r); let x = 0;
  return l.map((v, k) => { const w = v.id === 'saturn' ? RING[1] : v.r; if (k) x += w + Math.max(v.r * 0.35, 40); const at = x; x += w; return { ...v, x: at }; });
}
const STOPS: [string, string, string][] = [['Sole', 'sun', 'jupiter'], ['Giganti', 'jupiter', 'neptune'], ['Rocciosi', 'earth', 'mercury'], ['Lune maggiori', 'm:503', 'pluto'], ['Mondi piccoli', 'pluto', 'm:601']];

export function Compare({ onClose, onGo }: { onClose: () => void; onGo: (id: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), tags = useRef<HTMLDivElement>(null), items = useMemo(line, []), [pick, setPick] = useState('jupiter'), [stop, setStop] = useState(1), api = useRef<{ to: (a: string, b: string) => void } | null>(null);
  const chosen = items.find((i) => i.id === pick)!, earth = items.find((i) => i.id === 'earth')!, moon = items.find((i) => i.id === 'm:301')!;
  useEffect(() => {
    const c = canvas.current!, box = tags.current!; THREE.ColorManagement.enabled = false;
    const gl = new THREE.WebGLRenderer({ canvas: c, antialias: true }); gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.setClearColor('#05060a');
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), geo = new THREE.SphereGeometry(1, 128, 80), load = new THREE.TextureLoader(), sun = new THREE.Vector3(-0.45, 0.35, 0.82).normalize();
    const tex = (n: string) => { const t = load.load(`${import.meta.env.BASE_URL}textures/${webp(n)}`, () => { dirty = true; }); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    let dirty = true, dead = false, raf = 0, w = 1, h = 1, last = performance.now();
    // in vista ortografica la camera guarda lungo z: la posizione z non cambia le misure
    const balls = items.map((i) => { const m = new THREE.Mesh(geo, bodyMaterial({ map: tex(i.tex), star: i.id === 'sun', rim: MOON_LOOKS[+i.id.slice(2)]?.rim, ...(i.id === 'earth' ? { night: tex('earth_night.jpg'), clouds: tex('earth_clouds.jpg') } : {}) })); (m.material.uniforms.sun.value as THREE.Vector3).copy(sun); m.position.x = i.x; m.scale.set(i.r, i.polar, i.r); m.rotation.y = -1.6; m.frustumCulled = false; scene.add(m); return m; });
    const sat = items.find((i) => i.id === 'saturn')!, ring = new THREE.Mesh(new THREE.RingGeometry(RING[0], RING[1], 200).rotateX(-Math.PI / 2), ringMaterial(tex('saturn_ring.png'), RING, sat.r)); ring.position.x = sat.x; ring.rotation.x = 0.3; ring.frustumCulled = false; scene.add(ring); balls[items.indexOf(sat)].rotation.x = 0.3;
    const view = { x: 0, s: 1 }, goal = { x: 0, s: 1 }; // s: km per pixel
    const frame = (a: string, b: string) => { const A = items.find((i) => i.id === a)!, B = items.find((i) => i.id === b)!, l = a === 'sun' ? A.x + A.r * 0.45 : A.x - (a === 'saturn' ? RING[1] : A.r) * 1.05, r = B.x + B.r * 1.4; goal.x = (l + r) / 2; goal.s = Math.max((r - l) / (w * 0.94), (2.2 * Math.max(...items.filter((i) => i.x >= A.x && i.x <= B.x && i.id !== 'sun').map((i) => i.r))) / (h * 0.62)); dirty = true; };
    api.current = { to: frame };
    const labels = items.map((i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tag pianeta'; b.textContent = i.name; b.onclick = () => setPick(i.id); box.append(b); return b; });
    const fit = () => { const r = c.parentElement!.getBoundingClientRect(), old = w; w = r.width; h = r.height; gl.setPixelRatio(Math.min(2, devicePixelRatio || 1)); gl.setSize(w, h, false); if (old === 1) { frame('jupiter', 'neptune'); Object.assign(view, goal); } dirty = true; };
    const ro = new ResizeObserver(fit); ro.observe(c.parentElement!); fit();
    const loop = (now: number) => {
      if (dead) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000), e = 1 - Math.exp(-dt * 5); last = now;
      const ls = Math.log(view.s) + (Math.log(goal.s) - Math.log(view.s)) * e; view.s = Math.exp(ls); view.x += (goal.x - view.x) * (Math.abs(goal.s / view.s - 1) > 0.02 ? 1 - Math.exp(-dt * 9) : e);
      if (Math.abs(goal.s / view.s - 1) < 1e-4 && Math.abs(goal.x - view.x) < view.s * 0.2) { if (!dirty) { balls.forEach((b) => { b.rotation.y += dt * 0.05; }); } }
      dirty = false; const s = view.s; cam.left = -w / 2 * s; cam.right = w / 2 * s; cam.top = h / 2 * s; cam.bottom = -h / 2 * s; cam.near = 0; cam.far = 4e6; cam.position.set(view.x, 0, 2e6); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const ru = (ring.material as THREE.ShaderMaterial).uniforms; ru.sun.value.copy(sun); ru.center.value.set(sat.x - view.x, 0, -2e6); ru.ringN.value.set(0, Math.cos(0.3), Math.sin(0.3));
      gl.render(scene, cam); let edge = -1e9;
      items.forEach((i, k) => { const b = labels[k], x = w / 2 + (i.x - view.x) / s, r = i.r / s, tw = i.name.length * 8 + 8, tx = Math.max(6, Math.min(w - tw - 6, x - tw / 2)), show = r > 3 && x + r > 0 && x - r < w && tx > edge; b.hidden = !show; if (show) { edge = tx + tw; b.style.transform = `translate(${Math.round(tx)}px,${Math.round(Math.min(h - 26, h / 2 + i.polar / s + 8))}px)`; } });
    };
    raf = requestAnimationFrame(loop);
    let px = 0, py = 0, moved = false, on = false; const ptr = new Map<number, number>(); let pinch = 0;
    const clamp = () => { goal.s = Math.min(3200, Math.max(1.2, goal.s)); goal.x = Math.max(-6e5, Math.min(items.at(-1)!.x + 200, goal.x)); dirty = true; };
    const zoom = (f: number, cx: number) => { const at = goal.x + (cx - w / 2) * goal.s; goal.s *= f; clamp(); goal.x = at - (cx - w / 2) * goal.s; clamp(); };
    const down = (e: PointerEvent) => { c.setPointerCapture(e.pointerId); ptr.set(e.pointerId, e.clientX); on = true; moved = ptr.size > 1; px = e.clientX; py = e.clientY; if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.abs(a - b); } };
    const move = (e: PointerEvent) => { if (!on || !ptr.has(e.pointerId)) return; ptr.set(e.pointerId, e.clientX); if (ptr.size === 2) { const [a, b] = [...ptr.values()], g = Math.max(20, Math.abs(a - b)); if (pinch) zoom(pinch / g, (a + b) / 2 - c.getBoundingClientRect().left); pinch = g; return; } if (Math.hypot(e.clientX - px, e.clientY - py) > 5) moved = true; if (moved) { goal.x -= (e.clientX - px) * goal.s; view.x = goal.x; px = e.clientX; clamp(); } };
    const up = (e: PointerEvent) => { ptr.delete(e.pointerId); on = ptr.size > 0; if (!moved && e.type === 'pointerup') { const r = c.getBoundingClientRect(), X = view.x + (e.clientX - r.left - w / 2) * view.s, Y = (e.clientY - r.top - h / 2) * view.s, hit = items.find((i) => Math.hypot(X - i.x, Y) < Math.max(i.r, 10 * view.s)); if (hit) setPick(hit.id); } };
    const wheel = (e: WheelEvent) => { e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { goal.x += e.deltaX * goal.s; clamp(); } else zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.0018), e.clientX - c.getBoundingClientRect().left); };
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', wheel, { passive: false });
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); box.replaceChildren(); geo.dispose(); gl.dispose(); gl.forceContextLoss(); };
  }, [items]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const times = (r: number) => (r >= 10 ? num(r) : num(r, r < 0.1 ? 3 : 2)), rE = chosen.r / earth.r, rM = chosen.r / moon.r;
  return (
    <div className="full compare" role="dialog" aria-label="Confronto delle dimensioni">
      <div className="fullbar"><h2>Confronto delle dimensioni</h2><button className="btn" onClick={onClose}>Chiudi</button></div>
      <div className="stagebox"><canvas ref={canvas} aria-label="Corpi celesti affiancati nella stessa scala" /><div ref={tags} className="tags" /></div>
      <div className="fullfoot">
        <div className="seg">{STOPS.map(([n, a, b], k) => <button key={n} aria-pressed={stop === k} onClick={() => { setStop(k); api.current?.to(a, b); setPick(a); }}>{n}</button>)}</div>
        <p><b>{chosen.name}</b>, {chosen.kind}: raggio {num(chosen.r)} km{chosen.id !== 'earth' && `, ${times(rE)} volte la Terra`}{chosen.id !== 'm:301' && `, ${times(rM)} volte la Luna`}. {rE > 1.2 ? `Dentro ci starebbero ${num(rE ** 3)} Terre.` : chosen.id === 'earth' ? '' : `Per riempire la Terra ne servirebbero ${num(rE ** -3)}.`}</p>
        <button className="btn" onClick={() => onGo(chosen.id)}>Raggiungi nello spazio</button>
      </div>
    </div>
  );
}
