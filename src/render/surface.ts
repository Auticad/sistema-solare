import * as THREE from 'three';
import { RAD, type Source, type Tile } from '../engine/tiles';

interface Loaded { tex: THREE.Texture | null; used: number; failedAt: number }
interface Patch { mesh: THREE.Mesh; u: { fine: THREE.IUniform; box: THREE.IUniform; fade: THREE.IUniform }; used: number; born: number; from: string }
const LANES = 6;

/** Superficie dettagliata di un corpo: pezzi di sfera sopra quella di base, ognuno con il riquadro migliore fra quelli gia' arrivati. */
export class Surface {
  private store = new Map<string, Loaded>(); private busy = new Set<string>(); private patches = new Map<string, Patch>(); private wish: { key: string; z: number; x: number; y: number }[] = []; private fails = 0; private frame = 0;
  private loader = new THREE.ImageLoader().setCrossOrigin('anonymous');
  constructor(readonly id: string, readonly source: Source, private scene: THREE.Scene, private base: THREE.ShaderMaterial, private lost: () => void, private relief: Record<string, THREE.IUniform> | null = null) {}
  get loading() { return this.busy.size + this.wish.length; }
  /** Livello piu' fine visibile in questo momento, in metri per punto (raggio in km). */
  finest = 0;

  update(tiles: Tile[], matrix: THREE.Matrix4, now: number) {
    this.frame++; const s = this.source, seen = new Set<string>(); this.wish = []; this.finest = 0;
    for (const t of tiles) {
      this.want(t.z, t.x, t.y, now); let z = t.z, x = t.x, y = t.y, got: Loaded | undefined;
      for (; z >= s.z0; z--, x >>= 1, y >>= 1) { got = this.store.get(`${z}/${x}/${y}`); if (got?.tex) break; }
      if (!got?.tex) { if (t.z > s.z0 + 1) { const k = t.z - s.z0 - 1; this.want(s.z0 + 1, t.x >> k, t.y >> k, now, true); } continue; }
      got.used = this.frame; seen.add(t.key); this.finest = Math.max(this.finest, z); let p = this.patches.get(t.key); if (!p) { p = this.make(t, now); this.patches.set(t.key, p); }
      const from = `${z}/${x}/${y}`; if (p.from !== from) { const d = s.span / 2 ** z; p.from = from; p.u.fine.value = got.tex; (p.u.box.value as THREE.Vector4).set((-180 + x * d - s.shift + 180) / 360, 1 - ((y + 1) * d) / 180, d / 360, d / 180); }
      p.used = this.frame; p.mesh.visible = true; p.mesh.matrix.copy(matrix); p.mesh.matrixWorldNeedsUpdate = true; p.u.fade.value = Math.min(1, (now - p.born) / 350);
    }
    for (const [k, p] of this.patches) if (!seen.has(k)) { p.mesh.visible = false; if (this.frame - p.used > 240) { this.drop(p); this.patches.delete(k); } }
    this.pump(now); this.trim();
  }
  hide() { for (const p of this.patches.values()) p.mesh.visible = false; this.wish = []; }
  private drop(p: Patch) { this.scene.remove(p.mesh); p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose(); }
  dispose() { this.hide(); for (const p of this.patches.values()) this.drop(p); this.patches.clear(); for (const l of this.store.values()) l.tex?.dispose(); this.store.clear(); }

  private want(z: number, x: number, y: number, now: number, first = false) {
    const key = `${z}/${x}/${y}`, l = this.store.get(key); if (l) { l.used = this.frame; if (l.tex || now - l.failedAt < 9000) return; }
    if (this.busy.has(key) || this.wish.some((w) => w.key === key)) return; const w = { key, z, x, y }; if (first) this.wish.unshift(w); else this.wish.push(w);
  }
  private pump(now: number) {
    while (this.busy.size < LANES && this.wish.length) {
      const w = this.wish.shift()!; this.busy.add(w.key);
      this.loader.loadAsync(this.source.url(w.z, w.x, w.y)).then((im) => {
        const t = new THREE.Texture(im); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; this.store.set(w.key, { tex: t, used: this.frame, failedAt: 0 }); this.fails = 0;
      }, () => { this.store.set(w.key, { tex: null, used: this.frame, failedAt: now }); if (++this.fails === 3) this.lost(); }).finally(() => { this.busy.delete(w.key); if (this.wish.length) this.pump(performance.now()); });
    }
  }
  private trim() {
    const cap = this.source.px > 256 ? 130 : 280; if (this.store.size <= cap) return;
    for (const [k, l] of [...this.store].sort((a, b) => a[1].used - b[1].used)) { if (this.store.size <= cap * 0.85 || this.frame - l.used < 3) break; l.tex?.dispose(); this.store.delete(k); }
  }
  private make(t: Tile, now: number): Patch {
    const s = this.source, w = t.w * RAD, e = Math.min(t.w + t.d, 180 - s.shift) * RAD, n = t.n * RAD, b = Math.max(-90, t.n - t.d) * RAD, least = this.relief ? 44 : 6, C = Math.max(least, Math.ceil((e - w) / RAD / 1.5)), R = Math.max(least, Math.ceil((n - b) / RAD / 1.5)), pos: number[] = [], uv: number[] = [], idx: number[] = [], lift = 1.0006;
    for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) { const la = n + ((b - n) * j) / R, lo = w + ((e - w) * i) / C, c = Math.cos(la); pos.push(c * Math.cos(lo) * lift, Math.sin(la) * lift, -c * Math.sin(lo) * lift); uv.push(lo / (2 * Math.PI) + 0.5, la / Math.PI + 0.5); }
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const a = j * (C + 1) + i, d = a + C + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); }
    const skirt = new Array(pos.length / 3).fill(0) as number[];
    if (this.relief) { // giro del bordo, ripetuto piu' in basso
      const rim: number[] = []; for (let i = 0; i <= C; i++) rim.push(i); for (let j = 1; j <= R; j++) rim.push(j * (C + 1) + C); for (let i = C - 1; i >= 0; i--) rim.push(R * (C + 1) + i); for (let j = R - 1; j >= 0; j--) rim.push(j * (C + 1));
      const first = pos.length / 3; for (const k of rim) { pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); uv.push(uv[k * 2], uv[k * 2 + 1]); skirt.push(Math.min(6, t.d * 0.6)); }
      for (let k = 0; k + 1 < rim.length; k++) idx.push(rim[k], rim[k + 1], first + k, first + k, rim[k + 1], first + k + 1);
    }
    const g = new THREE.BufferGeometry(), p = new THREE.Float32BufferAttribute(pos, 3); g.setAttribute('position', p); g.setAttribute('normal', p.clone()); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); if (this.relief) g.setAttribute('skirt', new THREE.Float32BufferAttribute(skirt, 1));
    // luce, ombre e colore di base sono gli stessi oggetti del corpo: si aggiornano insieme
    const u = { fine: { value: null }, box: { value: new THREE.Vector4() }, fade: { value: 0 } }, m = new THREE.ShaderMaterial({ vertexShader: this.base.vertexShader, fragmentShader: this.base.fragmentShader, defines: { ...this.base.defines, TILED: '', ...(s.mono ? { MONO: '' } : {}), ...(this.relief ? { RELIEF: '' } : {}) }, side: this.relief ? THREE.DoubleSide : THREE.FrontSide });
    m.uniforms = { ...this.base.uniforms, ...u, gain: { value: new THREE.Vector3(...s.gain) }, contrast: { value: s.contrast ?? 1 }, ...(this.relief ?? {}) };
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.scene.add(mesh); return { mesh, u, used: this.frame, born: now, from: '' };
  }
}
