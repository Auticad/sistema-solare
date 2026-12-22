import * as THREE from 'three';
import { craftMaterial } from './shaders';
/** Modelli semplificati in scala reale (metri convertiti in km). x: verso del moto, y: verso lo zenit, z: traverso. */
const M = 0.001;
type Part = [mat: keyof typeof COLORS, kind: 'box' | 'cyl', x: number, y: number, z: number, sx: number, sy: number, sz: number];
const COLORS = { white: ['#dfe0dd', 0], gold: ['#a06a2c', 0.7], blue: ['#2f4a86', 0.7], truss: ['#a9adb3', 0], foil: ['#c7c9cd', 0.3] } as const;
function build(parts: Part[]): THREE.Group {
  const g = new THREE.Group(), mats = new Map<string, THREE.ShaderMaterial>();
  for (const [m, kind, x, y, z, sx, sy, sz] of parts) {
    if (!mats.has(m)) mats.set(m, craftMaterial(COLORS[m][0], COLORS[m][1]));
    const geo = kind === 'box' ? new THREE.BoxGeometry(sx, sy, sz) : new THREE.CylinderGeometry(sy / 2, sy / 2, sx, 20).rotateZ(Math.PI / 2);
    const o = new THREE.Mesh(geo, mats.get(m)); o.position.set(x, y, z); o.frustumCulled = false; g.add(o);
  }
  g.scale.setScalar(M); return g;
}
function iss(): THREE.Group {
  const p: Part[] = [['truss', 'box', 0, 4, 0, 4, 4, 94]];
  for (const side of [-1, 1]) for (const z of [34, 47]) for (const x of [-1, 1]) for (const w of [-3.4, 3.4]) p.push(['gold', 'box', x * 20, 4, side * z + w * 0.9, 34, 0.15, 5.2]); // otto pannelli solari
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) p.push(['white', 'box', -13, 2, side * (10 + k * 3.6), 20, 0.15, 3.2]); // radiatori
  p.push(['white', 'cyl', 4, 0, 0, 14, 4.4, 4.4], ['white', 'cyl', 15, 0, 0, 7, 4.4, 4.4], ['white', 'cyl', -9, 0, 0, 12, 4.2, 4.2], ['white', 'cyl', -23, 0, 0, 13, 4.1, 4.1], ['foil', 'cyl', -34, 0, 0, 8, 2.7, 2.7]);
  p.push(['white', 'box', 15, 0, 6, 4.2, 4.2, 7], ['white', 'box', 15, 0, -7.5, 4.4, 4.4, 11], ['foil', 'box', 15, -4.5, 0, 3.4, 5, 3.4], ['blue', 'box', -22, 0, 0, 3, 0.15, 29], ['blue', 'box', -34, 0, 0, 1.6, 0.15, 10.6]);
  return build(p);
}
const tiangong = () => build([['white', 'cyl', 0, 0, 0, 16.6, 4.2, 4.2], ['white', 'box', 7, 0, 11, 4.2, 4.2, 17.9], ['white', 'box', 7, 0, -11, 4.2, 4.2, 17.9], ['blue', 'box', 7, 0, 21, 55, 0.12, 4.4], ['blue', 'box', 7, 0, -21, 55, 0.12, 4.4], ['foil', 'cyl', -13, 0, 0, 10, 3.3, 3.3], ['blue', 'box', -14, 0, 0, 3, 0.12, 15]]);
const hubble = () => build([['foil', 'cyl', 3, 0, 0, 8, 3.1, 3.1], ['foil', 'cyl', -4, 0, 0, 5, 4.2, 4.2], ['gold', 'box', 1, 0, 4.6, 7.1, 0.1, 2.6], ['gold', 'box', 1, 0, -4.6, 7.1, 0.1, 2.6]]);
const generic = () => build([['foil', 'box', 0, 0, 0, 2.6, 2.6, 2.6], ['blue', 'box', 0, 0, 5.6, 2, 0.1, 7.4], ['blue', 'box', 0, 0, -5.6, 2, 0.1, 7.4]]);
export const craftFor = (id: string): THREE.Group => (id === 's:25544' ? iss() : id === 's:48274' ? tiangong() : id === 's:20580' ? hubble() : generic());
/** Raggio indicativo in km, per la distanza della camera. */
export const craftSize = (id: string): number => (id === 's:25544' ? 0.055 : id === 's:48274' ? 0.03 : 0.008);
