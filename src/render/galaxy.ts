import * as THREE from 'three';
import starsRaw from '../data/stelle.json';
import { KPC, MARKS, R0, SUN, build, eclToGal, eqToGal, type Cloud, type Mark } from '../engine/milkyway';
import { CLUSTERS, CLUSTER_MARKS, DWARFS, EXTRA_MARKS, GALAXIES, LOCAL, MAP_MARKS, NEIGHBORS, clusterDots, MAP_RINGS, buildGalaxy, galaxy, galaxyMarks, mapPlace, miniature } from '../engine/galaxies';
import { RAD, fromRaDec, type Vec3 } from '../engine/math';
import { HOLE_FRAGMENT } from './hole';

const FOV = 45, MIN = 30, MAX = 420000;
/** Da galattico a scena: y in alto e' il polo nord galattico. */
const T = (v: Vec3, k = 1): [number, number, number] => [v[0] * k, v[2] * k, -v[1] * k];
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), ease = (t: number) => t * t * (3 - 2 * t);
interface Pose { target: Vec3; yaw: number; pitch: number; dist: number; mix: number }
export type ViewName = 'sole' | 'insieme' | 'alto' | 'taglio' | 'centro' | 'terra' | 'locale';
export type Mode = 'via' | 'galassia' | 'mappa' | 'buco';
const O: Vec3 = [0, 0, 0];
/** Viste della mappa: tutte le galassie, oppure il Gruppo Locale. */
const MAP_VIEWS: Partial<Record<ViewName, Pose>> = { insieme: { target: O, yaw: 215 * RAD, pitch: 38 * RAD, dist: 2.3e8, mix: 1 }, alto: { target: O, yaw: 180 * RAD, pitch: 89 * RAD, dist: 2.5e8, mix: 1 }, locale: { target: O, yaw: 250 * RAD, pitch: 30 * RAD, dist: 1.1e7, mix: 1 } };
const VIEWS: Partial<Record<ViewName, Pose>> = {
  insieme: { target: [0, 0, 0], yaw: 200 * RAD, pitch: 48 * RAD, dist: 100000, mix: 1 }, alto: { target: [0, 0, 0], yaw: 180 * RAD, pitch: 89 * RAD, dist: 135000, mix: 1 },
  taglio: { target: [0, 0, 0], yaw: 262 * RAD, pitch: 2.5 * RAD, dist: 120000, mix: 1 }, centro: { target: [0, 0, 0], yaw: 205 * RAD, pitch: 42 * RAD, dist: 30000, mix: 1 }, sole: { target: SUN, yaw: 180 * RAD, pitch: 42 * RAD, dist: 24000, mix: 1 }
};
/** Qualita' della simulazione del buco nero: quota dei punti dello schermo e passi per raggio di luce. */
const LEVELS = [{ ratio: 0.4, steps: 100 }, { ratio: 0.55, steps: 130 }, { ratio: 0.75, steps: 170 }, { ratio: 1, steps: 220 }];

