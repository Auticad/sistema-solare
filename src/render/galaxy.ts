import * as THREE from 'three';
import starsRaw from '../data/stelle.json';
import { KPC, MARKS, R0, SUN, build, eclToGal, eqToGal, type Cloud } from '../engine/milkyway';
import { RAD, fromRaDec, type Vec3 } from '../engine/math';
import { HOLE_FRAGMENT } from './hole';

const FOV = 45, MIN = 30, MAX = 420000;
/** Da galattico a scena: y in alto e' il polo nord galattico. */
const T = (v: Vec3, k = 1): [number, number, number] => [v[0] * k, v[2] * k, -v[1] * k];
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), ease = (t: number) => t * t * (3 - 2 * t);
interface Pose { target: Vec3; yaw: number; pitch: number; dist: number; mix: number }
export type ViewName = 'sole' | 'insieme' | 'alto' | 'taglio' | 'centro';
const VIEWS: Record<ViewName, Pose> = {
  insieme: { target: [0, 0, 0], yaw: 200 * RAD, pitch: 48 * RAD, dist: 100000, mix: 1 }, alto: { target: [0, 0, 0], yaw: 180 * RAD, pitch: 89 * RAD, dist: 135000, mix: 1 },
  taglio: { target: [0, 0, 0], yaw: 262 * RAD, pitch: 2.5 * RAD, dist: 120000, mix: 1 }, centro: { target: [0, 0, 0], yaw: 205 * RAD, pitch: 42 * RAD, dist: 30000, mix: 1 }, sole: { target: SUN, yaw: 180 * RAD, pitch: 42 * RAD, dist: 24000, mix: 1 }
};
/** Qualita' della simulazione del buco nero: quota dei punti dello schermo e passi per raggio di luce. */
const LEVELS = [{ ratio: 0.4, steps: 100 }, { ratio: 0.55, steps: 130 }, { ratio: 0.75, steps: 170 }, { ratio: 1, steps: 220 }];

const POINT_VERT = /* glsl */`
attribute float size; attribute vec4 tint; uniform float pxk, cap, gain; varying vec4 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; float s = size * pxk / max(-mv.z, 1e-3), a = tint.a * gain;
  if (s < 1.5) { a *= s * s / 2.25; s = 1.5; } // i punti lontani non scendono sotto un punto dello schermo: si attenuano
  a *= min(1., pow(14. / s, 1.15)) * (1. - smoothstep(cap * .35, cap, s)); // da vicino un punto e' una nube larga e tenue, non una macchia // quelli vicinissimi svaniscono, altrimenti coprirebbero tutto
  gl_PointSize = min(s, cap); vC = vec4(tint.rgb, a);
}`;
const POINT_FRAG = /* glsl */`
varying vec4 vC; uniform float dark;
void main() { vec2 q = gl_PointCoord * 2. - 1.; float r2 = dot(q, q); if (r2 > 1.) discard; float f = exp(-r2 * 3.2) - .0408; gl_FragColor = dark > .5 ? vec4(0., 0., 0., vC.a * f) : vec4(vC.rgb * vC.a * f, 1.); }`;
const SKY_VERT = /* glsl */`attribute float size; attribute vec3 tint; uniform float dpr; varying vec3 vT; void main() { vT = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = size * dpr; }`;
const SKY_FRAG = /* glsl */`varying vec3 vT; uniform float fade; void main() { vec2 q = gl_PointCoord * 2. - 1.; float r2 = dot(q, q); if (r2 > 1.) discard; gl_FragColor = vec4(vT * fade * exp(-r2 * 2.6), 1.); }`;

