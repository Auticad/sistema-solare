import * as THREE from 'three';
import { HEIGHTS, fill, heightAt, levelFor, regionAt, slopes, tilesFor, type HeightSource, type Region } from '../engine/heights';

const N = 640, LANES = 5;
interface Sheet { tex: THREE.DataTexture; at: Region | null; level: number; missing: number; rect: THREE.Vector4; on: { value: number } }

/** Rilievo di un corpo: due ritagli di altezze, uno fine attorno al punto guardato e uno che arriva all'orizzonte. */
export class Relief {
  readonly source: HeightSource; private store = new Map<string, { h: Float32Array | null; used: number; failedAt: number }>(); private busy = new Set<string>(); private wish: [number, number, number][] = [];
  private sheets: Sheet[]; private h = new Float32Array(N * N); private buf = new Float32Array(N * N * 4); private frame = 0; private lastFill = 0; private fails = 0;
  /** quota di rilievo mostrata, da 0 a 1: cresce quando arrivano i dati */ amp = 0;
  readonly uniforms: Record<string, THREE.IUniform>;
  constructor(id: string, private R: number, private lost: () => void) {
    this.source = HEIGHTS[id];
    this.sheets = [0, 1].map(() => { const t = new THREE.DataTexture(new Uint16Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return { tex: t, at: null, level: -1, missing: 1, rect: new THREE.Vector4(0, 0, 1, 1), on: { value: 0 } }; });
    const [a, b] = this.sheets; this.uniforms = { hNear: { value: a.tex }, hFar: { value: b.tex }, rNear: { value: a.rect }, rFar: { value: b.rect }, onNear: a.on, onFar: b.on, lift: { value: 0 }, radius: { value: R }, peak: { value: this.source.high / 1000 }, pit: { value: this.source.low / 1000 } };
  }
  private find = (z: number, y: number, x: number) => { const t = this.store.get(`${z}/${y}/${x}`); if (t) t.used = this.frame; return t?.h ?? undefined; };
  /** Altezza del suolo in km, gia' pesata con la comparsa del rilievo. */
  at(lat: number, lon: number) { return (heightAt(this.source, this.find, lat, lon, Math.max(this.source.min, this.sheets[0].level)) / 1000) * this.amp; }
  get ready() { return !!this.sheets[0].at; }
  get loading() { return this.busy.size > 0; }
  /** lat, lon: punto guardato; near e far: semiampiezze dei due ritagli in gradi. */
  update(lat: number, lon: number, near: number, far: number, gain: number, now: number, dt: number) {
    this.frame++; this.wish = []; const s = this.source;
    [near, far].forEach((half, i) => {
      half = Math.min(90, half); const q = this.sheets[i], r = q.at, dlon = r ? Math.abs((((lon - r.lon) % 360) + 540) % 360 - 180) : 0;
      const stale = !r || half > r.b * 1.02 || (half < r.b * 0.55 && r.b > 0.4) || Math.abs(lat - r.lat) > Math.max(0, r.b - half) + half * 0.22 || (r.a < 180 && dlon > r.a * 0.25);
      const want = stale ? regionAt(lat, lon, half * 1.25) : r, z = levelFor(s, want, i ? N * 0.6 : N), list = tilesFor(want, z); let missing = 0;
      for (const [y, x] of list) { const t = this.store.get(`${z}/${y}/${x}`); if (t?.h) { t.used = this.frame; continue; } missing++; if (!t || now - t.failedAt > 9000) this.wish.push([z, y, x]); }
      if (missing === list.length && z > s.min + 1) for (const [y, x] of tilesFor(want, s.min + 1)) if (!this.store.has(`${s.min + 1}/${y}/${x}`)) this.wish.unshift([s.min + 1, y, x]);
      const some = missing < list.length || tilesFor(want, s.min + 1).every(([y, x]) => this.store.get(`${s.min + 1}/${y}/${x}`)?.h);
      // si ridisegna quando la vista esce dal ritaglio o quando arrivano riquadri nuovi, ma non piu' di qualche volta al secondo
      if (some && (stale ? missing === 0 || now - this.lastFill > 250 : missing !== q.missing && (missing === 0 || now - this.lastFill > 500))) { this.draw(q, want, z); q.missing = missing; this.lastFill = now; }
      q.on.value = q.at ? 1 : 0;
    });
    const goal = this.sheets[1].at && this.sheets[0].at ? 1 : 0; this.amp += Math.sign(goal - this.amp) * Math.min(Math.abs(goal - this.amp), dt / 0.9); this.uniforms.lift.value = this.amp * gain;
    this.pump(now); if (this.store.size > 150) for (const [k, t] of [...this.store].sort((a, b) => a[1].used - b[1].used).slice(0, 40)) if (this.frame - t.used > 3) this.store.delete(k);
  }
  private draw(q: Sheet, r: Region, z: number) {
    fill(this.source, this.find, r, N, z, this.h); slopes(this.h, r, N, this.R, this.buf); const d = q.tex.image.data as unknown as Uint16Array; for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(this.buf[i]);
    q.tex.needsUpdate = true; q.at = r; q.level = z; q.rect.set((r.lon + 180) / 360, (r.lat + 90) / 180, r.a / 360, r.b / 180);
  }
  private pump(now: number) {
    while (this.wish.length) {
      if (this.busy.size >= LANES) break; const [z, y, x] = this.wish.shift()!, k = `${z}/${y}/${x}`; if (this.busy.has(k) || this.store.get(k)?.h) continue; this.busy.add(k);
      this.source.load(z, y, x).then((h) => { this.store.set(k, { h, used: this.frame, failedAt: 0 }); this.fails = 0; }, () => { this.store.set(k, { h: null, used: this.frame, failedAt: now }); if (++this.fails === 3) this.lost(); }).finally(() => { this.busy.delete(k); this.pump(performance.now()); });
    }
  }
  dispose() { for (const s of this.sheets) s.tex.dispose(); this.store.clear(); }
}