const POINT_VERT = /* glsl */`
attribute float size; attribute vec4 tint; uniform float pxk, cap, gain, mag; varying vec4 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; float s = size * mag * pxk / max(-mv.z, 1e-3), a = tint.a * gain;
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
  mode: Mode = 'via'; /** galassia mostrata nel modo 'galassia' */ galaxy = GALAXIES[0].id; names = true; orbit = true; dust = true; disk = true; /** sulla mappa: le altre galassie del catalogo e gli ammassi */ others = true; clusters = true; notice = ''; onSolar: (() => void) | null = null;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1e7);
  private stars: THREE.Points; private dustDots: THREE.Points; private gal: { id: string; stars: THREE.Points; dust: THREE.Points } | null = null; private map: { group: THREE.Group; minis: THREE.Points[]; lines: THREE.LineSegments; others: THREE.Points[]; clusters: THREE.Points } | null = null; private poses: Partial<Record<Mode, Pose>> = {}; private sky: THREE.Points; private ring: THREE.LineLoop; private flat = new THREE.Scene(); private flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private holeMat: THREE.ShaderMaterial;
  private pose: Pose; private up0: Vec3 = [0, 0, 1]; private fly: { t: number; T: number; a: Pose; b: Pose } | null = null;
  /** camera attorno al buco nero: angoli e distanza in raggi dell'orizzonte */ private hyaw = 0.6; private hpitch = 0.2; hdist = 26;
  private w = 1; private h = 1; private cx = 0.5; private cy = 0.5; private gx = 0.5; private gy = 0.5; private free = { l: 0, t: 0, r: 1e5, b: 1e5 }; private raf = 0; private last = 0; private dead = false; private clock = 0;
  private level = 2; private slow = 0; private quick = 0; private ratio = 0;
  private pointers = new Map<number, { x: number; y: number }>(); private pinch = 0; private push = 0; private edgeAt = 0; private edgeLast = 0; private offs: (() => void)[] = []; private tagEls = new Map<string, HTMLButtonElement>();
  private subs = new Set<() => void>(); private version = 0; private lastTick = 0;

  constructor(private canvas: HTMLCanvasElement, private tags: HTMLElement, entry: Vec3 | null) {
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.setClearColor('#05060a');
    const model = build();
    this.stars = this.cloud(model.stars, false); this.dustDots = this.cloud(model.dust, true); this.scene.add(this.stars, this.dustDots);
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
    } else this.pose = { ...VIEWS.insieme! };
    this.bind(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }
  /** Nube di punti pronta da disegnare: stelle (luce che si somma) oppure polvere (luce che si attenua). */
  private cloud(c: Cloud, dark: boolean) {
    const pos = new Float32Array(c.n * 3), tint = new Float32Array(c.n * 4), size = new Float32Array(c.n);
    for (let i = 0; i < c.n; i++) { const d = c.data.subarray(i * 7, i * 7 + 7); pos.set(T([d[0], d[1], d[2]], KPC), i * 3); tint.set([d[3], d[4], d[5], d[6]], i * 4); size[i] = c.size[i] * KPC; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 4)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const m = new THREE.ShaderMaterial({ vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, uniforms: { pxk: { value: 1 }, cap: { value: 200 }, gain: { value: 1 }, dark: { value: dark ? 1 : 0 }, mag: { value: 1 } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: dark ? THREE.ZeroFactor : THREE.OneFactor, blendDst: dark ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = dark ? 2 : 1; return p;
  }
  private drop(o: THREE.Object3D & { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }) { o.removeFromParent(); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
  /** Mostra una delle galassie: il modello si costruisce al momento, quello precedente si libera. */
  show(id: string) {
    const g = galaxy(id); if (!g) return;
    const fresh = this.gal?.id !== id; if (fresh) { if (this.gal) { this.drop(this.gal.stars); this.drop(this.gal.dust); } const m = buildGalaxy(g); this.gal = { id, stars: this.cloud(m.stars, false), dust: this.cloud(m.dust, true) }; this.scene.add(this.gal.stars, this.gal.dust); }
    this.galaxy = id; this.setMode('galassia'); if (fresh) { this.fly = null; this.pose = { ...this.galaxyViews().terra! }; this.emit(); }
  }
  /** Viste di una galassia: come appare dalla Terra (con la sua inclinazione), dall'alto, di taglio. */
  private galaxyViews(): Partial<Record<ViewName, Pose>> { const g = galaxy(this.galaxy), d = g.span * KPC * 2.05 * this.fitK; return { terra: { target: O, yaw: 250 * RAD, pitch: (g.tilt === null ? 52 : Math.max(2.5, 90 - g.tilt)) * RAD, dist: d, mix: 1 }, alto: { target: O, yaw: 270 * RAD, pitch: 89 * RAD, dist: d, mix: 1 }, taglio: { target: O, yaw: 270 * RAD, pitch: 2.5 * RAD, dist: d, mix: 1 } }; }
  /** Su una zona libera stretta (telefono in verticale) la vista si allontana quanto basta per far stare tutto. */
  private get fitK() { return clamp((0.85 * this.h) / Math.max(1, Math.min(this.free.r - this.free.l, this.free.b - this.free.t, this.w, this.h)), 1, 4); }
  private mapViews(): Partial<Record<ViewName, Pose>> { const k = this.fitK, o: Partial<Record<ViewName, Pose>> = {}; for (const [n, v] of Object.entries(MAP_VIEWS)) o[n as ViewName] = { ...v, dist: v.dist * k }; return o; }
  private views() { return this.mode === 'galassia' ? this.galaxyViews() : this.mode === 'mappa' ? this.mapViews() : VIEWS; }
  /** La mappa: modelli in piccolo di tutte le galassie, al loro posto, con cerchi e aste di riferimento. */
  private buildMap() {
    const group = new THREE.Group(), minis: THREE.Points[] = [], seg: number[] = [];
    for (const g of [null, ...GALAXIES]) { const c = miniature(g), at = g ? mapPlace(g) : O; for (const [k, dark] of [[c.stars, false], [c.dust, true]] as const) { const p = this.cloud(k, dark); p.position.set(...T(at)); p.userData.dark = dark; p.userData.near = !g || g.dist < LOCAL; minis.push(p); group.add(p); } if (g) seg.push(...T(at), ...T([at[0], at[1], 0])); }
    for (const R of MAP_RINGS) for (let i = 0; i < 180; i++) { const a = (i / 180) * 2 * Math.PI, b = ((i + 1) / 180) * 2 * Math.PI; seg.push(...T([Math.cos(a) * R * 1e6, Math.sin(a) * R * 1e6, 0]), ...T([Math.cos(b) * R * 1e6, Math.sin(b) * R * 1e6, 0])); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3)); const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#6f8fd6', transparent: true, opacity: 0.5, depthTest: false })); lines.frustumCulled = false; lines.renderOrder = 0; group.add(lines);
    // le altre galassie: punti di grandezza fissa sullo schermo, uno per galassia del catalogo
    const dots = (pts: Vec3[], color: string, size: number, opacity: number) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => T(p)), 3)); const o = new THREE.Points(g, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, opacity, depthTest: false })); o.frustumCulled = false; o.renderOrder = 3; group.add(o); return o; };
    const others = [dots(DWARFS.map((d) => d.at), '#9fc4ff', 2.6, 0.85), dots(NEIGHBORS.map((n) => n.at), '#ffe2a8', 5.5, 0.95)], clusters = dots(CLUSTERS.flatMap(clusterDots), '#ffb27a', 2.4, 0.6);
    this.scene.add(group); this.map = { group, minis, lines, others, clusters };
  }
  /** Sulla mappa le galassie sono ingrandite, altrimenti sarebbero punti: di quante volte, alla distanza di vista attuale. */
  get mag() { return clamp(this.pose.dist / 1.2e6, 3, 110); }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private emit() { this.version++; for (const f of this.subs) f(); }
  private say(s: string) { this.notice = s; this.emit(); }
  get dist() { return this.pose.dist; }
  /** Vero se la vista e' ferma sul Sole e abbastanza vicina da tornare nel sistema solare. */
  private get onSun() { const t = this.pose.target; return Math.hypot(t[0] - SUN[0], t[1] - SUN[1], t[2] - SUN[2]) < 1e-6; }
  get nearSun() { return this.mode === 'via' && this.onSun && this.pose.dist < 400; }
  get quality() { return this.level; }
  get moving() { return !!this.fly; }

  resize(w: number, h: number) { this.w = Math.max(1, w); this.h = Math.max(1, h); this.ratio = 0; }
  /** Zona della tela libera dai pannelli, in punti: la vista si centra li' e i nomi non ne escono. */
  setFree(l: number, t: number, r: number, b: number) { this.free = { l, t, r, b }; this.gx = (l + r) / 2 / this.w; this.gy = (t + b) / 2 / this.h; }
  look(v: ViewName) { const b = this.views()[v]; if (!b) return; let dy = (b.yaw - this.pose.yaw) % (2 * Math.PI); if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI; this.fly = { t: 0, T: 2.4, a: { ...this.pose }, b: { ...b, yaw: this.pose.yaw + dy } }; this.emit(); }
  setMode(m: Mode) {
    if (m === 'galassia' && this.gal?.id !== this.galaxy) return this.show(this.galaxy); if (m === 'mappa' && !this.map) this.buildMap();
    if (this.mode !== 'buco') this.poses[this.mode] = this.fly ? { ...this.fly.b } : { ...this.pose }; this.fly = null; this.mode = m; this.ratio = 0;
    if (m !== 'buco') this.pose = this.poses[m] ?? { ...(m === 'via' ? VIEWS.insieme! : m === 'mappa' ? this.mapViews().insieme! : this.galaxyViews().terra!) };
    this.emit();
  }
  /** Centra la mappa su un punto (in kpc) e si avvicina. */
  focus(at: Vec3) { if (this.mode !== 'mappa') this.setMode('mappa'); this.fly = { t: 0, T: 2, a: { ...this.pose }, b: { ...this.pose, target: at, dist: clamp(Math.hypot(...at) * KPC * 0.9, 2.5e6, 4e7) } }; this.emit(); }
  /** Torna a guardare la Via Lattea al centro. */
  private pick(go: string, at: Vec3) { if (go === '@') return this.focus(at); if (go === 'via') { this.setMode('via'); this.look('insieme'); } else this.show(go); }
  private get limits(): [number, number] { return this.mode === 'mappa' ? [4e5, 1.2e9] : this.mode === 'galassia' ? [1500, galaxy(this.galaxy).span * KPC * 14] : [MIN, MAX]; }
  set(o: Partial<Pick<GalaxyView, 'names' | 'orbit' | 'dust' | 'disk' | 'others' | 'clusters'>>) { Object.assign(this, o); this.emit(); }
  zoom(f: number) {
    if (this.mode === 'buco') { this.hdist = clamp(this.hdist * f, 5, 90); return; }
    this.fly = null; const p = this.pose;
    if (this.mode === 'via' && f < 1 && p.dist <= MIN * 1.001 && this.onSun) {
      const now = performance.now(); if (!this.edgeAt || now - this.edgeLast > 4000) { this.edgeAt = now; this.push = 0; this.say('Continua ad avvicinarti per entrare nel sistema solare'); } this.edgeLast = now;
      if (now - this.edgeAt > 600) { this.push -= Math.log(f); if (this.push > 0.5) { this.push = 0; this.edgeAt = 0; this.onSolar?.(); } } return;
    }
    this.push = 0; this.edgeAt = 0; p.dist = clamp(p.dist * f, ...this.limits);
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
    const cam = this.camera; cam.near = Math.max(0.5, p.dist * 1e-3); cam.far = Math.max(1e7, p.dist * 40); cam.position.set(...T(eye)); cam.up.set(...T(up)).normalize(); cam.lookAt(...T(p.target, KPC)); cam.setViewOffset(this.w, this.h, (0.5 - this.cx) * this.w, (0.5 - this.cy) * this.h, this.w, this.h); cam.updateMatrixWorld();
    const pxk = (this.h * dpr) / 2 / Math.tan((FOV / 2) * RAD), away = Math.hypot(eye[0] - SUN[0] * KPC, eye[1] - SUN[1] * KPC, eye[2] - SUN[2] * KPC);
    const via = this.mode === 'via', one = this.mode === 'galassia', all = this.mode === 'mappa', U = (o: THREE.Points) => (o.material as THREE.ShaderMaterial).uniforms;
    // da lontano i punti si sovrappongono di piu': la luminosita' si abbassa un poco
    const set = (o: THREE.Points, gain: number, mag = 1) => { const u = U(o); u.pxk.value = pxk; u.cap.value = 230 * dpr; u.gain.value = gain; u.mag.value = mag; };
    this.stars.visible = via; this.dustDots.visible = via && this.dust; set(this.stars, 1.15 - 0.3 * clamp(Math.log10(p.dist / 20000), 0, 1)); set(this.dustDots, 1);
    if (this.gal) { const ref = 20000 * Math.max(0.5, galaxy(this.gal.id).span / 16); this.gal.stars.visible = one; this.gal.dust.visible = one && this.dust; set(this.gal.stars, 1.4 - 0.3 * clamp(Math.log10(p.dist / ref), 0, 1)); set(this.gal.dust, 1); }
    if (this.map) { this.map.group.visible = all; for (const o of this.map.others) o.visible = this.others; this.map.clusters.visible = this.clusters; const k = this.mag; for (const o of this.map.minis) { const q = o.userData.near ? Math.min(k, 11) : k; o.scale.setScalar(q); o.visible = !o.userData.dark || this.dust; set(o, o.userData.dark ? 1.6 : 7, q * 1.9); } }
    const su = (this.sky.material as THREE.ShaderMaterial).uniforms; su.dpr.value = dpr; su.fade.value = via ? clamp(1 - (away - 500) / 3500, 0, 1) : 0; this.sky.visible = su.fade.value > 0.01; this.sky.position.copy(cam.position);
    this.ring.visible = via && this.orbit && p.dist > 1500; this.renderer.render(this.scene, cam); this.label();
  }
  private label() {
    const p = this.pose, boxes: [number, number, number, number][] = [], seen = new Set<string>(), v = new THREE.Vector3();
    const marks: Mark[] = this.mode === 'mappa' ? [...MAP_MARKS, ...(this.clusters ? CLUSTER_MARKS : []), ...(this.others ? EXTRA_MARKS : [])] : this.mode === 'galassia' ? galaxyMarks(galaxy(this.galaxy)) : MARKS;
    for (const m of [...marks].sort((a, b) => a.rank - b.rank)) {
      if (p.dist < m.from || p.dist > m.to || (!this.names && m.rank > 1)) continue; v.set(...T(m.at, KPC)).project(this.camera); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      const x = ((v.x + 1) / 2) * this.w, y = ((1 - v.y) / 2) * this.h, dot = m.rank < 2, wide = m.name.length * 7.2 + (dot ? 22 : 8), bx = dot ? x - 7 : x - wide / 2, by = m.below ? y + 10 : y - 10; if (bx < this.free.l || bx + wide > this.free.r || by < this.free.t || by + 20 > this.free.b) continue; if (boxes.some((b) => bx < b[0] + b[2] && bx + wide > b[0] && by < b[1] + b[3] && by + 20 > b[1])) continue; boxes.push([bx, by, wide, 20]);
      let el = this.tagEls.get(m.id); if (!el) { el = document.createElement('button'); el.type = 'button'; el.tabIndex = -1; el.className = `tag gal${dot ? ' qui' : ''}${m.id === 'sole' ? ' sole' : ''}${m.go ? ' vai' : ''}`; el.textContent = m.name; if (m.id === 'sole') el.onclick = () => this.look('sole'); if (m.id === 'centro') el.onclick = () => this.look('centro'); const go = m.go; if (go) el.onclick = () => this.pick(go, m.at); this.tags.append(el); this.tagEls.set(m.id, el); }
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
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); for (const f of this.offs) f(); for (const el of this.tagEls.values()) el.remove(); for (const o of [this.stars, this.dustDots, this.sky, this.ring, ...(this.gal ? [this.gal.stars, this.gal.dust] : []), ...(this.map ? [...this.map.minis, this.map.lines, ...this.map.others, this.map.clusters] : [])]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } this.holeMat.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
