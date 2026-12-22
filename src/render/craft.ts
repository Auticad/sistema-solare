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
// Sonde. x: verso la Terra o il Sole (antenna o scudo), il resto e' indicativo ma in scala.
const dish = (d: number): Part[] => [['white', 'cyl', 0.9, 0, 0, 0.35, d, d], ['white', 'cyl', 0.6, 0, 0, 0.35, d * 0.7, d * 0.7], ['foil', 'cyl', 1.7, 0, 0, 0.3, d * 0.12, d * 0.12]];
const voyager = () => build([...dish(3.7), ['foil', 'cyl', -0.3, 0, 0, 0.5, 1.8, 1.8], ['truss', 'box', -0.3, 0, 7.4, 0.12, 0.12, 13], ['truss', 'box', -0.4, 1.6, -1.6, 0.12, 2.4, 0.12], ['truss', 'box', -0.4, 1.2, -1.4, 0.15, 0.15, 2.6], ['white', 'box', -0.4, 1.2, -3, 0.9, 0.7, 0.7], ['truss', 'box', -0.4, -2.2, 0, 0.14, 3, 0.14], ['truss', 'cyl', -0.4, -3.6, 0, 1.6, 0.42, 0.42]]);
const pioneer = () => build([...dish(2.74), ['foil', 'cyl', -0.2, 0, 0, 0.4, 1.4, 1.4], ['truss', 'box', -0.2, 3.8, 0, 0.08, 6.4, 0.08], ['truss', 'box', -0.2, -1, 1.6, 0.08, 0.08, 3], ['truss', 'box', -0.2, -1, -1.6, 0.08, 0.08, 3], ['truss', 'box', -0.2, -1, 3.2, 0.4, 0.5, 0.6], ['truss', 'box', -0.2, -1, -3.2, 0.4, 0.5, 0.6]]);
const horizons = () => build([...dish(2.1), ['gold', 'box', 0, 0, 0, 0.7, 2.1, 2.7], ['truss', 'cyl', 0, 0, 2, 0.42, 0.42, 1.1], ['truss', 'box', 0, 0, 2, 0.4, 0.4, 1.1]]);
const parker = () => build([['white', 'cyl', 1.5, 0, 0, 0.12, 2.3, 2.3], ['truss', 'cyl', 0.9, 0, 0, 1.1, 1.1, 1.1], ['foil', 'cyl', -0.5, 0, 0, 1.7, 1, 1], ['blue', 'box', 0, 0, 1, 0.9, 0.06, 0.9], ['blue', 'box', 0, 0, -1, 0.9, 0.06, 0.9], ['truss', 'box', -2.6, 0, 0, 2.6, 0.07, 0.07]]);
const orbiter = () => build([['truss', 'box', 1.4, 0, 0, 0.3, 3, 2.4], ['foil', 'box', 0, 0, 0, 2.3, 1.8, 1.8], ['blue', 'box', 0, 0, 5.4, 0.08, 1.5, 7.2], ['blue', 'box', 0, 0, -5.4, 0.08, 1.5, 7.2], ['truss', 'box', -3.2, 0, 0, 4.4, 0.09, 0.09]]);
const webb = () => build([['foil', 'box', 0, 0, 0, 0.12, 14.2, 21.2], ['white', 'box', -0.35, 0, 0, 0.1, 13.2, 20], ['foil', 'box', 0.9, 0, 0, 1.4, 2.6, 2.6], ['blue', 'box', 1.2, 0, -4.4, 0.1, 2, 5.8], ['gold', 'box', -4.4, 1.2, 0, 6.5, 0.3, 4], ['gold', 'box', -4.4, 1.2, 0, 4, 0.3, 6.5], ['truss', 'box', -1.6, 0.8, 0, 2.4, 1, 1], ['truss', 'box', -4.4, 4.6, 1.6, 0.1, 6.8, 0.1], ['truss', 'box', -4.4, 4.6, -1.6, 0.1, 6.8, 0.1], ['gold', 'box', -4.4, 8.2, 0, 0.8, 0.12, 0.8]]);
const juice = () => build([...dish(2.5), ['foil', 'box', -1, 0, 0, 2.6, 2.8, 2.4], ...[-1, 1].flatMap((s): Part[] => [['blue', 'box', -1, 0, s * 7.7, 0.08, 2.5, 11.5], ['blue', 'box', -1, 0, s * 9.6, 0.08, 8.6, 2.6]]), ['truss', 'box', -1, 6.6, 0, 0.12, 10.6, 0.12]]);
const clipper = () => build([...dish(3), ['foil', 'box', -1.6, 0, 0, 3.4, 1.6, 1.6], ['blue', 'box', -1.6, 0, 8.4, 0.08, 4.1, 13.6], ['blue', 'box', -1.6, 0, -8.4, 0.08, 4.1, 13.6], ['truss', 'box', -2, 5, 0, 0.12, 8.5, 0.12]]);
const PROBE: Record<string, [() => THREE.Group, number]> = { 'v:-31': [voyager, 0.0075], 'v:-32': [voyager, 0.0075], 'v:-23': [pioneer, 0.005], 'v:-24': [pioneer, 0.005], 'v:-98': [horizons, 0.0025], 'v:-96': [parker, 0.0025], 'v:-144': [orbiter, 0.009], 'v:-170': [webb, 0.012], 'v:-28': [juice, 0.0135], 'v:-159': [clipper, 0.0152] };
export const craftFor = (id: string): THREE.Group => (PROBE[id] ? PROBE[id][0]() : id === 's:25544' ? iss() : id === 's:48274' ? tiangong() : id === 's:20580' ? hubble() : generic());
/** Raggio indicativo in km, per la distanza della camera. */
export const craftSize = (id: string): number => (PROBE[id] ? PROBE[id][1] : id === 's:25544' ? 0.055 : id === 's:48274' ? 0.03 : 0.008);