/** Vista della Via Lattea e simulazione di un buco nero, su una tela propria. */
export class GalaxyView {
  mode: 'via' | 'buco' = 'via'; names = true; orbit = true; dust = true; disk = true; notice = ''; onSolar: (() => void) | null = null;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1e7);
  private stars: THREE.Points; private dustDots: THREE.Points; private sky: THREE.Points; private ring: THREE.LineLoop; private flat = new THREE.Scene(); private flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private holeMat: THREE.ShaderMaterial;
  private pose: Pose; private up0: Vec3 = [0, 0, 1]; private fly: { t: number; T: number; a: Pose; b: Pose } | null = null;
  /** camera attorno al buco nero: angoli e distanza in raggi dell'orizzonte */ private hyaw = 0.6; private hpitch = 0.2; hdist = 26;
  private w = 1; private h = 1; private cx = 0.5; private cy = 0.5; private gx = 0.5; private gy = 0.5; private free = { l: 0, t: 0, r: 1e5, b: 1e5 }; private raf = 0; private last = 0; private dead = false; private clock = 0;
  private level = 2; private slow = 0; private quick = 0; private ratio = 0;
  private pointers = new Map<number, { x: number; y: number }>(); private pinch = 0; private push = 0; private edgeAt = 0; private edgeLast = 0; private offs: (() => void)[] = []; private tagEls = new Map<string, HTMLButtonElement>();
  private subs = new Set<() => void>(); private version = 0; private lastTick = 0;

  constructor(private canvas: HTMLCanvasElement, private tags: HTMLElement, entry: Vec3 | null) {
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.setClearColor('#05060a');
    const model = build(), uniforms = () => ({ pxk: { value: 1 }, cap: { value: 200 }, gain: { value: 1 }, dark: { value: 0 } });
    const cloud = (c: Cloud, dark: boolean) => {
      const pos = new Float32Array(c.n * 3), tint = new Float32Array(c.n * 4), size = new Float32Array(c.n);
      for (let i = 0; i < c.n; i++) { const d = c.data.subarray(i * 7, i * 7 + 7); pos.set(T([d[0], d[1], d[2]], KPC), i * 3); tint.set([d[3], d[4], d[5], d[6]], i * 4); size[i] = c.size[i] * KPC; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 4)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
      const m = new THREE.ShaderMaterial({ vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, uniforms: uniforms(), depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: dark ? THREE.ZeroFactor : THREE.OneFactor, blendDst: dark ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor });
      m.uniforms.dark.value = dark ? 1 : 0; const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = dark ? 2 : 1; this.scene.add(p); return p;
    };
    this.stars = cloud(model.stars, false); this.dustDots = cloud(model.dust, true);
    // le stelle vere del cielo: si vedono finche' si resta vicini al Sole
    const n = starsRaw.length / 4, sp = new Float32Array(n * 3), st = new Float32Array(n * 3), ss = new Float32Array(n);
    for (let i = 0; i < n; i++) { const [ra, de, mag, bv] = starsRaw.slice(i * 4, i * 4 + 4), b = Math.min(1, 0.34 + 0.95 * 10 ** (-0.15 * (mag + 0.6))), k = clamp((bv + 0.2) / 1.8, 0, 1); sp.set(T(eqToGal(fromRaDec(ra, de)), 1e6), i * 3); st.set([b * (0.72 + 0.28 * Math.min(1, k * 2.4)), b * (0.82 + 0.1 * k), b * (1 - 0.42 * k)], i * 3); ss[i] = 2 + 5 * 10 ** (-0.15 * (mag + 1)); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('tint', new THREE.BufferAttribute(st, 3)); sg.setAttribute('size', new THREE.BufferAttribute(ss, 1));
    this.sky = new THREE.Points(sg, new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: { dpr: { value: 1 }, fade: { value: 1 } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending })); this.sky.frustumCulled = false; this.sky.renderOrder = 0; this.scene.add(this.sky);
    // orbita del Sole attorno al centro
    const pts: number[] = []; for (let i = 0; i < 256; i++) pts.push(...T([Math.cos((i / 256) * 2 * Math.PI) * R0, Math.sin((i / 256) * 2 * Math.PI) * R0, 0], KPC));
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); this.ring = new THREE.LineLoop(rg, new THREE.LineBasicMaterial({ color: '#ffd84d', transparent: true, opacity: 0.45, depthTest: false })); this.ring.frustumCulled = false; this.ring.renderOrder = 3; this.scene.add(this.ring);
    this.holeMat = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: HOLE_FRAGMENT, depthTest: false, depthWrite: false, uniforms: { uCam: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2(1, 1) }, uOff: { value: new THREE.Vector2() }, uTan: { value: Math.tan((FOV / 2) * RAD) }, uTime: { value: 0 }, uDisk: { value: 1 }, uSteps: { value: 170 } } });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.holeMat); quad.frustumCulled = false; this.flat.add(quad);
    if (entry) { // si arriva dal sistema solare: stessa direzione di sguardo, poi ci si allontana
      const d = eclToGal(entry), yaw = Math.atan2(d[1], d[0]), pitch = Math.asin(clamp(d[2], -1, 1)); this.up0 = eclToGal([0, 0, 1]);
      this.pose = { target: SUN, yaw, pitch, dist: 45, mix: 0 }; this.fly = { t: 0, T: 6, a: { ...this.pose }, b: { target: SUN, yaw, pitch: clamp(pitch, 0.55, 0.95), dist: 24000, mix: 1 } };
    } else this.pose = { ...VIEWS.insieme };
    this.bind(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private emit() { this.version++; for (const f of this.subs) f(); }
  private say(s: string) { this.notice = s; this.emit(); }
  get dist() { return this.pose.dist; }
  /** Vero se la vista e' ferma sul Sole e abbastanza vicina da tornare nel sistema solare. */
  private get onSun() { const t = this.pose.target; return Math.hypot(t[0] - SUN[0], t[1] - SUN[1], t[2] - SUN[2]) < 1e-6; }
  get nearSun() { return this.onSun && this.pose.dist < 400; }
  get quality() { return this.level; }
  get moving() { return !!this.fly; }

  resize(w: number, h: number) { this.w = Math.max(1, w); this.h = Math.max(1, h); this.ratio = 0; }
  /** Zona della tela libera dai pannelli, in punti: la vista si centra li' e i nomi non ne escono. */
  setFree(l: number, t: number, r: number, b: number) { this.free = { l, t, r, b }; this.gx = (l + r) / 2 / this.w; this.gy = (t + b) / 2 / this.h; }
  look(v: ViewName) { this.mode = 'via'; const b = VIEWS[v]; let dy = (b.yaw - this.pose.yaw) % (2 * Math.PI); if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI; this.fly = { t: 0, T: 2.4, a: { ...this.pose }, b: { ...b, yaw: this.pose.yaw + dy } }; this.emit(); }
  setMode(m: 'via' | 'buco') { this.mode = m; this.ratio = 0; this.emit(); }
  set(o: Partial<Pick<GalaxyView, 'names' | 'orbit' | 'dust' | 'disk'>>) { Object.assign(this, o); this.emit(); }
  zoom(f: number) {
    if (this.mode === 'buco') { this.hdist = clamp(this.hdist * f, 5, 90); return; }
    this.fly = null; const p = this.pose;
    if (f < 1 && p.dist <= MIN * 1.001 && this.onSun) {
      const now = performance.now(); if (!this.edgeAt || now - this.edgeLast > 4000) { this.edgeAt = now; this.push = 0; this.say('Continua ad avvicinarti per entrare nel sistema solare'); } this.edgeLast = now;
      if (now - this.edgeAt > 600) { this.push -= Math.log(f); if (this.push > 0.5) { this.push = 0; this.edgeAt = 0; this.onSolar?.(); } } return;
    }
    this.push = 0; this.edgeAt = 0; p.dist = clamp(p.dist * f, MIN, MAX);
  }
  nudge(dx: number, dy: number) { if (this.mode === 'buco') { this.hyaw -= dx; this.hpitch = clamp(this.hpitch + dy, -1.5, 1.5); } else { this.fly = null; this.pose.yaw -= dx; this.pose.pitch = clamp(this.pose.pitch + dy, -1.55, 1.55); this.pose.mix = 1; } }

  private loop = (now: number) => {
    if (this.dead) return; this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    const e = 1 - Math.exp(-dt * 7); this.cx += (this.gx - this.cx) * e; this.cy += (this.gy - this.cy) * e;
    if (this.fly) {
      const f = this.fly; f.t += dt; const k = ease(Math.min(1, f.t / f.T)), m = (a: number, b: number) => a + (b - a) * k;
      this.pose = { target: [m(f.a.target[0], f.b.target[0]), m(f.a.target[1], f.b.target[1]), m(f.a.target[2], f.b.target[2])], yaw: m(f.a.yaw, f.b.yaw), pitch: m(f.a.pitch, f.b.pitch), dist: Math.exp(m(Math.log(f.a.dist), Math.log(f.b.dist))), mix: m(f.a.mix, f.b.mix) };
      if (f.t >= f.T) { this.pose = { ...f.b }; this.fly = null; this.emit(); }
    }
    if (this.mode === 'buco') this.drawHole(dt); else this.draw();
    if (now - this.lastTick > 250) { this.lastTick = now; this.emit(); }
  };
  private fit(ratio: number) { if (Math.abs(ratio - this.ratio) < 1e-3) return; this.ratio = ratio; this.renderer.setPixelRatio(ratio); this.renderer.setSize(this.w, this.h, false); this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix(); }
  private draw() {
    const dpr = Math.min(2, devicePixelRatio || 1); this.fit(dpr); const p = this.pose, c = Math.cos(p.pitch), dir: Vec3 = [c * Math.cos(p.yaw), c * Math.sin(p.yaw), Math.sin(p.pitch)];
    const eye: Vec3 = [p.target[0] * KPC + dir[0] * p.dist, p.target[1] * KPC + dir[1] * p.dist, p.target[2] * KPC + dir[2] * p.dist], up: Vec3 = [this.up0[0] * (1 - p.mix), this.up0[1] * (1 - p.mix), this.up0[2] * (1 - p.mix) + p.mix];
    const cam = this.camera; cam.near = Math.max(0.5, p.dist * 1e-3); cam.far = 1e7; cam.position.set(...T(eye)); cam.up.set(...T(up)).normalize(); cam.lookAt(...T(p.target, KPC)); cam.setViewOffset(this.w, this.h, (0.5 - this.cx) * this.w, (0.5 - this.cy) * this.h, this.w, this.h); cam.updateMatrixWorld();
    const pxk = (this.h * dpr) / 2 / Math.tan((FOV / 2) * RAD), away = Math.hypot(eye[0] - SUN[0] * KPC, eye[1] - SUN[1] * KPC, eye[2] - SUN[2] * KPC);
    for (const o of [this.stars, this.dustDots]) { const u = (o.material as THREE.ShaderMaterial).uniforms; u.pxk.value = pxk; u.cap.value = 230 * dpr; }
    // da lontano i punti si sovrappongono di piu': la luminosita' si abbassa un poco
    (this.stars.material as THREE.ShaderMaterial).uniforms.gain.value = 1.15 - 0.3 * clamp(Math.log10(p.dist / 20000), 0, 1); (this.dustDots.material as THREE.ShaderMaterial).uniforms.gain.value = 1; this.dustDots.visible = this.dust;
    const su = (this.sky.material as THREE.ShaderMaterial).uniforms; su.dpr.value = dpr; su.fade.value = clamp(1 - (away - 500) / 3500, 0, 1); this.sky.visible = su.fade.value > 0.01; this.sky.position.copy(cam.position);
    this.ring.visible = this.orbit && p.dist > 1500; this.renderer.render(this.scene, cam); this.label();
  }
  private label() {
    const p = this.pose, boxes: [number, number, number, number][] = [], seen = new Set<string>(), v = new THREE.Vector3();
    for (const m of [...MARKS].sort((a, b) => a.rank - b.rank)) {
      if (p.dist < m.from || p.dist > m.to || (!this.names && m.rank > 1)) continue; v.set(...T(m.at, KPC)).project(this.camera); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      const x = ((v.x + 1) / 2) * this.w, y = ((1 - v.y) / 2) * this.h, dot = m.rank < 2, wide = m.name.length * 7.2 + (dot ? 22 : 8), bx = dot ? x - 7 : x - wide / 2, by = y - 10; if (bx < this.free.l || bx + wide > this.free.r || by < this.free.t || by + 20 > this.free.b) continue; if (boxes.some((b) => bx < b[0] + b[2] && bx + wide > b[0] && by < b[1] + b[3] && by + 20 > b[1])) continue; boxes.push([bx, by, wide, 20]);
      let el = this.tagEls.get(m.id); if (!el) { el = document.createElement('button'); el.type = 'button'; el.tabIndex = -1; el.className = `tag gal${dot ? ' qui' : ''}${m.id === 'sole' ? ' sole' : ''}`; el.textContent = m.name; if (m.id === 'sole') el.onclick = () => this.look('sole'); if (m.id === 'centro') el.onclick = () => this.look('centro'); this.tags.append(el); this.tagEls.set(m.id, el); }
      el.style.transform = `translate(${Math.round(bx)}px,${Math.round(by)}px)`; el.hidden = false; seen.add(m.id);
    }
    for (const [id, el] of this.tagEls) if (!seen.has(id)) el.hidden = true;
  }
  private drawHole(dt: number) {
    // qualita' automatica: se il fotogramma e' lento si scende di livello, se e' veloce si risale
    if (dt > 0.05) { this.slow += dt; this.quick = 0; } else if (dt < 0.022) { this.quick += dt; this.slow = 0; } else { this.slow = 0; this.quick = 0; }
    if (this.slow > 0.8 && this.level > 0) { this.level--; this.slow = 0; } if (this.quick > 2.5 && this.level < LEVELS.length - 1) { this.level++; this.quick = 0; }
    const q = LEVELS[this.level], dpr = Math.min(2, devicePixelRatio || 1); this.fit(dpr * q.ratio); for (const el of this.tagEls.values()) el.hidden = true;
    this.clock += dt; const c = Math.cos(this.hpitch), pos = new THREE.Vector3(c * Math.cos(this.hyaw), Math.sin(this.hpitch), c * Math.sin(this.hyaw)).multiplyScalar(this.hdist), f = pos.clone().multiplyScalar(-1).normalize(), r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, f);
    const U = this.holeMat.uniforms; U.uCam.value.copy(pos); U.uFwd.value.copy(f); U.uRight.value.copy(r); U.uUp.value.copy(u); U.uRes.value.set(this.canvas.width, this.canvas.height); U.uOff.value.set(2 * this.cx - 1, 1 - 2 * this.cy); U.uTime.value = this.clock * 5; U.uDisk.value = this.disk ? 1 : 0; U.uSteps.value = q.steps;
    this.renderer.render(this.flat, this.flatCam);
  }
  private bind() {
    const c = this.canvas, on = <K extends keyof HTMLElementEventMap>(n: K, f: (e: HTMLElementEventMap[K]) => void) => { c.addEventListener(n, f, { passive: false }); this.offs.push(() => c.removeEventListener(n, f)); };
    const gap = () => { const [a, b] = [...this.pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    on('contextmenu', (e) => e.preventDefault());
    on('pointerdown', (e) => { try { c.setPointerCapture(e.pointerId); } catch { /* gia' rilasciato */ } this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.pointers.size === 2) this.pinch = gap(); });
    on('pointermove', (e) => { const p = this.pointers.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (this.pointers.size === 1) this.nudge(dx * 0.006, dy * 0.006); else if (this.pointers.size === 2) { const g = gap(); if (g > 0 && this.pinch > 0) this.zoom(this.pinch / g); this.pinch = g; } });
    const end = (e: PointerEvent) => { this.pointers.delete(e.pointerId); }; on('pointerup', end); on('pointercancel', end);
    on('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaMode ? e.deltaY * 30 : e.deltaY, -120, 120) * 0.0016)); });
  }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); for (const f of this.offs) f(); for (const el of this.tagEls.values()) el.remove(); for (const o of [this.stars, this.dustDots, this.sky, this.ring]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } this.holeMat.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
