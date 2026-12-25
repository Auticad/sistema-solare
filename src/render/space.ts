import * as THREE from 'three';
import { SOURCES, choose, onBody } from '../engine/tiles';
import { places, type Spot } from '../data/luoghi';
import { Surface } from './surface';
import { Relief } from './relief';
import { HEIGHTS } from '../engine/heights';
import starsRaw from '../data/stelle.json';
import { ASTEROIDS, APPROACHES, Cloud, DWARFS, asteroidConic, asteroidPosition, classOf, flyby, guessDiameter, type Asteroid } from '../engine/asteroids';
import { COMETS, cometDays, cometMagnitude, cometPoint, cometPosition, reach, universal, type Comet } from '../engine/comets';
import { AU, J2000, RAD, TAU, add, cross, dot, eccentric, eqToEcl, fromRaDec, len, mul, sub, unit, type Vec3 } from '../engine/math';
import { MOONS, moonAxes, moonOffset, moonsOf, type Moon } from '../engine/moons';
import { PLANETS, SUN, bodyAxes, conicPoint, moonPosition, obliquity, planetConic, planetPosition, roughMoon, type Planet, type PlanetId, type Spin } from '../engine/planets';
import { PROBES, probeCruise, probeKnown, probeNear, type Probe } from '../engine/probes';
import { Stream, relativeVelocity, showerOf, zhr } from '../engine/showers';
import { GROUPS, Satellites, VALID_DAYS, satOffset, type Sat } from '../engine/satellites';
import { JD_MAX, JD_MIN, clampJd, tdb, toJd } from '../engine/time';
import type { Prefs } from '../storage';
import { craftFor, craftSize } from './craft';
import { ASTEROID_LOOK, ASTEROID_MAPS, DEFAULT_MOON, IMAGINED, MAPPED, MOON_LOOKS, PARTIAL, PLUTO, webp } from './looks';
import { nearestOnLine, type LineHit, type View } from './pick';
import { bodyMaterial, dotsMaterial, haloMaterial, ringMaterial, starsMaterial } from './shaders';

/** Secondi simulati per ogni secondo reale. */
export const SPEEDS: [number, string][] = [[1, 'tempo reale'], [60, '1 minuto al secondo'], [600, '10 minuti al secondo'], [3600, '1 ora al secondo'], [21600, '6 ore al secondo'], [86400, '1 giorno al secondo'], [604800, '1 settimana al secondo'], [2592000, '1 mese al secondo'], [31557600, '1 anno al secondo']];
const RINGS: Partial<Record<PlanetId, [number, number][]>> = { // raggio in km, opacita'
  jupiter: [[122500, 0.1], [125500, 0.14], [129000, 0.22]],
  uranus: [[41837, 0.18], [42234, 0.18], [42570, 0.18], [44718, 0.25], [45661, 0.25], [47175, 0.2], [47627, 0.22], [48300, 0.22], [51149, 0.6]],
  neptune: [[41900, 0.08], [53200, 0.16], [62932, 0.24]]
};
const SATURN_RING: [number, number] = [68300, 140750];
const NEAR = 2.2; /** in raggi: sotto questa distanza la vista segue il suolo */
const FOV = 45, MAXN = 2 + PLANETS.length + MOONS.length + COMETS.length + ASTEROIDS.length + PROBES.length + 400;
/** Tratto di traiettoria disegnato per ogni cometa, in giorni prima e dopo la data. */
const ARC = 240;
/** Orbite interne: giorni di rotta mostrati prima e dopo la data per le sonde che girano attorno al Sole. */
const LAP = 170;
const ORBIT_N = 256, MOON_N = 128, TAILS = 90, RAYS = 7;
const T3 = (v: Vec3, k = 1): [number, number, number] => [v[0] * k, v[2] * k, -v[1] * k];
const smooth = (u: number) => u * u * (3 - 2 * u), clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const REGULAR_SPAN = new Map<PlanetId, number>(PLANETS.map((p) => [p.id, Math.max(0, ...moonsOf(p.id).filter((m) => m.regular).map((m) => m.a))]));

export type Kind = 'sole' | 'pianeta' | 'luna' | 'satellite' | 'cometa' | 'asteroide' | 'sonda';
interface Body { id: string; kind: Kind; name: string; color: THREE.Color; radius: number; planet?: Planet; moon?: Moon; sat?: Sat; comet?: Comet; ast?: Asteroid; probe?: Probe; index: number }
interface Mark { b: Body; x: number; y: number; px: number; dist: number; prio: number; name: boolean }
/** Tratto di linea che appartiene a un corpo: vertici, centro attorno a cui gira e tempo (TDB) in cui il corpo passa per ogni punto. */
interface Span { b: Body; host: PlanetId | null; from: number; to: number; when: (s: number) => number }
/** Cio' che sta sotto il puntatore: un corpo oppure un punto della sua traiettoria. */
interface Hit { b: Body; line: THREE.LineSegments | null; host: PlanetId | null; /** posizione rispetto al centro, in km reali */ rel: Vec3; t: number; pinned: boolean }
export interface TipData { id: string | null; name: string; type: string; rows: [string, string][]; pinned: boolean; point: boolean; jump: boolean }

const num = (v: number, d = 0) => v.toLocaleString('it-IT', { maximumFractionDigits: d, minimumFractionDigits: d });
const km = (v: number) => (v >= 1e9 ? `${num(v / 1e9, 2)} miliardi di km` : v >= 1e6 ? `${num(v / 1e6, 2)} milioni di km` : `${num(v)} km`), au = (v: number) => `${num(v / AU, 3)} au`;
const days = (d: number) => (d > 1000 ? `${num(d / 365.25, 1)} anni` : d >= 2 ? `${num(d, 2)} giorni` : d * 24 >= 2 ? `${num(d * 24, 1)} ore` : `${num(d * 1440, 1)} minuti`);
const light = (v: number) => { const s = v / 299792.458; return s > 5400 ? `${num(s / 3600, 1)} ore` : s > 90 ? `${num(s / 60, 1)} minuti` : `${num(s, 1)} secondi`; };
/** Da indice lungo una linea fatta con trail() al parametro u, da -1 a 1. */
const along = (first: number, N: number) => (s: number) => { const v = ((first + s) / N) * 2 - 1; return v * Math.abs(v); };

interface Fly { t: number; ta: number; tb: number; d0: number; dm: number; d1: number; pan: Vec3; yaw0: number; yaw1: number; pitch0: number; pitch1: number; tilt0: number; tilt1: number; spot?: { lat: number; lon: number } }

export class Space {
  jd = toJd(Date.now()); playing = true; reverse = false; speed = 5; focus = 'sun'; prefs: Prefs;
  sats = new Satellites(); bodies = new Map<string, Body>(); notice = '';
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(FOV, 1, 1e-4, 1e12);
  private yaw = -1.15; private pitch = 0.62; private dist = 9 * AU; private fly: Fly | null = null; private spinV = { x: 0, y: 0 };
  private w = 1; private h = 1; /** centro e misure della zona non coperta dai pannelli */ private free = { x: 0.5, y: 0.5, w: 1, h: 1 }; private left = 0; private cx = 0.5; private cy = 0.5; private last = 0; private raf = 0; private dead = false;
  private planetPos = new Map<string, Vec3>(); private off = new Map<string, Vec3 | null>(); private cometPos = new Map<string, Vec3>(); private astPos = new Map<string, Vec3>(); private inside = new Set<string>();
  private cam: Vec3 = [0, 0, 0]; private right: Vec3 = [1, 0, 0]; private up: Vec3 = [0, 0, 1]; private fwd: Vec3 = [0, 1, 0]; private pxk = 1;
  private meshes = new Map<string, { mesh: THREE.Mesh; axis: THREE.LineSegments; extra: THREE.Object3D[]; spinT: number }>();
  private crafts = new Map<string, THREE.Group>(); private textures = new Map<string, THREE.Texture>();
  private dots!: THREE.Points; private order: Body[] = []; private marks: Mark[] = [];
  private planetLines!: THREE.LineSegments; private focusLine!: THREE.LineSegments; private satLines!: THREE.LineSegments; private lunaLine!: THREE.LineSegments; private tails!: THREE.LineSegments;
  private moonLines = new Map<PlanetId, { regular: THREE.LineSegments; minor: THREE.LineSegments; at: number }>();
  private cometLines: THREE.LineSegments | null = null; private cometsAt = NaN; private cometsMode = ''; private cometT = NaN;
  private cloud = new Cloud(); private cloudDots!: THREE.Points; private stream: Stream | null = null; private streamDots!: THREE.Points; private streamLine!: THREE.LineSegments; private streaks!: THREE.LineSegments; private seeds = new Float64Array(0); private streakV: { at: number; id: string; v: Vec3 } | null = null;
  private paths = new Map<string, { t: Float64Array; at: Float64Array }>(); private probeLines!: THREE.LineSegments; private nearLines!: THREE.LineSegments; private probesAt = NaN;
  /** Nomi sullo schermo: con il dito il browser sposterebbe il tocco sul nome piu' vicino, quindi li riconosce la scena. */ private nameBoxes: [number, number, number, number, string][] = [];
  /** Fermo mentre e' aperta una vista a tutto schermo. */ hold = false;
  private glow!: THREE.Sprite; private stars!: THREE.Points; private geos: THREE.BufferGeometry[] = []; private lumps: THREE.BufferGeometry[] = []; private axisGeo!: THREE.BufferGeometry;
  private labels = new Map<string, HTMLButtonElement>(); private subs = new Set<() => void>(); private version = 0; private lastTick = 0; private backSpeed: number | null = null;

  /** Punto del suolo sotto la camera, quando la vista e' agganciata alla superficie. */ private ground: { id: string; lat: number; lon: number } | null = null; private roll = 0; private surfaces = new Map<string, Surface>(); private spotTags = new Map<string, HTMLButtonElement>(); /** luce uniforme sulla superficie vista da vicino */ full = false; /** inclinazione della vista e direzione in alto nello schermo, in gradi */ tilt = 0; heading = 0; /** quante volte e' ingrandito il rilievo */ boost = 1;
  private relief: { id: string; r: Relief } | null = null; private slant = 0; private stepDt = 0.016;
  private hoverLine!: THREE.LineSegments; private pointer: { x: number; y: number } | null = null; /** corpo di cui il mouse indica il nome */ private named: string | null = null; private hit: Hit | null = null; private lookAt = 0; private lookX = NaN; private tipSubs = new Set<() => void>(); private tipVersion = 0; private tipAt = 0; private first = 0; private big: { rel: Vec3; d: number; r: number; id: string }[] = [];
  /** Riquadro con i dati del punto: la scena ne aggiorna la posizione a ogni fotogramma. */ tipBox: HTMLElement | null = null;

