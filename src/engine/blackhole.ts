/** Buchi neri: dati e percorso della luce attorno a un buco nero non rotante. Lunghezze in raggi dell'orizzonte (raggio di Schwarzschild). */
export interface Hole { id: 'sgra' | 'm87'; name: string; where: string; /** masse solari */ mass: number; /** anni luce */ dist: number; photo: string; page: string; credit: string; year: number }
export const HOLES: Hole[] = [
  { id: 'sgra', name: 'Sagittarius A*', where: 'centro della Via Lattea', mass: 4.3e6, dist: 26600, photo: 'https://cdn.eso.org/images/screen/eso2208-eht-mwa.jpg', page: 'https://www.eso.org/public/images/eso2208-eht-mwa/', credit: 'EHT Collaboration', year: 2022 },
  { id: 'm87', name: 'M87*', where: 'centro della galassia M87, nella Vergine', mass: 6.5e9, dist: 55e6, photo: 'https://cdn.eso.org/images/screen/eso1907a.jpg', page: 'https://www.eso.org/public/images/eso1907a/', credit: 'EHT Collaboration', year: 2019 }
];
const AU = 149597870.7, LY = 9.4607e12;
/** Raggio dell'orizzonte in km: 2GM/c^2, cioe' 2,953 km per massa solare. */
export const horizonKm = (mass: number) => 2.95325 * mass;
/** L'ombra vista da lontano ha raggio radice di 27 mezzi volte l'orizzonte: la luce che passa piu' vicino viene catturata. */
export const SHADOW = Math.sqrt(27) / 2;
export const facts = (h: Hole) => { const rs = horizonKm(h.mass); return { rsKm: rs, rsAu: rs / AU, shadowAu: (SHADOW * rs) / AU, /** diametro apparente dell'ombra, milionesimi di secondo d'arco */ microarcsec: ((2 * SHADOW * rs) / (h.dist * LY)) * 206264806247 }; };
/** Orbita stabile piu' interna e bordo esterno del disco usati nella simulazione. */
export const DISK = { inner: 3, outer: 13 };
/** Passo di integrazione alla distanza r: corto vicino al buco nero, lungo lontano. Lo shader usa la stessa regola. */
export const stepAt = (r: number) => Math.max(0.02, 0.1 * (r - 0.95));
/** Accelerazione che riproduce il percorso esatto della luce: -3/2 h^2 x / r^5, con h momento angolare del raggio. */
export function bend(b: number, far = 400): number | null {
  let x = -far, y = b, vx = 1, vy = 0, turned = 0; const h2 = b * b;
  for (let i = 0; i < 200000; i++) {
    const r = Math.hypot(x, y); if (r < 1) return null; if (r > far * 1.001 && x * vx + y * vy > 0) return turned;
    const dt = stepAt(r), k = (-1.5 * h2) / r ** 5, mx = x + (vx * dt) / 2, my = y + (vy * dt) / 2, mvx = vx + (k * x * dt) / 2, mvy = vy + (k * y * dt) / 2, rm = Math.hypot(mx, my), km = (-1.5 * h2) / rm ** 5, a0 = Math.atan2(vy, vx);
    x += mvx * dt; y += mvy * dt; vx += km * mx * dt; vy += km * my * dt; let d = Math.atan2(vy, vx) - a0; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; turned -= d;
  }
  return null;
}