  constructor(private canvas: HTMLCanvasElement, private labelBox: HTMLElement, prefs: Prefs) {
    this.prefs = prefs; THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.setClearColor('#05060a');
    this.camera.up.set(0, 1, 0);
    this.buildBodies(); this.buildScene(); this.bindInput();
    this.compute(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  getVersion = () => this.version;
  private emit() { this.version++; for (const f of this.subs) f(); }
  subscribeTip = (f: () => void) => { this.tipSubs.add(f); return () => { this.tipSubs.delete(f); }; };
  getTipVersion = () => this.tipVersion;
  private emitTip() { this.tipVersion++; this.tipAt = performance.now(); for (const f of this.tipSubs) f(); }
  dispose() { this.dead = true; this.relief?.r.dispose(); for (const s of this.surfaces.values()) s.dispose(); cancelAnimationFrame(this.raf); this.renderer.dispose(); this.labelBox.replaceChildren(); this.unbind(); }

  // ---------- catalogo ----------
  private buildBodies() {
    const put = (b: Omit<Body, 'index' | 'color'> & { color: string }) => { const v = { ...b, color: new THREE.Color(b.color), index: this.order.length }; this.order.push(v); this.bodies.set(b.id, v); };
    this.order = []; this.bodies.clear();
    put({ id: 'sun', kind: 'sole', name: 'Sole', color: '#ffd873', radius: SUN.radius });
    for (const p of PLANETS) put({ id: p.id, kind: 'pianeta', name: p.name, color: p.color, radius: p.radius, planet: p });
    for (const m of MOONS) put({ id: `m:${m.id}`, kind: 'luna', name: m.name, color: MOON_LOOKS[m.id]?.c2 ?? (m.id === 301 ? '#d8d6d2' : '#a7a39c'), radius: m.radius ?? 2, moon: m });
    for (const a of ASTEROIDS) put({ id: a.id, kind: 'asteroide', name: a.name, color: a.cls === 'TNO' || a.cls === 'CEN' ? '#b9b2ff' : a.cls === 'TJN' ? '#9cc3ea' : ['MBA', 'IMB', 'OMB'].includes(a.cls) ? '#e2cd9c' : '#ff9d6b', radius: (a.diameter ?? (guessDiameter(a.H)[0] + guessDiameter(a.H)[1]) / 2) / 2, ast: a });
    for (const c of COMETS) put({ id: c.id, kind: 'cometa', name: c.name, color: '#8fe6d2', radius: 2, comet: c });
    for (const p of PROBES) put({ id: p.id, kind: 'sonda', name: p.name, color: '#c9f27a', radius: craftSize(p.id), probe: p });
    for (const s of this.sats.list) put({ id: s.id, kind: 'satellite', name: s.name, color: s.star ? '#fbdc4c' : s.group === 'gps' || s.group === 'galileo' ? '#f0a26b' : '#ff8f7a', radius: craftSize(s.id), sat: s });
  }
  private tex(name: string): THREE.Texture {
    let t = this.textures.get(name);
    if (!t) { t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/${webp(name)}`); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; this.textures.set(name, t); }
    return t;
  }

  // ---------- scena ----------
  private lines(n: number): THREE.LineSegments {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); l.frustumCulled = false; this.scene.add(l); return l;
  }
  private buildScene() {
    this.geos = [new THREE.SphereGeometry(1, 256, 128), new THREE.SphereGeometry(1, 64, 40)];
    for (let k = 0; k < 6; k++) { // sagome irregolari per le lune piccole
      const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position as THREE.BufferAttribute, s = (n: number) => Math.sin(k * 12.9898 + n * 78.233) * 1.7;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + 0.13 * Math.sin(2.1 * x + s(1)) * Math.cos(1.7 * y + s(2)) + 0.09 * Math.sin(3.7 * z + s(3) + 2 * x) + 0.05 * Math.sin(7 * y + 5 * x + s(4)); p.setXYZ(i, x * r * 1.18, y * r * 0.9, z * r * 0.94); }
      g.computeVertexNormals(); this.lumps.push(g);
    }
    // asse: meta' nord gialla, meta' sud grigia; piu' l'equatore
    const v: number[] = [0, 0, 0, 0, 1.7, 0, 0, 0, 0, 0, -1.7, 0], c: number[] = [1, 0.86, 0.3, 1, 1, 0.86, 0.3, 1, 0.62, 0.66, 0.75, 1, 0.62, 0.66, 0.75, 1];
    for (let k = 0; k < 128; k++) for (const j of [k, k + 1]) { const a = (j / 128) * TAU; v.push(Math.cos(a) * 1.004, 0, Math.sin(a) * 1.004); c.push(0.62, 0.66, 0.75, 0.45); }
    this.axisGeo = new THREE.BufferGeometry(); this.axisGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); this.axisGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 4));

    // stelle vere fino alla magnitudine 6, con il colore ricavato dall'indice B-V
    const n = starsRaw.length / 4, pos = new Float32Array(n * 3), tint = new Float32Array(n * 3), size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const [ra, de, mag, bv] = starsRaw.slice(i * 4, i * 4 + 4); pos.set(T3(eqToEcl(fromRaDec(ra, de)), 1e9), i * 3);
      const b = Math.min(1, 0.34 + 0.95 * 10 ** (-0.15 * (mag + 0.6))), k = clamp01((bv + 0.2) / 1.8); tint.set([b * (0.72 + 0.28 * Math.min(1, k * 2.4)), b * (0.82 + 0.1 * k), b * (1 - 0.42 * k)], i * 3); size[i] = 2 + 5 * 10 ** (-0.15 * (mag + 1));
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('tint', new THREE.BufferAttribute(tint, 3)); sg.setAttribute('size', new THREE.BufferAttribute(size, 1));
    this.stars = new THREE.Points(sg, starsMaterial()); this.stars.frustumCulled = false; this.stars.renderOrder = -10; this.scene.add(this.stars);

    this.planetLines = this.lines(PLANETS.length * ORBIT_N * 2); this.focusLine = this.lines(ORBIT_N * 2); this.lunaLine = this.lines(ORBIT_N * 2); this.satLines = this.lines(5 * MOON_N * 2);
    this.tails = this.lines(TAILS * RAYS * 2); (this.tails.material as THREE.LineBasicMaterial).blending = THREE.AdditiveBlending;
    for (const p of PLANETS) { if (p.id === 'mercury' || p.id === 'venus' || p.id === 'earth') continue; const l = moonsOf(p.id); this.moonLines.set(p.id, { regular: this.lines(l.filter((m) => m.regular).length * MOON_N * 2), minor: this.lines(Math.max(1, l.filter((m) => !m.regular).length) * MOON_N * 2), at: NaN }); }

    const dg = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['tint', 4], ['size', 1]] as const) dg.setAttribute(k, new THREE.BufferAttribute(new Float32Array(MAXN * s), s).setUsage(THREE.DynamicDrawUsage));
    this.dots = new THREE.Points(dg, dotsMaterial()); this.dots.frustumCulled = false; this.dots.renderOrder = 5; this.scene.add(this.dots);

    const points = (n: number, order: number) => {
      const g = new THREE.BufferGeometry(); for (const [k, z] of [['position', 3], ['tint', 4], ['size', 1]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * z), z).setUsage(k === 'position' ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage));
      const p = new THREE.Points(g, dotsMaterial()); p.frustumCulled = false; p.renderOrder = order; p.visible = false; this.scene.add(p); return p;
    };
    this.cloudDots = points(this.cloud.n, 3); const ct = this.cloudDots.geometry.attributes.tint.array as Float32Array, cs = this.cloudDots.geometry.attributes.size.array as Float32Array;
    for (let j = 0; j < this.cloud.n; j++) { const g = this.cloud.group[j]; ct.set([[0.85, 0.74, 0.52, 0.5], [0.56, 0.72, 0.9, 0.6], [1, 0.6, 0.4, 0.42], [0.7, 0.67, 0.95, 0.8]][g], j * 4); cs[j] = g === 3 ? 1.6 : 1.1; }
    this.streamDots = points(Stream.N, 4); const st = this.streamDots.geometry.attributes.tint.array as Float32Array, ss = this.streamDots.geometry.attributes.size.array as Float32Array;
    for (let j = 0; j < 9000; j++) { st.set([1, 0.93, 0.72, 0.34 + 0.4 * ((j * 7919) % 100) / 100], j * 4); ss[j] = 0.7 + ((j * 104729) % 100) / 90; }
    this.streamLine = this.lines(400); this.streaks = this.lines(1200); this.probeLines = this.lines(9000); this.nearLines = this.lines(3 * 160 * 2); this.hoverLine = this.lines(6000); this.hoverLine.renderOrder = 4; this.streaks.visible = false;

    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d')!, gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [o, a] of [[0, 1], [0.1, 0.62], [0.22, 0.26], [0.5, 0.07], [1, 0]]) gr.addColorStop(o, `rgba(255,${Math.round(214 + 30 * a)},${Math.round(140 + 90 * a)},${a})`);
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); this.glow.frustumCulled = false; this.scene.add(this.glow);
  }
  private meshFor(b: Body) {
    let m = this.meshes.get(b.id); if (m) return m;
    const id = b.id, extra: THREE.Object3D[] = []; let mat: THREE.ShaderMaterial, geo = this.geos[1];
    if (id === 'sun') { mat = bodyMaterial({ map: this.tex('sun.jpg'), star: true }); geo = this.geos[0]; }
    else if (b.planet) {
      geo = this.geos[0]; const rim: Record<string, string> = { venus: '#6b5a34', earth: '#3f78d8', mars: '#5a3424', jupiter: '#2c2621', saturn: '#2c2820', uranus: '#2a5d66', neptune: '#2a4ea8' };
      mat = id === 'pluto' ? bodyMaterial({ map: this.tex('lune/pluto.jpg'), rim: PLUTO.rim }) : bodyMaterial({ map: this.tex(`${id}.jpg`), rim: rim[id], ...(id === 'earth' ? { night: this.tex('earth_night.jpg'), clouds: this.tex('earth_clouds.jpg') } : {}), ...(id === 'saturn' ? { ring: this.tex('saturn_ring.png'), ringR: SATURN_RING } : {}) });
      if (id === 'earth' || id === 'venus') { const h = new THREE.Mesh(this.geos[1], haloMaterial(id === 'earth' ? '#5b9bff' : '#8a7442')); h.scale.setScalar(1.025); extra.push(h); }
      if (id === 'saturn') { const r = new THREE.Mesh(new THREE.RingGeometry(SATURN_RING[0], SATURN_RING[1], 256, 1).rotateX(-Math.PI / 2), ringMaterial(this.tex('saturn_ring.png'), SATURN_RING, b.radius)); r.renderOrder = 2; extra.push(r); }
      const thin = RINGS[id as PlanetId];
      if (thin) {
        const v: number[] = [], c: number[] = []; for (const [r, a] of thin) for (let k = 0; k < 256; k++) for (const j of [k, k + 1]) { const t = (j / 256) * TAU; v.push(Math.cos(t) * r, 0, Math.sin(t) * r); c.push(0.8, 0.78, 0.75, a); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4));
        extra.push(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })));
      }
    } else if (b.ast) {
      const f = ASTEROID_MAPS[b.ast.des]; mat = f ? bodyMaterial({ map: this.tex(`lune/${f}.jpg`) }) : bodyMaterial({ ...ASTEROID_LOOK(b.ast.cls), seed: (b.index % 97) * 0.31 }); if (b.radius < 180 && !f) geo = this.lumps[b.index % 6];
    } else {
      const n = b.moon!.id; mat = n === 301 ? bodyMaterial({ map: this.tex('moon.jpg') }) : MAPPED.has(n) ? bodyMaterial({ map: this.tex(`lune/${n}.jpg`), rim: MOON_LOOKS[n]?.rim }) : bodyMaterial({ ...DEFAULT_MOON[b.moon!.planet], ...MOON_LOOKS[n], seed: (n % 97) * 0.37 });
      if (b.radius < 150) geo = this.lumps[n % 6];
    }
    const mesh = new THREE.Mesh(geo, mat), axis = new THREE.LineSegments(this.axisGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true }));
    for (const o of [mesh, axis, ...extra]) { o.frustumCulled = false; o.matrixAutoUpdate = false; this.scene.add(o); }
    m = { mesh, axis, extra, spinT: NaN }; this.meshes.set(id, m); return m;
  }

  // ---------- posizioni ----------
  private rate() { return this.playing ? (this.reverse ? -1 : 1) * SPEEDS[this.speed][0] : 0; }
  /** Giri fatti in un fotogramma da un corpo con questo periodo: oltre un quinto di giro il moto non si leggerebbe piu'. */
  private blurred(period: number) { return Math.abs(this.rate()) / 86400 / 60 / period > 0.2; }
  private posOf(b: Body): Vec3 | null {
    if (b.kind === 'sole') return [0, 0, 0]; if (b.planet) return this.planetPos.get(b.id)!;
    if (b.ast) {
      let v = this.astPos.get(b.id); if (v) return v; const t = tdb(this.jd), f = flyby(b.ast.des, t); v = asteroidPosition(b.ast, t);
      if (f) { const near = add(this.planetPos.get('earth')!, mul(f.at, this.prefs.scale)); v = add(mul(v, 1 - f.weight), mul(near, f.weight)); }
      this.astPos.set(b.id, v); return v;
    }
    if (b.comet) return this.cometPos.get(b.id) ?? (this.computeComet(b.comet), this.cometPos.get(b.id)!);
    if (b.probe) {
      const p = b.probe, t = tdb(this.jd); if (!probeKnown(p, t)) return null; let v = this.astPos.get(b.id); if (v) return v; v = probeCruise(p, t); const n = probeNear(p, t);
      if (p.l2) v = add(this.planetPos.get('earth')!, v); else if (n) v = add(mul(v, 1 - n.weight), mul(add(this.planetPos.get(n.host)!, mul(n.at, this.prefs.scale)), n.weight));
      this.astPos.set(b.id, v); return v;
    }
    const o = this.offset(b); return o && add(this.planetPos.get(b.moon ? b.moon.planet : 'earth')!, mul(o, this.prefs.scale));
  }
  private offset(b: Body): Vec3 | null {
    let o = this.off.get(b.id); if (o === undefined) { o = b.moon ? moonOffset(b.moon, tdb(this.jd)) : satOffset(b.sat!, this.jd); this.off.set(b.id, o); } return o;
  }
  private computeComet(c: Comet) { this.cometPos.set(c.id, cometPoint(c, universal(c, tdb(this.jd) - c.tp))); }
  private compute() {
    const t = tdb(this.jd); this.off.clear(); this.astPos.clear();
    for (const p of PLANETS) this.planetPos.set(p.id, planetPosition(p, t));
    if (!(Math.abs(t - this.cometT) < 0.02)) { this.cometT = t; this.cometPos.clear(); if (this.prefs.comets !== 'no') for (const c of COMETS) this.computeComet(c); }
    else { const f = this.bodies.get(this.focus); if (f?.comet) this.computeComet(f.comet); }
  }

  // ---------- ciclo ----------
  private loop = (now: number) => {
    if (this.dead) return; this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.step(dt); if (!this.hold) this.draw();
    if (now - this.lastTick > 220) { this.lastTick = now; this.emit(); }
  };
  private step(dt: number) { this.stepDt = dt;
    const e = 1 - Math.exp(-dt * 7); this.cx += (this.free.x - this.cx) * e; this.cy += (this.free.y - this.cy) * e;
    if (this.playing) { const j = this.jd + (this.rate() * dt) / 86400; this.jd = clampJd(j); if (j !== this.jd) { this.playing = false; this.say(`Le orbite dei pianeti sono valide dal ${new Date(Date.UTC(1800, 0, 1)).getUTCFullYear()} al 2050`); } }
    this.compute(); if (this.ground && !this.fly) this.follow3d();
    if (this.fly) { this.fly.t += dt; if (this.fly.t >= this.fly.ta + this.fly.tb) { this.dist = this.fly.d1; this.yaw = this.fly.yaw1; this.pitch = this.fly.pitch1; this.tilt = this.fly.tilt1; const o = this.fly.spot; this.fly = null; this.anchor(); if (o && this.ground) { this.ground = { id: this.focus, ...o }; this.follow3d(); } this.emit(); } }
    else if (!this.pointers.size && (Math.abs(this.spinV.x) > 1e-4 || Math.abs(this.spinV.y) > 1e-4)) { this.rotate(this.spinV.x * dt, this.spinV.y * dt); const k = Math.exp(-dt * 5); this.spinV.x *= k; this.spinV.y *= k; }
  }
  /** Direzione dal centro del corpo scelto a un punto del suo suolo. */
  private toward(b: Body, lat: number, lon: number): Vec3 { const a = this.axesOf(b, tdb(this.jd)), v = onBody(lat, lon); return add(add(mul(a.x, v[0]), mul(a.y, v[1])), mul(a.z, v[2])); }
  private get camDir(): Vec3 { const c = Math.cos(this.pitch); return [c * Math.cos(this.yaw), c * Math.sin(this.yaw), Math.sin(this.pitch)]; }
  /** Vista da vicino di un corpo con la superficie dettagliata. */
  get close() { const b = this.bodies.get(this.focus)!; return !!SOURCES[b.id] && this.dist < NEAR * b.radius * this.prefs.scale; }
  /** Segna il punto del suolo sotto la camera, cosi' il corpo non scorre via mentre ruota. */
  private anchor() { if (!this.close) { this.ground = null; return; } const b = this.bodies.get(this.focus)!, a = this.axesOf(b, tdb(this.jd)), d = this.camDir; this.ground = { id: b.id, lat: Math.asin(Math.max(-1, Math.min(1, dot(d, a.z)))) / RAD, lon: Math.atan2(dot(d, a.y), dot(d, a.x)) / RAD }; }
  private follow3d() { const g = this.ground!, b = this.bodies.get(this.focus)!; if (g.id !== b.id || !this.close) { this.ground = null; return; } this.aim(this.toward(b, g.lat, g.lon)); }
  /** Altezza del suolo, in km, nella direzione data dal centro del corpo scelto. */
  private soil(d: Vec3) { const q = this.relief; if (!q || q.id !== this.focus || !q.r.ready) return 0; const a = this.axesOf(this.bodies.get(this.focus)!, tdb(this.jd)); return q.r.at(Math.asin(Math.max(-1, Math.min(1, dot(d, a.z)))) / RAD, Math.atan2(dot(d, a.y), dot(d, a.x)) / RAD); }
  private aim(d: Vec3) { this.pitch = Math.asin(Math.max(-1, Math.min(1, d[2]))); this.yaw += ((Math.atan2(d[1], d[0]) - this.yaw + Math.PI * 3) % TAU + TAU) % TAU - Math.PI; }
  private place() {
    const f = this.bodies.get(this.focus)!; let c = this.posOf(f); if (!c) c = this.planetPos.get('earth')!;
    if (this.fly) {
      const y = this.fly; if (y.spot) { const d = this.toward(f, y.spot.lat, y.spot.lon); y.pitch1 = Math.asin(Math.max(-1, Math.min(1, d[2]))); y.yaw1 = y.yaw0 + ((Math.atan2(d[1], d[0]) - y.yaw0 + Math.PI * 3) % TAU + TAU) % TAU - Math.PI; }
      const a = y.ta ? smooth(clamp01(y.t / y.ta)) : 1, b = smooth(clamp01((y.t - y.ta) / y.tb)), all = smooth(clamp01(y.t / (y.ta + y.tb)));
      this.dist = y.t < y.ta ? y.d0 * (y.dm / y.d0) ** a : y.dm * (y.d1 / y.dm) ** b;
      const frac = y.t < y.ta ? 1 : y.dm / y.d1 > 1.5 ? (this.dist - y.d1) / (y.dm - y.d1) : 1 - b;
      c = add(c, mul(y.pan, frac)); this.yaw = y.yaw0 + (y.yaw1 - y.yaw0) * all; this.pitch = y.pitch0 + (y.pitch1 - y.pitch0) * all; this.tilt = y.tilt0 + (y.tilt1 - y.tilt0) * all;
    }
    const c0 = c, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), d: Vec3 = [cp * cy, cp * sy, sp];
    this.cam = add(c, mul(d, this.dist)); this.fwd = mul(d, -1); this.right = [-sy, cy, 0]; this.up = cross(this.right, this.fwd); this.roll = 0;
    if (SOURCES[f.id]) { // avvicinandosi al suolo il nord del corpo si porta in alto
      const w = smooth(clamp01((NEAR - this.dist / (f.radius * this.prefs.scale)) / 0.8)); if (w > 0) { const z = this.axesOf(f, tdb(this.jd)).z; this.roll = w * Math.atan2(-dot(z, this.right), dot(z, this.up)); const c = Math.cos(this.roll), s = Math.sin(this.roll), R = this.right, U = this.up; this.right = add(mul(R, c), mul(U, s)); this.up = add(mul(U, c), mul(R, -s)); }
      this.slant = this.tilt * RAD * smooth(clamp01((1.95 - this.dist / (f.radius * this.prefs.scale)) / 0.5));
      if (this.slant > 1e-4 || this.heading) { // la camera gira attorno al punto del suolo che sta guardando
        const r = f.radius * this.prefs.scale, H = this.heading * RAD * w, c = Math.cos(H), s = Math.sin(H), F = add(mul(this.up, c), mul(this.right, s)); this.right = add(mul(this.right, c), mul(this.up, -s)); this.roll -= H;
        const e = this.soil(d) * this.boost * this.prefs.scale, a = this.slant, u = add(mul(d, Math.cos(a)), mul(F, -Math.sin(a))), pivot = add(c0, mul(d, r + e)); let eye = add(pivot, mul(u, this.dist - r)); const o = sub(eye, c0), D = len(o), low = r + this.soil(mul(o, 1 / D)) * this.boost * this.prefs.scale + 0.0012 * r; if (D < low) eye = add(c0, mul(o, low / D)); // mai sotto le montagne
        this.cam = eye; this.fwd = unit(sub(pivot, eye)); this.up = unit(cross(this.right, this.fwd)); this.right = cross(this.fwd, this.up);
      }
    } else this.slant = 0;
    this.camera.up.set(...T3(this.up)); this.camera.position.set(0, 0, 0); this.camera.setViewOffset(this.w, this.h, (0.5 - this.cx) * this.w, (0.5 - this.cy) * this.h, this.w, this.h); this.camera.lookAt(...T3(this.fwd)); this.camera.updateMatrixWorld(); this.pxk = this.h / 2 / Math.tan((FOV / 2) * RAD);
  }
  private project(rel: Vec3) { const z = dot(rel, this.fwd), k = this.pxk / Math.max(z, 1e-9); return { z, x: this.w * this.cx + dot(rel, this.right) * k, y: this.h * this.cy - dot(rel, this.up) * k }; }
  private viewDir(v: Vec3) { return new THREE.Vector3(...T3(v)).transformDirection(this.camera.matrixWorldInverse); }

  private draw() {
    this.place(); const P = this.prefs, k = P.scale, t = tdb(this.jd), pos = this.dots.geometry.attributes.position.array as Float32Array, tint = this.dots.geometry.attributes.tint.array as Float32Array, size = this.dots.geometry.attributes.size.array as Float32Array;
    let n = 0; this.marks = []; const used = new Set<string>(), craftUsed = new Set<string>();
    const dotAt = (b: Body, rel: Vec3, s: number, a: number) => { if (a <= 0.01) return; pos.set(T3(rel), n * 3); tint[n * 4] = b.color.r; tint[n * 4 + 1] = b.color.g; tint[n * 4 + 2] = b.color.b; tint[n * 4 + 3] = a; size[n++] = s; };
    const big: { rel: Vec3; d: number; r: number; id: string }[] = [];
    const handle = (b: Body, rel: Vec3, dotSize: number, alpha: number, prio: number, name: boolean) => {
      const d = len(rel), px = (b.radius * k * this.pxk) / d, q = this.project(rel), sel = b.id === this.focus, craft = b.sat || b.probe;
      if (px > (craft ? 1.5 : 0.7)) {
        if (craft) { this.showCraft(b, rel, craftUsed); if (px > 40) big.push({ rel, d, r: b.radius * k * 0.6, id: b.id }); } else { this.showBody(b, rel, t); used.add(b.id); if (b.radius > 100) big.push({ rel, d, r: b.radius * k, id: b.id }); }
      }
      dotAt(b, rel, dotSize + (sel ? 1.5 : 0), Math.min(alpha, clamp01(craft ? (7 - px) / 4 : (dotSize * 0.7 - px) / 2)));
      if (q.z > 0 && (alpha > 0.25 || px > 1) && q.x > -40 && q.x < this.w + 40 && q.y > -40 && q.y < this.h + 40) this.marks.push({ b, x: q.x, y: q.y, px, dist: d, prio: prio + (sel ? 1000 : 0), name: name || sel });
    };

    handle(this.bodies.get('sun')!, mul(this.cam, -1), 11, 1, 200, true);
    const systems = new Map<string, { rel: Vec3; d: number }>();
    for (const p of PLANETS) { const rel = sub(this.planetPos.get(p.id)!, this.cam); systems.set(p.id, { rel, d: len(rel) }); handle(this.bodies.get(p.id)!, rel, p.radius > 20000 ? 8 : 6.5, 1, 100 + p.radius / 1e4, true); }

    // lune: si vedono quando la loro orbita occupa abbastanza pixel
    const focusBody = this.bodies.get(this.focus)!, home = focusBody.planet?.id ?? focusBody.moon?.planet ?? (focusBody.sat ? 'earth' : null);
    for (const m of MOONS) {
      const s = systems.get(m.planet)!, id = `m:${m.id}`, sel = id === this.focus, sep = (m.a * k * this.pxk) / s.d;
      if (!sel && ((!m.regular && (!P.minor || !this.fits(m))) || sep < (m.regular || home === m.planet ? 9 : 160) || (this.blurred(m.period) && !sel))) continue;
      const b = this.bodies.get(id)!, rel = sub(this.posOf(b)!, this.cam), large = (m.radius ?? 0) > 190;
      handle(b, rel, large ? 5 : m.regular ? 3.2 : 2.4, clamp01((sep - 9) / 14) * (m.regular ? 1 : 0.75), (large ? 60 : 10) + Math.log10(b.radius + 1) * 5, (large || (home === m.planet && !/^S\//.test(m.name) && (m.regular || this.wide(m.planet, s.d)))) && sep > (large ? 22 : 60));
    }
    // satelliti artificiali
    const e = systems.get('earth')!, near = this.pxk * 6800 * k / e.d;
    if ((P.sats && near > 9) || focusBody.sat) for (const s of this.sats.list) {
      const sel = s.id === this.focus; if (!sel && (!P.sats || near < 9 || this.blurred(s.period))) continue;
      const b = this.bodies.get(s.id)!, at = this.posOf(b); if (!at) continue;
      handle(b, sub(at, this.cam), s.star ? 5.5 : 2.8, clamp01((near - 9) / 12), s.star ? 55 : 5, s.star);
    }
    // asteroidi con un nome, e nube degli altri
    const far = clamp01((Math.log10(this.dist) - 7) / 0.8);
    if (P.asteroids || focusBody.ast) for (const a of ASTEROIDS) {
      const sel = a.id === this.focus; if (!sel && !P.asteroids) continue; const b = this.bodies.get(a.id)!, rel = sub(this.posOf(b)!, this.cam), dwarf = DWARFS.has(a.des), close = flyby(a.des, t) !== null;
      const alpha = sel ? 1 : Math.max(far * 0.95, close ? 0.9 : 0, clamp01(((b.radius * k * this.pxk) / len(rel) - 0.3) / 0.4)); if (alpha <= 0) continue;
      handle(b, rel, dwarf ? 4.5 : 2.8, alpha, dwarf ? 52 : 20 + b.radius / 40, close || ((dwarf || b.radius > 200) && far > 0.6));
    }
    // sonde: da lontano tutte, da vicino quelle che stanno incontrando il pianeta (James Webb attorno alla Terra)
    if (P.probes || focusBody.probe) for (const p of PROBES) {
      const sel = p.id === this.focus; if (!sel && !P.probes) continue; const b = this.bodies.get(p.id)!, at = this.posOf(b); if (!at) continue;
      const meet = probeNear(p, t), alpha = sel ? 1 : Math.max(far * 0.95, (meet && meet.host === home) || (p.l2 && home === 'earth' && this.dist > 4e5) ? 0.95 : 0); if (alpha > 0) handle(b, sub(at, this.cam), 4.5, alpha, 51, alpha > 0.5);
    }
    this.drawCloud(t, far); this.drawStream(t, k, e.rel, e.d, home === 'earth');
    // comete
    this.updateComets(t); let tail = 0; const wideFade = clamp01((150 * AU - this.dist) / (60 * AU)), tp = this.tails.geometry.attributes.position.array as Float32Array, tc = this.tails.geometry.attributes.color.array as Float32Array;
    for (const c of COMETS) {
      const sel = c.id === this.focus; if (!sel && !this.inside.has(c.id)) continue; const at = this.posOf(this.bodies.get(c.id)!)!, rel = sub(at, this.cam), r = len(at) / AU;
      const away = clamp01((Math.log10(this.dist) - 6.9) / 0.8), a = sel ? 1 : 0.85 * away * wideFade;
      if (a <= 0) continue; handle(this.bodies.get(c.id)!, rel, r < 3 ? 4 : 3, a, 30 - r * 4, r < 1.9);
      if (r < 4.2 && tail < TAILS) { // coda illustrativa: opposta al Sole, piu' lunga vicino al Sole
        const L = Math.min(0.55, 0.62 / r ** 1.6) * AU, dir = unit(at), side = unit(cross(dir, Math.abs(dir[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), top = cross(dir, side);
        for (let j = 0; j < RAYS; j++) {
          const o = (tail * RAYS + j) * 2, an = (j / (RAYS - 1)) * TAU, sp = j ? 0.055 : 0, end = add(rel, mul(unit(add(dir, add(mul(side, Math.cos(an) * sp), mul(top, Math.sin(an) * sp)))), L * (j ? 0.85 : 1)));
          tp.set(T3(rel), o * 3); tp.set(T3(end), o * 3 + 3); tc.set([0.62, 0.95, 0.9, (j ? 0.42 : 0.7) * a, 0.35, 0.6, 0.85, 0], o * 4);
        } tail++;
      }
    }
    this.commit(this.tails, tail * RAYS * 2);
    for (const a of ['position', 'tint', 'size']) this.dots.geometry.attributes[a].needsUpdate = true; this.dots.geometry.setDrawRange(0, n);
    for (const [id, m] of this.meshes) if (!used.has(id)) for (const o of [m.mesh, m.axis, ...m.extra]) o.visible = false;
    for (const [id, g] of this.crafts) g.visible = craftUsed.has(id);
    this.drawOrbits(t, systems, home); this.drawGlow();
    this.big = big; this.follow(); this.renderer.render(this.scene, this.camera); this.drawLabels(big); this.placeTip();
  }
  /** Vero quando si guarda il sistema da lontano: solo allora hanno senso le orbite delle lune irregolari. */
  private wide(p: PlanetId, d: number) { return (REGULAR_SPAN.get(p)! * this.prefs.scale * this.pxk) / d < 0.36 * Math.min(this.w, this.h); }
  private drawCloud(t: number, far: number) {
    const on = this.prefs.asteroids && far > 0.02; this.cloudDots.visible = on; if (!on) return; this.cloud.update(t);
    const p = this.cloudDots.geometry.attributes.position.array as Float32Array, s = this.cloud.pos, [x, y, z] = this.cam;
    for (let j = 0; j < p.length; j += 3) { p[j] = s[j] - x; p[j + 1] = s[j + 2] - z; p[j + 2] = y - s[j + 1]; } this.cloudDots.geometry.attributes.position.needsUpdate = true;
  }
  /** Sciame scelto: particelle lungo l'orbita e, vicino alla Terra, la pioggia nella direzione vera. */
  private drawStream(t: number, k: number, earth: Vec3, d: number, home: boolean) {
    const s = showerOf(this.prefs.shower), wide = !!s && this.dist > 2e6; this.streamDots.visible = wide; this.streamLine.visible = wide; this.streaks.visible = false; if (!s) return;
    if (wide) {
      if (this.stream?.shower !== s) this.stream = new Stream(s); this.stream.update(t); const p = this.streamDots.geometry.attributes.position.array as Float32Array, f = this.stream.pos, [x, y, z] = this.cam;
      for (let j = 0; j < p.length; j += 3) { p[j] = f[j] - x; p[j + 1] = f[j + 2] - z; p[j + 2] = y - f[j + 1]; } this.streamDots.geometry.attributes.position.needsUpdate = true;
      const q = this.streamLine.geometry.attributes.position.array as Float32Array, c = this.streamLine.geometry.attributes.color.array as Float32Array, S = reach(s.parent, 40); let i = 0, prev: Vec3 | null = null;
      for (let j = 0; j <= 200; j++) { const v = (j / 200) * 2 - 1, at = sub(cometPoint(s.parent, S * v * Math.abs(v)), this.cam); if (prev) { q.set(T3(prev), i * 3); q.set(T3(at), i * 3 + 3); c.set([1, 0.86, 0.5, 0.5, 1, 0.86, 0.5, 0.5], i * 4); i += 2; } prev = at; }
      this.spans(this.streamLine); const par = s.parent, name = par.name.replace(/^./, (x) => x.toUpperCase()), base = par.tp + (par.period ? par.period * Math.floor((t - par.tp) / par.period + 0.5) : 0);
      this.addSpan(this.streamLine, { b: { id: par.id, kind: 'cometa', name, color: new THREE.Color('#ffe08a'), radius: 2, comet: par, index: -1 }, host: null, from: 0, to: i, when: (x) => { const v = (x / 200) * 2 - 1; return base + cometDays(par, S * v * Math.abs(v)); } });
      this.commit(this.streamLine, i);
    }
    const rate = zhr(s, t); if (!home || d > 1.5e6 * k || rate < 1 || Math.abs(this.rate()) > 700) return;
    if (!this.seeds.length) this.seeds = Float64Array.from({ length: 1800 }, (_, j) => ((Math.sin(j * 127.1 + 11.7) * 43758.5453) % 1 + 1) % 1);
    if (this.streakV?.id !== s.id || Math.abs(this.streakV.at - t) > 0.5) this.streakV = { at: t, id: s.id, v: relativeVelocity(s, t) };
    const v = this.streakV.v, dir = unit(v), box = 44 * 6378, n = Math.round(600 * Math.min(1, rate / 100)), q = this.streaks.geometry.attributes.position.array as Float32Array, c = this.streaks.geometry.attributes.color.array as Float32Array, sec = (this.jd - 2461000) * 86400;
    for (let j = 0; j < n; j++) {
      const o = [0, 1, 2].map((a) => ((((this.seeds[j * 3 + a] * box + v[a] * sec) % box) + box) % box) - box / 2) as Vec3, r = len(o) / 6378, near = clamp01((3.2 - r) / 2), a = (0.42 + 0.55 * near) * clamp01((22 - r) / 9);
      q.set(T3(add(earth, mul(o, k))), j * 6); q.set(T3(add(earth, mul(sub(o, mul(dir, 4200 + 3200 * near)), k))), j * 6 + 3); c.set([1, 0.95, 0.78, a, 1, 0.8, 0.45, 0], j * 8);
    }
    this.commit(this.streaks, n * 2);
  }

  /** Corpi che possono fare ombra su b: le lune su un pianeta, il pianeta e le lune grandi su una luna. */
  private shade(m: THREE.ShaderMaterial, b: Body, rel: Vec3) {
    const u = m.uniforms, k = this.prefs.scale, at = add(this.cam, rel), sunD = len(at), sun = unit(mul(at, -1)); let n = 0; u.sunR.value = SUN.radius / sunD; u.blush.value = b.id === 'm:301' ? 1 : 0;
    const put = (o: Vec3, R: number) => { // o: posizione rispetto a b
      const along = dot(o, sun); if (n >= 6 || along <= 0) return; const miss = len(sub(o, mul(sun, along))); if (miss > (R + b.radius * k) + along * u.sunR.value * 1.1) return;
      (u.occ.value as THREE.Vector4[])[n++].set(...new THREE.Vector3(...T3(add(rel, o))).applyMatrix4(this.camera.matrixWorldInverse).toArray(), R);
    };
    if (b.planet) { for (const x of moonsOf(b.planet.id)) if ((x.radius ?? 0) > 100) put(mul(this.offset(this.bodies.get(`m:${x.id}`)!)!, k), x.radius! * k); }
    else if (b.moon) { const h = this.bodies.get(b.moon.planet)!, o = this.offset(b)!; put(mul(o, -k), h.radius * k * (b.id === 'm:301' ? 1.012 : 1)); if (b.radius > 1000) for (const x of moonsOf(b.moon.planet)) if (x !== b.moon && (x.radius ?? 0) > 1000) put(mul(sub(this.offset(this.bodies.get(`m:${x.id}`)!)!, o), k), x.radius! * k); }
    u.nOcc.value = n;
  }
  /** Con le dimensioni ingrandite le lune piu' lontane finirebbero fra le orbite dei pianeti: non si mostrano. */
  private fits(m: Moon) { return m.a * this.prefs.scale < 0.12 * planetConic(PLANETS.find((p) => p.id === m.planet)!, this.jd).a; }

  /** Assi solidali al corpo: x verso il meridiano zero, z verso il polo nord. */
  private axesOf(b: Body, t: number): { x: Vec3; y: Vec3; z: Vec3 } {
    const m = this.meshFor(b), spin: Spin | undefined = b.kind === 'sole' ? SUN.spin : b.planet?.spin;
    if (spin) { if (!this.blurred(360 / Math.abs(spin.dw)) || Number.isNaN(m.spinT)) m.spinT = t; return bodyAxes(spin, t, m.spinT); }
    if (b.ast) { const w = b.ast.rotation ? ((((t - J2000) * 24) / b.ast.rotation) % 1) * TAU : 0; return { x: [Math.cos(w), Math.sin(w), 0], y: [-Math.sin(w), Math.cos(w), 0], z: [0, 0, 1] }; }
    const o = this.offset(b)!, x = unit(mul(o, -1)), q = b.moon!.id === 301 ? null : moonAxes(b.moon!, t), z = q ? cross(q.P, q.Q) : eqToEcl(fromRaDec(269.9949, 66.5392)), y = unit(cross(z, x)); return { x, y, z: cross(x, y) };
  }
  private showBody(b: Body, rel: Vec3, t: number) {
    const m = this.meshFor(b), k = this.prefs.scale, spin: Spin | undefined = b.kind === 'sole' ? SUN.spin : b.planet?.spin; const ax = this.axesOf(b, t), r = b.radius; let rp = b.planet?.polar ?? r; if (b.ast?.des === '4') rp = r * 0.8;
    const X = new THREE.Vector3(...T3(ax.x)), Y = new THREE.Vector3(...T3(ax.z)), Z = new THREE.Vector3(...T3(mul(ax.y, -1))), at = new THREE.Vector3(...T3(rel)), set = (o: THREE.Object3D, sx: number, sy: number) => { o.matrix.makeBasis(X, Y, Z).scale(new THREE.Vector3(sx, sy, sx)).setPosition(at); o.matrixWorldNeedsUpdate = true; o.visible = true; };
    if (!spin && b.radius < 150) rp = r; set(m.mesh, r * k, rp * k); set(m.axis, r * k, rp * k); m.axis.visible = this.prefs.axes;
    const sun = this.viewDir(unit(mul(add(this.cam, rel), -1))), center = at.clone().applyMatrix4(this.camera.matrixWorldInverse), north = this.viewDir(ax.z);
    const feed = (o: THREE.Object3D) => { const u = ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms; if (!u) return; u.sun?.value.copy(sun); u.center?.value.copy(center); u.ringN?.value.copy(north); u.ringR?.value.set(SATURN_RING[0] * k, SATURN_RING[1] * k); if (u.R) u.R.value = r * k; if (u.cloudShift) u.cloudShift.value = ((t - J2000) * 0.013) % 1; };
    if (b.ast?.des === '136108') m.mesh.matrix.multiply(new THREE.Matrix4().makeScale(1.48, 0.66, 1.09)); // Haumea e' un ellissoide allungato
    if (b.kind !== 'sole') this.shade(m.mesh.material as THREE.ShaderMaterial, b, rel);
    feed(m.mesh); for (const o of m.extra) { const ball = (o as THREE.Mesh).geometry === this.geos[1]; if (ball) set(o, r * k * 1.025, rp * k * 1.025); else set(o, k, k); feed(o); }
    if (SOURCES[b.id]) this.showSurface(b, rel, ax, m.mesh);
  }
  /** Riquadri ad alta risoluzione: si scaricano solo per il corpo scelto, quando la mappa di base non basta piu'. */
  private showSurface(b: Body, rel: Vec3, ax: { x: Vec3; y: Vec3; z: Vec3 }, mesh: THREE.Mesh) {
    const own = b.id === this.focus, d = len(rel), r = b.radius * this.prefs.scale, u = (mesh.material as THREE.ShaderMaterial).uniforms, h = d / r - 1; u.full.value = own && this.full ? 1 : 0; u.cloudK.value = own ? smooth(clamp01((h - 0.25) / 0.6)) : 1;
    let s = this.surfaces.get(b.id); if (!own || (r * this.pxk) / d < 300) { s?.hide(); if (u.expo) u.expo.value = 1; return; }
    const tall = HEIGHTS[b.id]; if (tall && this.relief?.id !== b.id) { this.relief?.r.dispose(); this.relief = { id: b.id, r: new Relief(b.id, b.radius, () => this.say('Le altezze del suolo non arrivano: per ora la superficie resta liscia')) }; for (const [k, o] of this.surfaces) { o.dispose(); this.surfaces.delete(k); } s = undefined; }
    if (!s) { for (const [k, o] of this.surfaces) { o.dispose(); this.surfaces.delete(k); } s = new Surface(b.id, SOURCES[b.id], this.scene, mesh.material as THREE.ShaderMaterial, () => this.say(navigator.onLine === false ? 'Senza rete: il dettaglio della superficie non si può scaricare' : 'Il dettaglio della superficie non arriva: riprovo fra poco'), tall ? this.relief!.r.uniforms : null); this.surfaces.set(b.id, s); }
    const local = (v: Vec3): Vec3 => [dot(v, ax.x), dot(v, ax.y), dot(v, ax.z)], squash = mesh.matrix.elements, rp = Math.hypot(squash[4], squash[5], squash[6]) / r, cam = local(mul(rel, -1 / r)); cam[2] /= rp;
    const x = Math.max(this.cx, 1 - this.cx) * this.w, y = Math.max(this.cy, 1 - this.cy) * this.h, now = performance.now();
    if (tall) {
      // con il Sole basso l'esposizione aumenta, come fa l'occhio: altrimenti alba e tramonto sarebbero quasi neri
      const up = this.camDir, el = dot(up, unit(mul(add(this.cam, rel), -1))), w = this.full ? 0 : smooth(clamp01((1.7 - this.dist / r) / 0.6)); u.expo.value += (1 + w * (Math.max(1, Math.min(2.4, (0.75 / Math.max(el, 0.08)) ** 0.75)) - 1) - u.expo.value) * Math.min(1, this.stepDt * 4);
      const g = this.ground ?? { lat: Math.asin(Math.max(-1, Math.min(1, cam[2] / Math.hypot(...cam)))) / RAD, lon: Math.atan2(cam[1], cam[0]) / RAD }, D = Math.hypot(...cam), reach = this.dist / r - 1, q = this.relief!.r;
      const seen = Math.min(Math.acos(Math.min(1, 1 / D)) + reach * Math.sin(this.slant) + 0.1, 1.5); // fino all'orizzonte, con margine per le cime
      q.update(g.lat, g.lon, Math.max(0.35, Math.min(seen, reach * (0.6 + 0.35 * Math.sin(this.slant))) / RAD), seen / RAD, this.boost, now, this.stepDt);
      // la sfera di base scende sotto il punto piu' basso, altrimenti coprirebbe i bacini
      const m = mesh.matrix.clone(), sink = 1 + ((tall.low / 1000) * 1.03 * this.boost * q.amp) / b.radius; if (q.amp > 0) mesh.matrix.scale(new THREE.Vector3(sink, sink, sink));
      s.update(choose(SOURCES[b.id], cam, local(this.fwd), Math.atan(Math.hypot(x, y) / this.pxk) + 0.06, this.pxk, 140, Math.sqrt((2 * tall.high * this.boost) / 1000 / b.radius)), m, now); return;
    }
    s.update(choose(SOURCES[b.id], cam, local(this.fwd), Math.atan(Math.hypot(x, y) / this.pxk) + 0.04, this.pxk), mesh.matrix, now);
  }
  private showCraft(b: Body, rel: Vec3, used: Set<string>) {
    let g = this.crafts.get(b.id); if (!g) { g = craftFor(b.id); g.matrixAutoUpdate = false; g.frustumCulled = false; this.scene.add(g); this.crafts.set(b.id, g); }
    let x: Vec3, y: Vec3; const s = 0.001 * this.prefs.scale;
    if (b.probe) { const at = add(this.cam, rel); x = unit(sub(b.probe.aim === 'sun' ? [0, 0, 0] : this.planetPos.get('earth')!, at)); y = unit(cross(Math.abs(x[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1], x)); y = cross(x, y); }
    else { const o = this.offset(b)!, n = satOffset(b.sat!, this.jd + 1 / 86400) ?? add(o, [1, 0, 0]), x0 = sub(n, o); y = unit(o); x = unit(sub(x0, mul(y, dot(x0, y)))); }
    const z = cross(x, y);
    g.matrix.makeBasis(new THREE.Vector3(...T3(x)), new THREE.Vector3(...T3(y)), new THREE.Vector3(...T3(z))).scale(new THREE.Vector3(s, s, s)).setPosition(...T3(rel)); g.matrixWorldNeedsUpdate = true;
    const sun = this.viewDir(unit(mul(add(this.cam, rel), -1))); g.traverse((c) => { const u = ((c as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms; u?.sun?.value.copy(sun); }); used.add(b.id);
  }
  private drawGlow() {
    const d = len(this.cam), r = SUN.radius * this.prefs.scale, px = (r * this.pxk) / d; this.glow.position.set(...T3(mul(this.cam, -1)));
    const want = Math.max(46, px * 7); this.glow.scale.setScalar((want * 2 * d) / this.pxk); (this.glow.material as THREE.SpriteMaterial).opacity = clamp01(1.15 - px / (this.h * 0.9)) * 0.9;
  }

  // ---------- orbite ----------
  private commit(l: THREE.LineSegments, n: number) { l.geometry.attributes.position.needsUpdate = true; l.geometry.attributes.color.needsUpdate = true; l.geometry.setDrawRange(0, n); l.visible = n > 0; }
  /** Spezzata dal punto attuale in entrambi i versi: fitta vicino al corpo, con la scia piu' chiara dietro. */
  private trail(l: THREE.LineSegments, start: number, N: number, point: (u: number) => Vec3 | null, c: THREE.Color, front: number, back: number): number {
    const p = l.geometry.attributes.position.array as Float32Array, q = l.geometry.attributes.color.array as Float32Array; let i = start, prev = point(-1), pa = front; this.first = -1;
    for (let j = 1; j <= N; j++) {
      const v = (j / N) * 2 - 1, u = v * Math.abs(v), at = point(u), a = u <= 0 ? front + (back - front) * (1 - Math.abs(u)) ** 1.6 : front;
      if (prev && at) { if (this.first < 0) this.first = j - 1; p.set(T3(prev), i * 3); p.set(T3(at), i * 3 + 3); q.set([c.r, c.g, c.b, pa, c.r, c.g, c.b, u > 0 && pa === back ? front : a], i * 4); i += 2; }
      prev = at; pa = u === 0 ? front : a;
    }
    return i;
  }
  // ---------- dati sotto il puntatore ----------
  private spans(l: THREE.LineSegments) { l.userData.spans = []; }
  private addSpan(l: THREE.LineSegments, s: Span) { (l.userData.spans as Span[]).push(s); }
  private span(l: THREE.LineSegments, id: string, host: PlanetId | null, from: number, to: number, when: (s: number) => number) { this.addSpan(l, { b: this.bodies.get(id)!, host, from, to, when }); }
  /** Tempo lungo un'ellisse disegnata da trail(): dall'anomalia eccentrica con l'equazione di Keplero. */
  private conicTime(E: number, e: number, period: number, t: number, N: number) { const u = along(this.first, N), M = E - e * Math.sin(E); return (s: number) => { const x = E + u(s) * Math.PI; return t + ((x - e * Math.sin(x) - M) / TAU) * period; }; }
  private view(): View { return { f: T3(this.fwd), r: T3(this.right), u: T3(this.up), k: this.pxk, cx: this.w * this.cx, cy: this.h * this.cy }; }
  private center(host: PlanetId | null): Vec3 { return host ? this.planetPos.get(host)! : [0, 0, 0]; }
  private covered(rel: Vec3, skip?: string) { const d = len(rel); return this.big.some((o) => o.id !== skip && o.d < d && Math.acos(Math.min(1, dot(rel, o.rel) / d / o.d)) < Math.asin(Math.min(1, o.r / o.d))); }
  /** Traiettoria piu' vicina a un punto dello schermo: a parita' vince quella del corpo scelto, poi la piu' visibile. */
  private pickLine(x: number, y: number, tol: number): Hit | null {
    const v = this.view(), lines = [this.planetLines, this.focusLine, this.lunaLine, this.satLines, this.probeLines, this.nearLines, this.streamLine, this.cometLines, ...[...this.moonLines.values()].flatMap((m) => [m.regular, m.minor])]; let best: { l: THREE.LineSegments; s: Span; h: LineHit } | null = null, score = Infinity;
    for (const l of lines) {
      if (!l?.visible || !l.userData.spans) continue; const p = l.geometry.attributes.position.array, c = l.geometry.attributes.color.array, o = l.position.toArray() as [number, number, number];
      for (const s of l.userData.spans as Span[]) { const h = nearestOnLine(p, c, s.from, s.to, o, l.scale.x, v, x, y, tol); if (!h) continue; const w = h.d - (s.b.id === this.focus ? 3 : 0) - h.a * 1.5; if (w < score && !this.covered([h.at[0], -h.at[2], h.at[1]])) { score = w; best = { l, s, h }; } }
    }
    if (!best) return null; const { l, s, h } = best, k = s.host ? this.prefs.scale : 1;
    const rel = mul(sub(add([h.at[0], -h.at[2], h.at[1]], this.cam), this.center(s.host)), 1 / (s.b.probe?.l2 ? 1 : k)); let t = s.when(h.s);
    // le lune sono disegnate su un'ellisse media: la data si affina sul moto vero
    if (s.b.moon) for (let j = 0; j < 3; j++) { const p = moonOffset(s.b.moon, t), v = sub(moonOffset(s.b.moon, t + 1e-4), p), d = (dot(sub(rel, p), v) / dot(v, v)) * 1e-4; if (Math.abs(d) > s.b.moon.period * 0.08) break; t += d; }
    return { b: s.b, line: l, host: s.host, rel, t, pinned: false };
  }
  /** Aggiorna cio' che sta sotto il mouse e mette in evidenza la sua traiettoria. */
  private follow() {
    const now = performance.now(), on = this.prefs.hover, m = on ? this.pointer : null; if (!on && this.canvas.style.cursor === 'pointer') this.canvas.style.cursor = 'grab';
    if (!this.hit?.pinned) {
      const tag = on && this.named && !this.labels.get(this.named)?.hidden ? this.bodies.get(this.named) : undefined;
      if (tag && !this.fly) { if (this.hit?.b !== tag || this.hit.line || now - this.tipAt > 250) { this.hit = { b: tag, line: null, host: null, rel: [0, 0, 0], t: 0, pinned: false }; this.emitTip(); } }
      else if (!m || this.pointers.size || this.fly) { if (this.hit) { this.hit = null; this.emitTip(); } }
      else if (m.x + m.y * 7919 !== this.lookX || now - this.lookAt > 120) {
        this.lookX = m.x + m.y * 7919; this.lookAt = now; const b = this.pick(m.x, m.y, 12), r = this.canvas.getBoundingClientRect(), hit: Hit | null = b ? { b, line: null, host: null, rel: [0, 0, 0], t: 0, pinned: false } : this.pickLine(m.x - r.left, m.y - r.top, 8);
        this.canvas.style.cursor = hit ? 'pointer' : 'grab'; const had = this.hit; this.hit = hit; if (hit || had) this.emitTip();
      }
    } else if (now - this.tipAt > 250) this.emitTip();
    if (this.hit?.line && !this.hit.line.parent) this.hit.line = this.cometLines; // le linee delle comete si rifanno ogni quindici giorni
    const h = this.hit, s = h?.line?.visible ? (h.line.userData.spans as Span[]).find((x) => x.b.id === h.b.id) : undefined; let n = 0;
    if (s && h) {
      const src = h.line!.geometry.attributes.position.array, o = h.line!.position, k = h.line!.scale.x, p = this.hoverLine.geometry.attributes.position.array as Float32Array, q = this.hoverLine.geometry.attributes.color.array as Float32Array, c = h.b.color, mix = (v: number) => v + (1 - v) * 0.35;
      for (let i = s.from; i < s.to && n < 6000; i++, n++) { p[n * 3] = src[i * 3] * k + o.x; p[n * 3 + 1] = src[i * 3 + 1] * k + o.y; p[n * 3 + 2] = src[i * 3 + 2] * k + o.z; q[n * 4] = mix(c.r); q[n * 4 + 1] = mix(c.g); q[n * 4 + 2] = mix(c.b); q[n * 4 + 3] = 0.95; }
    }
    this.commit(this.hoverLine, n);
  }
  private placeTip() {
    const el = this.tipBox, h = this.hit; if (!el || !h) return; const k = h.host && !(h.b.probe?.l2) ? this.prefs.scale : 1, at = h.line ? add(this.center(h.host), mul(h.rel, k)) : this.posOf(h.b); if (!at) return;
    const q = this.project(sub(at, this.cam)), out = q.z <= 0 || q.x < 0 || q.x > this.w || q.y < 0 || q.y > this.h; el.style.visibility = out ? 'hidden' : 'visible';
    const w = el.offsetWidth, H = el.offsetHeight, L = this.left + 6, R = this.left + this.free.w - 6, T = this.free.y * this.h - this.free.h / 2 + 6, B = this.free.y * this.h + this.free.h / 2 - 6, side = q.x + 18 + w < R ? q.x + 18 : q.x - 18 - w, x = Math.max(L, Math.min(R - w, side)), y = Math.max(T, Math.min(B - H, q.y + 14));
    el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; const dot = el.previousElementSibling as HTMLElement | null; if (dot?.classList.contains('spot')) { dot.style.visibility = out || !h.line ? 'hidden' : 'visible'; dot.style.transform = `translate(${q.x - 5}px,${q.y - 5}px)`; }
  }
  /** Posizione del corpo rispetto al suo centro, in un istante qualsiasi. */
  private stateAt(b: Body, host: PlanetId | null, t: number): Vec3 | null {
    if (b.planet) return planetPosition(b.planet, t); if (b.moon) return moonOffset(b.moon, t); if (b.sat) return satOffset(b.sat, t - tdb(0)); if (b.comet) return cometPosition(b.comet, t);
    if (b.ast) return host ? flyby(b.ast.des, t)?.at ?? null : asteroidPosition(b.ast, t); if (b.probe) return !probeKnown(b.probe, t) ? null : host && !b.probe.l2 ? probeNear(b.probe, t)?.at ?? null : probeCruise(b.probe, t); return null;
  }
  private canJump(h: Hit) { const jd = h.t - tdb(0); return !!h.line && jd > JD_MIN && jd < JD_MAX && (!h.b.sat || satOffset(h.b.sat, jd) !== null) && (!h.b.probe || probeKnown(h.b.probe, h.t)); }
  /** Dati salienti del punto indicato, o del corpo se il puntatore e' sopra di lui. */
  tip(): TipData | null {
    const h = this.hit; if (!h) return null; const real = this.bodies.has(h.b.id), base = { id: real ? h.b.id : null, name: h.b.name, pinned: h.pinned };
    if (!h.line) { const i = this.info(h.b.id); return { ...base, type: i.type, rows: i.rows.slice(0, 4), point: false, jump: false }; }
    const b = h.b, now = tdb(this.jd), dt = h.t - now, period = b.planet?.year ?? b.moon?.period ?? b.sat?.period ?? b.ast?.period ?? b.comet?.period ?? null, when = new Date((h.t - tdb(0) - 2440587.5) * 864e5), year = when.getFullYear(), inside = h.t > tdb(JD_MIN) && h.t < tdb(JD_MAX);
    const date = Math.abs(dt) < 5 ? when.toLocaleString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : !inside && Math.abs(dt) > 7300 ? (year > 0 ? `anno ${year}` : `${1 - year} a.C.`) : when.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
    const eps = h.host ? 0.0004 : 0.02, p0 = this.stateAt(b, h.host, h.t - eps), p1 = this.stateAt(b, h.host, h.t + eps), far = h.host ? h.rel : null;
    const rows: [string, string][] = [[Math.abs(dt) < (period ?? 365) * 0.002 ? 'È qui' : dt > 0 ? 'Sarà qui' : 'Era qui', date]];
    if (far) rows.push([`Dal centro ${h.host === 'earth' ? 'della Terra' : `di ${this.bodies.get(h.host!)!.name}`}`, km(len(far))]);
    else { rows.push(['Dal Sole', au(len(h.rel))]); if (b.id !== 'earth' && inside) { const d = len(sub(h.rel, planetPosition(PLANETS[2], h.t))); rows.push(['Dalla Terra, quel giorno', d < 1e7 ? km(d) : au(d)]); } }
    if (p0 && p1) rows.push(['Velocità', `${num(len(sub(p1, p0)) / (eps * 172800), len(sub(p1, p0)) / (eps * 172800) < 10 ? 2 : 1)} km/s`]); if (period && period < 3.6e6) rows.push(['Un giro in', days(period)]);
    return { ...base, type: `Traiettoria, ${(real ? this.info(b.id).type : 'origine dello sciame').replace(/^./, (c) => c.toLowerCase())}`, rows, point: true, jump: this.canJump(h) && Math.abs(dt) > 1e-3 };
  }
  unpin() { if (this.hit) { this.hit = null; this.emitTip(); } }
  /** Porta il tempo all'istante in cui il corpo passa nel punto fissato. */
  jump() { const h = this.hit; if (!h || !this.canJump(h)) return; this.playing = false; this.setJd(h.t - tdb(0)); this.emitTip(); }
  private drawOrbits(t: number, systems: Map<string, { rel: Vec3; d: number }>, home: PlanetId | null) {
    const P = this.prefs, k = P.scale, f = this.bodies.get(this.focus)!; let n = 0;
    this.spans(this.planetLines); if (P.orbits) for (const p of PLANETS) {
      const c = planetConic(p, t), E = eccentric(c.M, c.e), shift = sub(systems.get(p.id)!.rel, conicPoint(c, E)), sel = f.id === p.id, from = n;
      n = this.trail(this.planetLines, n, ORBIT_N, (u) => add(conicPoint(c, E + u * Math.PI), shift), this.bodies.get(p.id)!.color, sel ? 0.42 : 0.32, 1); this.span(this.planetLines, p.id, null, from, n, this.conicTime(E, c.e, p.year, t, ORBIT_N));
    }
    this.commit(this.planetLines, n);
    // lune: ellissi pronte per ogni pianeta, rifatte quando i nodi si sono spostati
    for (const [id, l] of this.moonLines) {
      const s = systems.get(id)!, list = moonsOf(id), px = (REGULAR_SPAN.get(id)! * k * this.pxk) / s.d, show = P.orbits && px > 26;
      if (show && !(Math.abs(t - l.at) < 4)) { l.at = t; this.buildMoonLines(l, list, t); }
      for (const [o, on] of [[l.regular, show], [l.minor, show && P.minor && home === id && k <= 10 && this.wide(id, s.d)]] as const) { o.visible = on; o.position.set(...T3(s.rel)); o.scale.setScalar(k); }
    }
    // Luna: percorso calcolato con la stessa serie della posizione
    const lunaShift = sub(moonPosition(t), roughMoon(t)), e = systems.get('earth')!, showLuna = P.orbits && (384400 * k * this.pxk) / e.d > 26;
    this.commit(this.lunaLine, showLuna ? this.trail(this.lunaLine, 0, 160, (u) => add(e.rel, mul(add(roughMoon(t + u * 13.66), lunaShift), k)), this.bodies.get('m:301')!.color, 0.16, 0.7) : 0);
    this.spans(this.lunaLine); if (showLuna) { const u = along(this.first, 160); this.span(this.lunaLine, 'm:301', 'earth', 0, 320, (s) => t + u(s) * 13.66); }
    this.drawProbes(t, systems, home);
    // satelliti con un nome, piu' quello scelto
    n = 0; this.spans(this.satLines); const near = this.pxk * 6800 * k / e.d;
    if (P.orbits && P.sats && near > 30) for (const s of this.sats.list.filter((x) => x.star || x.id === f.id).slice(0, 5)) {
      const b = this.bodies.get(s.id)!, sel = f.id === s.id; if (this.blurred(s.period) || !this.offset(b)) continue; const from = n;
      n = this.trail(this.satLines, n, MOON_N, (u) => { const o = satOffset(s, this.jd + (u * s.period) / 2); return o && add(e.rel, mul(o, k)); }, b.color, sel ? 0.3 : 0.12, sel ? 1 : 0.6); const u = along(this.first, MOON_N); this.span(this.satLines, s.id, 'earth', from, n, (x) => t + (u(x) * s.period) / 2);
    }
    this.commit(this.satLines, n);
    // corpo scelto: cometa o luna, ricalcolata con precisione attorno alla posizione attuale
    n = 0; this.spans(this.focusLine); let host: PlanetId | null = null, when: ((s: number) => number) | null = null;
    if (P.orbits && f.comet) { const c = f.comet, s = universal(c, t - c.tp), S = Math.max(reach(c, 45), Math.abs(s)), sh = mul(this.cam, -1); const whole = c.period && c.alpha > 0 && reach(c, 45) >= Math.PI / Math.sqrt(c.alpha) * 0.999, at = (u: number) => (whole ? s + (u * Math.PI) / Math.sqrt(c.alpha) : u < 0 ? s + u * (S + s) : s + u * (S - s)); n = this.trail(this.focusLine, 0, ORBIT_N, (u) => add(cometPoint(c, at(u)), sh), f.color, 0.45, 1); const u = along(this.first, ORBIT_N), base = t - cometDays(c, s); when = (x) => base + cometDays(c, at(u(x))); }
    else if (P.orbits && f.ast) {
      const c = asteroidConic(f.ast, t), E = eccentric(c.M, c.e), pass = flyby(f.ast.des, t), sh = sub(sub(this.posOf(f)!, conicPoint(c, E)), this.cam);
      n = pass && pass.weight === 1 ? this.trail(this.focusLine, 0, ORBIT_N, (u) => { const x = flyby(f.ast!.des, t + u * 3.5); return x && add(e.rel, mul(x.at, k)); }, f.color, 0.45, 1) : this.trail(this.focusLine, 0, ORBIT_N, (u) => add(conicPoint(c, E + u * Math.PI), sh), f.color, 0.45, 1);
      if (pass?.weight === 1) { const u = along(this.first, ORBIT_N); host = 'earth'; when = (x) => t + u(x) * 3.5; } else when = this.conicTime(E, c.e, f.ast.period, t, ORBIT_N);
    }
    else if (P.orbits && f.moon && f.moon.id !== 301) { const m = f.moon, { P: A, Q: B } = moonAxes(m, t), E = eccentric((m.el[6] + m.el[7] * (t - m.el[0])) * RAD, m.e), g = { a: m.a * k, e: m.e, P: A, Q: B, M: 0 }, s = systems.get(m.planet)!.rel; n = this.trail(this.focusLine, 0, ORBIT_N, (u) => add(s, conicPoint(g, E + u * Math.PI)), f.color, 0.35, 1); host = m.planet; when = this.conicTime(E, m.e, m.period, t, ORBIT_N); }
    if (when) this.span(this.focusLine, f.id, host, 0, n, when);
    this.commit(this.focusLine, n);
  }
  /** Rotta intera di una sonda, calcolata una volta sola: passi corti vicino al Sole e presso i pianeti. */
  private path(p: Probe) {
    let l = this.paths.get(p.id); if (l) return l; const t: number[] = [], at: number[] = [], end = p.leaving ? tdb(JD_MAX) : p.end;
    for (let x = p.start; ; ) { const v = probeCruise(p, x), r = len(v) / AU; t.push(x); at.push(...v); if (x >= end) break; const meet = p.encounters.some((e) => Math.abs(e.jd - x) < 25); x = Math.min(end, x + (meet ? 1 : Math.min(120, 2.2 * r ** 1.5))); }
    l = { t: Float64Array.from(t), at: Float64Array.from(at) }; this.paths.set(p.id, l); return l;
  }
  private drawProbes(t: number, systems: Map<string, { rel: Vec3; d: number }>, home: PlanetId | null) {
    const P = this.prefs, f = this.bodies.get(this.focus)!.probe, list = PROBES.filter((p) => !p.l2 && (P.probes || p === f) && probeKnown(p, t)), on = P.orbits && list.length > 0 && this.dist > 2.5e7;
    if (on && !(Math.abs(t - this.probesAt) < 0.4 && this.probeLines.userData.key === `${P.probes}${f?.id}`)) {
      this.probesAt = t; this.probeLines.userData.key = `${P.probes}${f?.id}`; const p = this.probeLines.geometry.attributes.position.array as Float32Array, q = this.probeLines.geometry.attributes.color.array as Float32Array, c = this.bodies.get(PROBES[0].id)!.color; let i = 0; const max = p.length / 3 - 2;
      this.spans(this.probeLines); for (const x of list) {
        const from = i, at: number[] = []; const l = this.path(x), n = l.t.length, all = x.leaving, k = x === f ? 1 : 0.62;
        for (let j = 1; j < n && i < max; j++) {
          const a = l.t[j - 1], b = l.t[j]; if (!all && (b < t - LAP || a > t + LAP)) continue;
          const w = (y: number) => k * (all ? (y <= t ? 0.62 : 0.16) : (y <= t ? 0.62 : 0.3) * Math.max(0, 1 - Math.abs(y - t) / LAP));
          p.set([l.at[j * 3 - 3], l.at[j * 3 - 1], -l.at[j * 3 - 2], l.at[j * 3], l.at[j * 3 + 2], -l.at[j * 3 + 1]], i * 3); q.set([c.r, c.g, c.b, w(a), c.r, c.g, c.b, w(b)], i * 4); i += 2; at.push(a, b);
        }
        this.span(this.probeLines, x.id, null, from, i, (s) => { const j = Math.min(at.length / 2 - 1, Math.floor(s)); return at[j * 2] + (at[j * 2 + 1] - at[j * 2]) * (s - j); });
      }
      this.commit(this.probeLines, i);
    }
    this.probeLines.visible = on; this.probeLines.position.set(...T3(mul(this.cam, -1)));
    // presso un pianeta la rotta si disegna rispetto al pianeta
    this.spans(this.nearLines); let n = 0, drawn = 0; if (P.orbits) for (const x of PROBES) {
      const m = probeNear(x, t), sel = x === f; if (drawn >= 3 || (!sel && (!P.probes || !m || m.host !== home))) continue; const c = this.bodies.get(x.id)!.color, from = n;
      if (x.l2) { if (!probeKnown(x, t)) continue; const e = systems.get('earth')!.rel; n = this.trail(this.nearLines, n, 160, (u) => (probeKnown(x, t + u * 185) ? add(e, probeCruise(x, t + u * 185)) : null), c, 0.4, 1); const u = along(this.first, 160); this.span(this.nearLines, x.id, 'earth', from, n, (s) => t + u(s) * 185); drawn++; }
      else if (m) { const s = systems.get(m.host)!.rel; n = this.trail(this.nearLines, n, 160, (u) => { const v = probeNear(x, t + u * 5); return v && v.host === m.host ? add(s, mul(v.at, P.scale)) : null; }, c, 0.4, 1); const u = along(this.first, 160); this.span(this.nearLines, x.id, m.host, from, n, (y) => t + u(y) * 5); drawn++; }
    }
    this.commit(this.nearLines, n);
  }
  private buildMoonLines(l: { regular: THREE.LineSegments; minor: THREE.LineSegments }, list: Moon[], t: number) {
    for (const [o, reg] of [[l.regular, true], [l.minor, false]] as const) {
      const p = o.geometry.attributes.position.array as Float32Array, q = o.geometry.attributes.color.array as Float32Array; let i = 0; this.spans(o);
      for (const m of list.filter((x) => x.regular === reg)) {
        const from = i;
        const { P, Q } = moonAxes(m, t), c = this.bodies.get(`m:${m.id}`)!.color, a = !reg ? 0.075 : (m.radius ?? 0) > 190 ? 0.42 : 0.2, g = { a: m.a, e: m.e, P, Q, M: 0 };
        for (let j = 0; j < MOON_N; j++) for (const h of [j, j + 1]) { p.set(T3(conicPoint(g, (h / MOON_N) * TAU)), i * 3); q.set([c.r, c.g, c.b, a], i * 4); i++; }
        // prossimo passaggio della luna in quel punto
        this.span(o, `m:${m.id}`, m.planet, from, i, (s) => { const E = (s / MOON_N) * TAU, now = tdb(this.jd), M = (m.el[6] + m.el[7] * (now - m.el[0])) * RAD, d = (((E - m.e * Math.sin(E) - M) % TAU) + TAU) % TAU; return now + (d / TAU) * m.period; });
      }
      this.commit(o, i);
    }
  }
  private updateComets(t: number) {
    const mode = this.prefs.comets;
    if (mode !== this.cometsMode || !(Math.abs(t - this.cometsAt) < 15)) {
      this.cometsMode = mode; this.cometsAt = t; this.inside.clear(); const lim = mode === 'giove' ? 5.2 : 30.1, list = mode === 'no' ? [] : COMETS.filter((c) => len(this.cometPos.get(c.id) ?? this.posOf(this.bodies.get(c.id)!)!) / AU < lim);
      for (const c of list) this.inside.add(c.id);
      if (this.cometLines) { this.scene.remove(this.cometLines); this.cometLines.geometry.dispose(); }
      const N = 48, l = this.lines(Math.max(1, list.length) * N * 2), p = l.geometry.attributes.position.array as Float32Array, q = l.geometry.attributes.color.array as Float32Array; let i = 0; this.spans(l);
      const soft = mode === 'tutte' ? 0.7 : 0.85;
      for (const c of list) { // solo il tratto percorso negli ultimi otto mesi e quello dei prossimi otto, che sfumano: le orbite intere coprirebbero i pianeti
        const half = c.period ? Math.min(ARC, c.period / 2) : ARC, dt = t - c.tp, from = i, near = clamp01(1.25 - len(this.cometPos.get(c.id)!) / AU / (mode === 'giove' ? 7 : 40));
        for (let j = 0; j < N; j++) for (const h of [j, j + 1]) { const v = (h / N) * 2 - 1; p.set(T3(cometPoint(c, universal(c, dt + v * half))), i * 3); q.set([0.5, 0.85, 0.8, (v < 0 ? 0.44 : 0.22) * soft * near * (1 - Math.abs(v)) ** 1.3], i * 4); i++; }
        this.span(l, c.id, null, from, i, (s) => t + ((s / N) * 2 - 1) * half); }
      this.commit(l, i); this.cometLines = l;
    }
    if (this.cometLines) { this.cometLines.position.set(...T3(mul(this.cam, -1))); this.cometLines.visible = this.prefs.orbits && this.inside.size > 0 && this.dist > 2.5e7 && this.dist < 130 * AU; }
  }

  // ---------- nomi ----------
  private drawLabels(big: { rel: Vec3; d: number; r: number; id: string }[]) {
    const seen = new Set<string>(), boxes: [number, number, number, number, string][] = (this.nameBoxes = []);
    const hidden = (m: Mark) => { const rel = this.posOf(m.b); if (!rel) return true; const v = sub(rel, this.cam), d = len(v); return big.some((o) => o.id !== m.b.id && o.d < d && Math.acos(Math.min(1, dot(v, o.rel) / d / o.d)) < Math.asin(Math.min(1, o.r / o.d))); };
    this.marks = this.marks.filter((m) => !hidden(m));
    const list = this.marks.filter((m) => m.name && (this.prefs.names || m.b.id === this.focus)).sort((a, b) => b.prio - a.prio);
    for (const m of list) {
      if (seen.size >= 46) break; if (m.px > this.h * 0.55) continue;
      const wide = m.b.name.length * 7.4 + 8, x = Math.round(m.x + Math.max(8, m.px + 7)), y = Math.round(m.y - 10); if (x + wide > this.w || x < this.left || y < 0 || y > this.h - 18) continue;
      if (boxes.some((q) => x < q[0] + q[2] && x + wide > q[0] && y < q[1] + q[3] && y + 18 > q[1])) continue; boxes.push([x, y, wide, 18, m.b.id]);
      let el = this.labels.get(m.b.id);
      if (!el) { el = document.createElement('button'); el.type = 'button'; el.tabIndex = -1; el.className = `tag ${m.b.kind}`; el.textContent = m.b.name; el.onclick = () => this.go(m.b.id); const id = m.b.id; el.onpointerenter = (e) => { if (e.pointerType === 'mouse') this.named = id; }; el.onpointerleave = () => { if (this.named === id) this.named = null; }; this.labelBox.append(el); this.labels.set(m.b.id, el); }
      el.classList.toggle('on', m.b.id === this.focus); el.style.transform = `translate(${x}px,${y}px)`; el.hidden = false; seen.add(m.b.id);
    }
    this.drawSpots(boxes);
    for (const [id, el] of this.labels) if (!seen.has(id)) { if (this.labels.size > 160) { el.remove(); this.labels.delete(id); } else el.hidden = true; }
  }

  /** Nomi dei luoghi: solo quelli di misura leggibile alla quota attuale. */
  private drawSpots(boxes: [number, number, number, number, string][]) {
    const b = this.bodies.get(this.focus)!, at = this.posOf(b), seen = new Set<string>();
    if (this.prefs.names && at && SOURCES[b.id] && this.close) {
      const rel = sub(at, this.cam), ax = this.axesOf(b, tdb(this.jd)), r = b.radius * this.prefs.scale, rp = (this.meshes.get(b.id)?.mesh.matrix.elements ?? null), q = rp ? Math.hypot(rp[4], rp[5], rp[6]) / r : 1, D = len(rel), list: { p: Spot; i: number; x: number; y: number; px: number }[] = [], view = Math.min(this.free.w, this.free.h);
      places(b.id).forEach((p, i) => {
        const v = onBody(p.lat, p.lon), n = add(add(mul(ax.x, v[0]), mul(ax.y, v[1])), mul(ax.z, v[2])), hs = this.relief?.id === b.id ? this.relief.r.at(p.lat, p.lon) * this.boost * this.prefs.scale : 0, e = add(add(rel, mul(n, hs)), add(add(mul(ax.x, v[0] * r), mul(ax.y, v[1] * r)), mul(ax.z, v[2] * r * q))), d = len(e);
        if (-dot(n, e) / d < (this.slant > 0.2 ? 0.05 : 0.16)) return; const px = ((p.size * this.prefs.scale) * this.pxk) / d, s = this.project(e); if (s.z <= 0 || (!p.top && px < 34) || (p.top && p.size && px < 9) || px > view * 1.5) return; if (!p.size && D > r * 1.35) return;
        list.push({ p, i, x: s.x, y: s.y, px });
      });
      list.sort((a, c) => +c.p.top - +a.p.top || c.px - a.px);
      for (const m of list) {
        if (seen.size >= 26) break; const wide = m.p.name.length * 7 + 10, x = Math.round(m.x - wide / 2), y = Math.round(m.p.size && m.px < 90 ? m.y + m.px / 2 + 2 : m.y - 9); if (x < this.left || x + wide > this.left + this.free.w || y < this.free.y * this.h - this.free.h / 2 || y > this.free.y * this.h + this.free.h / 2 - 18) continue;
        if (boxes.some((c) => x < c[0] + c[2] && x + wide > c[0] && y < c[1] + c[3] && y + 18 > c[1])) continue; const id = `@${b.id}@${m.i}`; boxes.push([x, y, wide, 18, id]);
        let el = this.spotTags.get(id); if (!el) { el = document.createElement('button'); el.type = 'button'; el.tabIndex = -1; el.className = 'tag luogo'; el.textContent = m.p.name; el.onclick = () => this.visitTag(id); this.labelBox.append(el); this.spotTags.set(id, el); }
        el.style.width = `${wide}px`; el.style.transform = `translate(${x}px,${y}px)`; el.hidden = false; seen.add(id);
      }
    }
    for (const [id, el] of this.spotTags) if (!seen.has(id)) { if (!id.startsWith(`@${b.id}@`)) { el.remove(); this.spotTags.delete(id); } else el.hidden = true; }
  }
  private visitTag(id: string) { const [, body, i] = id.split('@'); this.visit(body, places(body)[+i]); }

  // ---------- comandi ----------
  resize(w: number, h: number) { this.w = Math.max(1, w); this.h = Math.max(1, h); const r = Math.min(2, devicePixelRatio || 1); this.renderer.setPixelRatio(r); this.renderer.setSize(this.w, this.h, false); this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix(); for (const o of [this.dots, this.cloudDots, this.streamDots]) (o.material as THREE.ShaderMaterial).uniforms.dpr.value = r; (this.stars.material as THREE.ShaderMaterial).uniforms.dpr.value = r; }
  /** Zona visibile fra i pannelli, in pixel: il corpo scelto sta al suo centro. */
  setFree(l: number, t: number, w: number, h: number) { this.left = l; this.free = { x: (l + w / 2) / this.w, y: (t + h / 2) / this.h, w: Math.max(120, w), h: Math.max(120, h) }; }
  /** Quanto allontanarsi perche' cio' che entra nell'altezza intera entri nella zona libera. */
  private get narrow() { return Math.max(1, (0.86 * this.h) / Math.min(this.free.w, this.free.h)); }
  private say(s: string) { this.notice = s; this.emit(); }
  /** Quota minima: un punto della mappa occupa circa un punto e mezzo dello schermo. */
  private floor(b: Body) { return Math.max((HEIGHTS[b.id] ? 0.012 : 0.02) * b.radius, ((SOURCES[b.id].res / 1000) * this.pxk) / (HEIGHTS[b.id] ? 3 : 1.5)) * this.prefs.scale; }
  private limits(): [number, number] { const b = this.bodies.get(this.focus)!; const s = SOURCES[b.id]; if (s) return [b.radius * this.prefs.scale + this.floor(b), 700 * AU]; return [b.comet ? 3e4 : b.sat || b.probe ? b.radius * this.prefs.scale * 1.6 : b.radius * this.prefs.scale * 1.25, 700 * AU]; }
  private niceDist(b: Body): number { const narrow = this.narrow; if (b.id === 'sun') return b.radius * this.prefs.scale * 6 * narrow; if (b.comet) return 0.9 * AU * narrow; return b.radius * this.prefs.scale * (b.id === 'saturn' ? 7.5 : b.sat || b.probe ? 4.2 : 4.6) * narrow; }
  /** Vola verso un corpo. */
  go(id: string, dist?: number, view?: { yaw: number; pitch: number }, spot?: { lat: number; lon: number }) {
    const b = this.bodies.get(id); if (!b) return; if (id !== this.focus && !spot) this.full = false; if (id !== this.focus) this.heading = 0; this.ground = null; const lean = spot && HEIGHTS[id] ? 58 : id === this.focus && dist ? this.tilt : 0; const to = this.posOf(b);
    if (!to && b.probe) { this.say(tdb(this.jd) < b.probe.start ? `${b.name} è partita il ${b.probe.launch}: scegli una data successiva` : `${b.name}: la rotta pubblicata da JPL finisce il ${new Date((b.probe.end - 2440587.5) * 864e5).toLocaleDateString('it-IT')}`); return; }
    if (!to) { this.say(`${b.name}: i dati orbitali valgono solo entro ${VALID_DAYS} giorni dalla loro data. Torna ad «Adesso».`); return; }
    this.place(); const looking = add(this.cam, mul(this.fwd, this.dist)), pan = sub(looking, to), d1 = dist ?? this.niceDist(b), gap = len(pan), dm = Math.max(this.dist, d1, gap > Math.max(this.dist, d1) * 0.6 ? gap * 1.15 : 0);
    let yaw1 = view?.yaw ?? this.yaw, pitch1 = view?.pitch ?? (b.id === 'sun' && dist ? 0.62 : Math.max(-0.5, Math.min(0.5, this.pitch * 0.45)));
    if (!view && (!dist || b.ast) && b.kind !== 'sole' && !b.comet) { const s = unit(mul(to, -1)); yaw1 = Math.atan2(s[1], s[0]) + (b.probe?.l2 ? 2.15 : 0.75); if (b.id === 'saturn') pitch1 = this.litSide(yaw1); } // dal lato illuminato, con un po' d'ombra
    yaw1 = this.yaw + ((yaw1 - this.yaw + Math.PI * 3) % TAU + TAU) % TAU - Math.PI;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.fly = { t: calm ? 99 : 0, ta: dm > this.dist * 1.05 ? Math.min(1.5, 0.35 + 0.16 * Math.log(dm / this.dist)) : 0, tb: Math.min(3, 0.8 + 0.17 * Math.log(dm / d1)), d0: this.dist, dm, d1, pan, yaw0: this.yaw, yaw1, pitch0: this.pitch, pitch1, tilt0: this.tilt, tilt1: lean, spot };
    this.focus = id; this.spinV = { x: 0, y: 0 }; this.unpin();
    // da vicino il tempo veloce renderebbe illeggibile la rotazione
    const cap = b.sat ? 1 : b.kind === 'pianeta' || b.kind === 'luna' || b.kind === 'asteroide' ? 3 : 8;
    if (!dist && this.speed > cap) { this.backSpeed ??= this.speed; this.speed = cap; this.say(`Tempo rallentato: ${SPEEDS[cap][1]}`); }
    else if (cap === 8 && this.backSpeed !== null) { this.speed = this.backSpeed; this.backSpeed = null; }
    this.emit();
  }
  /** Altezza della camera dal lato illuminato degli anelli di Saturno. */
  private litSide(yaw: number) { const z = bodyAxes(PLANETS[5].spin, tdb(this.jd)).z, s = Math.sign(-dot(this.planetPos.get('saturn')!, z)), side = (p: number) => s * dot([Math.cos(p) * Math.cos(yaw), Math.cos(p) * Math.sin(yaw), Math.sin(p)], z); return side(0.34) > side(-0.34) ? 0.34 : -0.34; }
  private sunnyYaw(id: string) { const p = this.planetPos.get(id)!; return Math.atan2(-p[1], -p[0]) + 0.75; }
  /** Porta la scena a un istante e inquadra un corpo guardandolo dalla direzione data. */
  show(jd: number, id: string, dist: number, from: Vec3 | null, speed: number) {
    if (this.prefs.scale !== 1) this.prefs = { ...this.prefs, scale: 1 };
    this.jd = clampJd(jd); this.playing = true; this.reverse = false; this.backSpeed = null; this.speed = speed; this.cometT = NaN; this.compute(); const d = from && unit(from);
    this.go(id, dist * (id === 'sun' ? Math.max(1, (0.9 * this.h) / this.free.w) : this.narrow), d ? { yaw: Math.atan2(d[1], d[0]), pitch: Math.asin(Math.max(-1, Math.min(1, d[2]))) } : undefined); this.speed = speed; this.backSpeed = null; this.emit();
  }
  /** Direzione da un corpo verso un altro all'istante dato. */
  direction(a: string, b: string, jd: number): Vec3 { const keep = this.jd; this.jd = jd; this.compute(); const v = unit(sub(this.posOf(this.bodies.get(b)!)!, this.posOf(this.bodies.get(a)!)!)); this.jd = keep; this.compute(); return v; }
  /** Inquadra il Sole, i pianeti attraversati e la rotta della sonda scelta. */
  route(id: string) { const b = this.bodies.get(id), at = b && this.posOf(b); if (!b || !at) return; const p = b.probe!; if (p.l2) { const e = this.planetPos.get('earth')!, d = sub(at, e); this.go(id, 5.5e6 * this.narrow, { yaw: Math.atan2(d[1], d[0]) + 1.2, pitch: 0.55 }); return; } const r = Math.max(len(at), 1.1 * AU); this.go(id, r * 2.9 * Math.max(1, (0.9 * this.h) / this.free.w), { yaw: this.yaw, pitch: 0.75 }); if (this.speed > 7) this.speed = 7; }
  /** Rivive un incontro con un pianeta, visto di fronte al piano della traiettoria. */
  meet(id: string, k: number) {
    const e = this.bodies.get(id)!.probe!.encounters[k], R = this.bodies.get(e.host)!.radius, near = probeNear(this.bodies.get(id)!.probe!, e.jd)!.at, next = probeNear(this.bodies.get(id)!.probe!, e.jd + 0.02)!.at, sun = this.direction(e.host, 'sun', e.jd); let n = unit(cross(near, next)); if (dot(n, sun) < 0) n = mul(n, -1);
    const quick = e.km < 60000, d = Math.max(e.km * 3.6, R * 6); this.show(e.jd - (quick ? 0.11 : 0.55), e.host, d, add(mul(n, 0.75), mul(sun, 0.65)), quick ? 2 : 3);
  }
  /** Scende su un luogo della superficie; se li' e' notte accende la luce uniforme. */
  visit(id: string, p: Spot) {
    const b = this.bodies.get(id), at = b && this.posOf(b); if (!b || !at) return; const k = this.prefs.scale, low = this.floor(b), room = Math.min(this.free.w, this.free.h), h = Math.min(b.radius * k * 1.1, Math.max(low, (Math.max(p.size, 1) * k * this.pxk) / (0.55 * room))), n = this.toward(b, p.lat, p.lon), dark = dot(n, unit(mul(at, -1))) < 0.1;
    this.full = dark; this.slow();
    this.go(id, b.radius * k + h, { yaw: Math.atan2(n[1], n[0]), pitch: Math.asin(Math.max(-1, Math.min(1, n[2]))) }, { lat: p.lat, lon: p.lon }); this.say(`${p.name}: ${p.kind}${p.size ? `, ${num(p.size)} km` : ''}${dark ? '. Lì è notte: ho acceso la luce uniforme' : ''}`);
  }
  /** Scende verso il suolo sotto la camera, dal lato illuminato. */
  descend() { const b = this.bodies.get(this.focus)!, at = this.posOf(b); if (!at || !SOURCES[b.id]) return; this.slow(); const s = unit(mul(at, -1)), a = Math.atan2(s[1], s[0]) + 0.6, lit = dot(this.camDir, s) > 0.25; this.go(b.id, b.radius * this.prefs.scale * 1.4, lit ? { yaw: this.yaw, pitch: this.pitch } : { yaw: a, pitch: 0.15 }); }
  /** Vicino al suolo il tempo scorre piano, altrimenti la notte arriva in pochi secondi. */ private slow() { if (this.speed > 1) { this.backSpeed ??= this.speed; this.speed = 1; } }
  setTilt(v: number) { this.fly = null; this.tilt = Math.max(0, Math.min(82, v)); if (!this.ground) this.anchor(); this.emit(); }
  /** Gira la vista attorno al punto guardato. */
  turn(deg: number) { this.heading = (((this.heading + deg) % 360) + 540) % 360 - 180; this.emit(); }
  setBoost(v: number) { this.boost = v; this.emit(); }
  /** Porta il tempo a quando il Sole e' basso sul punto guardato: le ombre si allungano. */
  lowSun() {
    const b = this.bodies.get(this.focus)!, g = this.ground; if (!g || !HEIGHTS[b.id]) return; const n = onBody(g.lat, g.lon);
    const rise = (jd: number) => {
      const t = tdb(jd), o: Vec3 = b.moon ? moonOffset(b.moon, t)! : [0, 0, 0], p = add(planetPosition(PLANETS.find((x) => x.id === (b.moon ? 'earth' : b.id))!, t), o); let a: { x: Vec3; y: Vec3; z: Vec3 };
      if (b.planet) a = bodyAxes(b.planet.spin, t, t); else { const x = unit(mul(o, -1)), z = eqToEcl(fromRaDec(269.9949, 66.5392)), y = unit(cross(z, x)); a = { x, y, z: cross(x, y) }; }
      return Math.asin(dot(unit(mul(p, -1)), add(add(mul(a.x, n[0]), mul(a.y, n[1])), mul(a.z, n[2])))) / RAD;
    };
    const day = b.moon ? 29.53 : 1.0275, K = 240, from = this.jd + 0.01 * day, l = Array.from({ length: K + 1 }, (_, i) => rise(from + (i / K) * day)), best = Math.max(...l); if (best < 1) { this.say('Qui il Sole non sorge in questo periodo: prova la luce uniforme'); return; }
    const want = Math.min(9, best * 0.8); let i = 1; while (i < K && (l[i - 1] - want) * (l[i] - want) > 0) i++; let lo = from + ((i - 1) / K) * day, hi = lo + day / K; const up = l[i] > l[i - 1]; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (rise(m) > want === up) hi = m; else lo = m; }
    this.fly = null; this.full = false; this.setJd((lo + hi) / 2); this.slow(); this.compute(); this.follow3d(); this.say(`${up ? 'Mattina' : 'Sera'}: Sole a ${num(want)}° sull'orizzonte`);
  }
  setFull(v: boolean) { this.full = v; this.emit(); }
  /** Dati della vista da vicino, per la scheda. */
  get surface(): { place: string; height: string; soil: string | null; detail: string; credit: string; note?: string; loading: boolean } | null {
    const b = this.bodies.get(this.focus)!, s = SOURCES[b.id]; if (!s || !this.close) return null; if (!this.ground) this.anchor(); const g = this.ground, h = (this.dist / this.prefs.scale - b.radius), f = this.surfaces.get(b.id); if (!g) return null;
    const m = f?.finest ? Math.max(s.res, ((s.span / 2 ** f.finest) * RAD * b.radius * 1000) / s.px) : 0;
    return { place: `${num(Math.abs(g.lat), 1)}° ${g.lat < 0 ? 'S' : 'N'}, ${num(Math.abs(g.lon), 1)}° ${g.lon < 0 ? 'O' : 'E'}`, height: km(Math.round(h)), soil: this.relief?.id === b.id && this.relief.r.ready ? `${this.relief.r.at(g.lat, g.lon) < 0 ? '-' : '+'}${num(Math.abs(Math.round(this.relief.r.at(g.lat, g.lon) * 100) * 10))} m` : null, detail: m ? (m >= 1000 ? `${num(m / 1000, 1)} km per punto` : `${num(Math.round(m / 10) * 10)} m per punto`) : 'mappa di base', credit: s.credit, note: s.note, loading: !!f?.loading || (this.relief?.id === b.id && this.relief.r.loading) };
  }
  overview(au = 9) { this.go('sun', au * AU * Math.max(1, (0.9 * this.h) / this.free.w), { yaw: this.yaw, pitch: 0.62 }); }
  /** Inquadra un pianeta insieme alle sue lune principali. */
  system(id: string) { const p = this.bodies.get(id); if (!p?.planet) return; const l = moonsOf(p.planet.id), top = l.filter((m) => (m.radius ?? 0) > 190), a = Math.max(...(top.length ? top : l.filter((m) => m.regular)).map((m) => m.a), p.radius * 4); this.go(id, a * this.prefs.scale * 2.7 * this.narrow, { yaw: this.sunnyYaw(id), pitch: id === 'saturn' ? this.litSide(this.sunnyYaw(id)) * 1.4 : 0.5 }); }
  setPrefs(p: Prefs) {
    if (p.scale !== this.prefs.scale || p.orbits !== this.prefs.orbits) this.unpin();
    if (p.scale !== this.prefs.scale) { const b = this.bodies.get(this.focus)!, f = p.scale / this.prefs.scale, own = b.planet ? Math.max(b.radius * 400, ...moonsOf(b.planet.id).filter((m) => m.regular).map((m) => m.a * 4)) : b.radius * 400; if (!b.comet && this.dist < own * this.prefs.scale) this.dist *= f; this.fly = null; }
    this.prefs = p; this.emit();
  }
  setSpeed(i: number) { this.speed = Math.max(0, Math.min(SPEEDS.length - 1, i)); this.backSpeed = null; this.emit(); }
  toggle() { this.playing = !this.playing; if (this.jd >= JD_MAX || this.jd <= JD_MIN) this.jd = clampJd(this.jd + (this.jd >= JD_MAX ? -1 : 1)); this.emit(); }
  flip() { this.reverse = !this.reverse; this.emit(); }
  setJd(jd: number) { if (Number.isFinite(jd)) { this.jd = clampJd(jd); this.emit(); } }
  now() { this.jd = toJd(Date.now()); this.emit(); }
  /** Chiamata quando si continua ad allontanarsi oltre il limite del sistema solare. */ onFar: (() => void) | null = null; private push = 0; private edgeAt = 0; private edgeLast = 0;
  /** Direzione dal corpo scelto alla camera, eclittica. */
  outward(): Vec3 { return this.camDir; }
  zoom(f: number) { const [a, b] = this.limits();
    if (f > 1 && this.dist >= b * 0.999 && this.onFar) { // al limite serve un secondo gesto deciso: un pizzico troppo ampio non deve far uscire per sbaglio
      const now = performance.now(); if (!this.edgeAt || now - this.edgeLast > 4000) { this.edgeAt = now; this.push = 0; this.say('Continua ad allontanarti per uscire verso la Via Lattea'); } this.edgeLast = now;
      if (now - this.edgeAt > 600) { this.push += Math.log(f); if (this.push > 0.55) { this.push = 0; this.edgeAt = 0; this.onFar(); } } return;
    }
    this.push = 0; this.edgeAt = 0; this.fly = null; const o = this.bodies.get(this.focus)!, r = SOURCES[o.id] ? o.radius * this.prefs.scale : 0; this.dist = Math.min(b, Math.max(a, r + (this.dist - r) * f)); if (r && !this.ground) this.anchor(); }
  private rotate(dx: number, dy: number) {
    const o = this.bodies.get(this.focus)!;
    if (SOURCES[o.id]) { // vicino al suolo il trascinamento segue il terreno
      const h = this.dist / (o.radius * this.prefs.scale) - 1, k = Math.min(1, ((1 + 0.6 * clamp01(h / 3)) * h) / this.pxk / 0.0055), c = Math.cos(this.roll), s = Math.sin(this.roll), x = dx * c + dy * s, y = (dy * c - dx * s) / Math.max(0.35, Math.cos(this.slant)); dy = y * k; dx = (x * k) / (h < NEAR - 1 ? Math.max(0.12, Math.cos(this.pitch)) : 1);
    }
    this.yaw -= dx; this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch + dy)); this.anchor();
  }
  nudge(dx: number, dy: number) { this.fly = null; this.rotate(dx, dy); }
  async refreshSats() { try { if (await this.sats.refresh()) { this.buildBodies(); if (!this.bodies.has(this.focus)) this.focus = 'earth'; this.say('Orbite dei satelliti aggiornate da CelesTrak'); } } catch { /* senza rete restano i dati salvati */ } }

  // ---------- mouse e dito ----------
  private pointers = new Map<number, { x: number; y: number }>(); private down = { x: 0, y: 0, moved: false, at: 0 }; private pinch = 0; private moveAt = 0; private offs: (() => void)[] = [];
  private unbind() { this.offs.forEach((f) => f()); }
  private tilting = false; private two = { y: 0, a: 0 };
  private bindInput() {
    const pose = () => { const [a, b] = [...this.pointers.values()]; return { y: (a.y + b.y) / 2, a: Math.atan2(b.y - a.y, b.x - a.x) / RAD }; };
    const c = this.canvas, on = <K extends keyof HTMLElementEventMap>(n: K, f: (e: HTMLElementEventMap[K]) => void) => { c.addEventListener(n, f, { passive: false }); this.offs.push(() => c.removeEventListener(n, f)); };
    const gap = () => { const [a, b] = [...this.pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    on('contextmenu', (e) => e.preventDefault());
    on('pointerdown', (e) => { this.tilting = e.button === 2 || (e.button === 0 && (e.ctrlKey || e.shiftKey)); try { c.setPointerCapture(e.pointerId); } catch { /* puntatore gia' rilasciato */ } this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.spinV = { x: 0, y: 0 }; if (this.pointers.size === 1) this.down = { x: e.clientX, y: e.clientY, moved: false, at: performance.now() }; else { this.down.moved = true; this.pinch = gap(); this.two = pose(); } });
    on('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') this.pointer = { x: e.clientX, y: e.clientY }; return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 6) this.down.moved = true;
      if (this.pointers.size === 1 && this.tilting && this.close) { this.turn(-dx * 0.35); this.setTilt(this.tilt - dy * 0.3); return; }
      if (this.pointers.size === 1 && this.down.moved) { const now = performance.now(), dt = Math.max(8, now - this.moveAt) / 1000; this.moveAt = now; this.nudge(dx * 0.0055, dy * 0.0055); this.spinV = { x: (dx * 0.0055) / dt * 0.5, y: (dy * 0.0055) / dt * 0.5 }; }
      else if (this.pointers.size === 2) { const g = gap(); if (this.pinch > 0 && g > 0) this.zoom(this.pinch / g); this.pinch = g; if (this.close) { const q = pose(); this.setTilt(this.tilt - (q.y - this.two.y) * 0.3); this.turn(-((((q.a - this.two.a) % 360) + 540) % 360 - 180)); this.two = q; } }
    });
    const end = (e: PointerEvent) => { if (!this.pointers.delete(e.pointerId)) return; if (performance.now() - this.moveAt > 60) this.spinV = { x: 0, y: 0 }; if (e.type === 'pointerup' && !this.down.moved && !this.pointers.size) { 
      // con il dito: prima cio' che e' proprio sotto, poi quello che sta nei dintorni
      const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, touch = e.pointerType !== 'mouse'; const name = touch ? this.nameBoxes.find((q) => x >= q[0] && x <= q[0] + q[2] && y >= q[1] - 3 && y <= q[1] + q[3] + 3) : undefined; if (name?.[4].startsWith('@')) { this.visitTag(name[4]); return; } let b = (name && this.bodies.get(name[4])) || this.pick(e.clientX, e.clientY, 12), h = b ? null : this.pickLine(x, y, 8);
      if (!b && !h && touch) { b = this.pick(e.clientX, e.clientY, 24); h = b ? null : this.pickLine(x, y, 20); }
      if (b && b.id === this.focus && this.close) return; // un tocco sul suolo non deve riportare in alto
      if (b) this.go(b.id); else { if (h) { h.pinned = true; this.hit = h; this.emitTip(); } else this.unpin(); } } };
    on('pointerup', end); on('pointercancel', end); on('pointerleave', () => { this.pointer = null; });
    on('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.0016)); });
  }
  private pick(cx: number, cy: number, tol: number): Body | null {
    const r = this.canvas.getBoundingClientRect(), x = cx - r.left, y = cy - r.top; let best: Mark | null = null, score = Infinity;
    for (const m of this.marks) { const d = Math.hypot(m.x - x, m.y - y); if (d > Math.max(tol, m.px)) continue; const s = d - m.prio * 0.05 + (m.px > tol ? 40 : 0); if (s < score) { score = s; best = m; } }
    return best?.b ?? null;
  }

  // ---------- dati per la scheda ----------
  position(id: string): Vec3 | null { const b = this.bodies.get(id); return b ? this.posOf(b) : null; }
  get cometsShown() { return this.inside.size; }
  isInside(id: string) { return this.inside.has(id); }
  /** Righe della scheda: etichetta e valore. */
  info(id = this.focus): { b: Body; type: string; rows: [string, string][]; note?: string } {
    const b = this.bodies.get(id)!, t = tdb(this.jd), rows: [string, string][] = [];
    if (b.kind === 'sole') return { b, type: 'Stella', rows: [['Raggio', km(SUN.radius)], ['Rispetto alla Terra', `${num(SUN.radius / 6378.1366, 0)} volte il raggio`], ['Rotazione', `${days(360 / SUN.spin.dw)} (siderale)`]] };
    if (b.planet) {
      const p = b.planet, r = this.planetPos.get(p.id)!, v = len(sub(planetPosition(p, t + 0.01), r)) / 864, l = moonsOf(p.id); let day = 360 / Math.abs(p.spin.dw);
      rows.push(['Raggio equatoriale', km(p.radius)], ['Distanza dal Sole', au(len(r))], ['Luce dal Sole in', light(len(r))]); if (p.id !== 'earth') rows.push(['Distanza dalla Terra', au(len(sub(r, this.planetPos.get('earth')!)))]);
      rows.push(['Velocità orbitale', `${num(v, 1)} km/s`], ['Rivoluzione', days(p.year)], ['Rotazione', `${days(day)}${obliquity(p, t) > 90 ? ', retrograda' : ''}`], ['Inclinazione asse', `${num(obliquity(p, t), 1)}°`], ['Lune in catalogo', String(l.length)]);
      return { b, type: p.id === 'pluto' ? 'Pianeta nano' : 'Pianeta', rows, note: l.length > 20 ? 'Catalogo JPL, comprese le lune ancora senza nome.' : undefined };
    }
    if (b.moon) {
      const m = b.moon, o = this.offset(b)!, v = len(sub(moonOffset(m, t + 0.0005), o)) / 43.2, host = this.bodies.get(m.planet)!.name, earth = m.planet === 'earth';
      rows.push(['Raggio medio', m.radius ? km(m.radius) : 'non misurato'], [earth ? 'Distanza dalla Terra' : `Distanza da ${host}`, km(len(o))], ['Velocità orbitale', `${num(v, 2)} km/s`], ['Rivoluzione', days(m.period)], ['Inclinazione orbita', `${num(Math.abs(m.i), 1)}°${m.i > 90 ? ', moto retrogrado' : ''}`], ['Eccentricità', num(m.e, 3)]);
      return { b, type: earth ? 'Luna della Terra' : `Luna di ${host}`, rows, note: m.quality === 0 ? 'Orbita reale; il punto dell\'orbita in cui si trova oggi è indicativo.' : PARTIAL.has(m.id) ? 'Mappa parziale: le sonde hanno ripreso solo una parte della superficie, il resto è completato a mano.' : undefined };
    }
    if (b.sat) {
      const s = b.sat, o = this.offset(b); if (!o) return { b, type: GROUPS[s.group], rows: [['Posizione', 'data fuori intervallo']], note: `I dati orbitali valgono entro ${VALID_DAYS} giorni.` };
      const a = bodyAxes(PLANETS[2].spin, t), u = unit(o), la = Math.asin(dot(u, a.z)) / RAD, lo = Math.atan2(dot(u, a.y), dot(u, a.x)) / RAD, n = satOffset(s, this.jd + 1 / 86400) ?? o, ground = 6378.137 - 21.385 * Math.sin(la * RAD) ** 2;
      rows.push(['Quota', km(len(o) - ground)], ['Velocità', `${num(len(sub(n, o)), 2)} km/s`], ['Un giro in', days(s.period)], ['Sopra', `${num(Math.abs(la), 1)}° ${la >= 0 ? 'N' : 'S'}, ${num(Math.abs(lo), 1)}° ${lo >= 0 ? 'E' : 'O'}`], ['Dati orbitali del', new Date((s.epoch - 2440587.5) * 864e5).toLocaleDateString('it-IT')]);
      return { b, type: `Satellite: ${GROUPS[s.group].toLowerCase()}`, rows };
    }
    if (b.probe) {
      const p = b.probe, at = this.posOf(b), date = (jd: number) => new Date((jd - 2440587.5) * 864e5).toLocaleDateString('it-IT'); rows.push(['Lancio', p.launch]);
      if (!at) return { b, type: 'Sonda spaziale', rows: [...rows, ['Posizione', 'data fuori intervallo']], note: p.note };
      const earth = this.planetPos.get('earth')!, d = len(sub(at, earth)), helio = (x: number) => (p.l2 ? add(planetPosition(PLANETS[2], x), probeCruise(p, x)) : probeCruise(p, x)), v = len(sub(helio(t + 0.01), helio(t - 0.01))) / 1728, m = probeNear(p, t), past = [...p.encounters].reverse().find((e) => e.jd < t), next = p.encounters.find((e) => e.jd >= t), host = (e: { host: PlanetId }) => this.bodies.get(e.host)!.name;
      if (m && m.weight > 0.5) rows.push([`Dal centro di ${this.bodies.get(m.host)!.name}`, km(len(m.at))]);
      rows.push(['Distanza dal Sole', au(len(at))], ['Distanza dalla Terra', d < 1e7 ? km(d) : au(d)], ['Il segnale impiega', light(d)], ['Velocità rispetto al Sole', `${num(v, 1)} km/s`]);
      if (past) rows.push(['Ultimo incontro', `${host(past)}, ${date(past.jd)}`]); if (next) rows.push(['Prossimo incontro', `${host(next)}, ${date(next.jd)}`]); rows.push(['Dimensioni', p.size]);
      return { b, type: 'Sonda spaziale', rows, note: `${p.note}${t > p.end ? ' Dopo il 2030 la rotta è prolungata con il calcolo.' : ''}` };
    }
    if (b.ast) {
      const a = b.ast, at = this.posOf(b)!, v = len(sub(asteroidPosition(a, t + 0.01), asteroidPosition(a, t))) / 864, [lo, hi] = guessDiameter(a.H), size = (d: number) => (d < 2 ? `${num(d * 1000)} m` : `${num(d, d < 20 ? 1 : 0)} km`), next = APPROACHES.find((x) => x.des === a.des && x.jd > this.jd - 1), near = len(sub(at, this.planetPos.get('earth')!));
      rows.push(['Diametro', a.diameter ? size(a.diameter) : `${size(lo)} - ${size(hi)}, stimato`], ['Distanza dal Sole', au(len(at))], ['Distanza dalla Terra', near < 5e6 ? km(near) : au(near)], ['Velocità orbitale', `${num(v, 1)} km/s`], ['Rivoluzione', days(a.period)]);
      if (a.rotation) rows.push(['Rotazione', days(a.rotation / 24)]); rows.push(['Inclinazione orbita', `${num(a.i, 1)}°`]); if (next) rows.push(['Passaggio vicino', new Date((next.jd - 2440587.5) * 864e5).toLocaleDateString('it-IT')], ['A una distanza di', km(next.km)]);
      return { b, type: classOf(a), rows, note: IMAGINED.has(a.des) ? 'Aspetto di fantasia: nessuna sonda lo ha mai fotografato da vicino.' : ASTEROID_MAPS[a.des] ? 'Mappa dalle immagini della sonda. L\'orientamento dell\'asse non è quello reale.' : 'Superficie e forma sono generate, con dimensione reale.' };
    }
    const c = b.comet!, at = this.posOf(b)!, r = len(at) / AU, d = len(sub(at, this.planetPos.get('earth')!)) / AU, v = len(sub(cometPoint(c, universal(c, t + 0.01 - c.tp)), at)) / 864, mag = cometMagnitude(c, r, d); let tp = c.tp; if (c.period) tp += c.period * Math.round((t - tp) / c.period);
    rows.push(['Distanza dal Sole', au(r * AU)], ['Distanza dalla Terra', au(d * AU)], ['Velocità', `${num(v, 1)} km/s`], [tp > t ? 'Al perielio il' : 'Perielio passato il', new Date((tp - 2440587.5) * 864e5).toLocaleDateString('it-IT')], ['Distanza minima', au(c.q * AU)], ['Orbita', c.period && c.period < 365250 ? `chiusa, ${days(c.period)}` : 'quasi parabolica'], ['Inclinazione', `${num(c.i, 1)}°`]); if (mag !== null) rows.push(['Magnitudine stimata', num(mag, 1)]);
    return { b, type: 'Cometa', rows, note: 'La coda è illustrativa: direzione reale, lunghezza indicativa.' };
  }
}
