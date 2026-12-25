import type { Look } from './shaders';
/** Aspetto delle lune senza mappa fotografica: superfici generate, con i colori reali indicativi.
 *  look: grana, crateri, linee, deformazione. */
type L = Pick<Look, 'c1' | 'c2' | 'look' | 'rim'>;
export const MOON_LOOKS: Record<number, L> = {
  401: { c1: '#6b5d52', c2: '#8d7b6c', look: [2, 0.6, 0, 0.4] }, 402: { c1: '#83735f', c2: '#a3927b', look: [1.6, 0.3, 0, 0.4] },
  501: { c1: '#d9b53a', c2: '#f3e7a0', look: [3.4, 0.12, -0.9, 1.6] }, 502: { c1: '#e6dcc6', c2: '#a97c56', look: [2.1, 0.02, 0.9, 2.2] }, 503: { c1: '#7d6f62', c2: '#c1b5a5', look: [2.3, 0.35, 0.3, 1.2] }, 504: { c1: '#4f463d', c2: '#7d6f60', look: [3.5, 0.6, 0, 0.8] }, 505: { c1: '#8c4a35', c2: '#b0674b', look: [2, 0.5, 0, 0.4] },
  601: { c1: '#a9a7a3', c2: '#cfccc7', look: [2.4, 0.7, 0, 0.4] }, 602: { c1: '#e9eef2', c2: '#ffffff', look: [2, 0.16, -1.2, 1.4] }, 603: { c1: '#cfcac0', c2: '#ece8df', look: [2.4, 0.45, 0, 0.5] }, 604: { c1: '#b5b1aa', c2: '#e8e5df', look: [2, 0.4, 0.5, 1.2] }, 605: { c1: '#b8b2a8', c2: '#dcd7cd', look: [2.6, 0.5, 0, 0.6] },
  606: { c1: '#d99a3a', c2: '#e6ad52', look: [1.2, 0, 0, 0.3], rim: '#8a6cc0' }, 607: { c1: '#8e7a66', c2: '#b19c84', look: [2.6, 0.7, 0, 0.5] }, 608: { c1: '#3a2c22', c2: '#e3dccf', look: [0.9, 0.35, 0, 0.3] }, 609: { c1: '#3f3a36', c2: '#5d5650', look: [2.4, 0.6, 0, 0.5] },
  701: { c1: '#a7a5a2', c2: '#cfcdc9', look: [2.2, 0.35, 0.5, 1.3] }, 702: { c1: '#5f5d5c', c2: '#7c7a78', look: [2.4, 0.5, 0, 0.6] }, 703: { c1: '#94877c', c2: '#b8aa9d', look: [2.2, 0.4, 0.3, 1] }, 704: { c1: '#81766e', c2: '#a5988d', look: [2.4, 0.5, 0, 0.6] }, 705: { c1: '#9c9a98', c2: '#cccac7', look: [1.8, 0.4, 0.8, 2] },
  801: { c1: '#d9c3b4', c2: '#b9a79c', look: [2.4, 0.06, 0.4, 1.5], rim: '#26303c' }, 802: { c1: '#8b8782', c2: '#a9a49e' }, 808: { c1: '#4e4a47', c2: '#6a6561', look: [2.2, 0.6, 0, 0.4] },
  901: { c1: '#8f8680', c2: '#b4aca4', look: [2, 0.3, 0.3, 1] }
};
export const PLUTO: L = { c1: '#7a4e34', c2: '#ead9c3', look: [1.5, 0.12, 0.15, 1.1], rim: '#31435c' };
export const DEFAULT_MOON: Record<string, L> = {
  mars: { c1: '#7c6e60', c2: '#9b8b79' }, jupiter: { c1: '#5e554d', c2: '#83786d' }, saturn: { c1: '#77716a', c2: '#a19a91' }, uranus: { c1: '#5b5a5a', c2: '#7d7b7a' }, neptune: { c1: '#565452', c2: '#75726f' }, pluto: { c1: '#a59c94', c2: '#cfc7bf' }, earth: {}
};
/** Le mappe sono pubblicate in WebP, piu' leggero: i nomi nel codice restano quelli originali (.jpg, .png). */
export const webp = (name: string): string => name.replace(/\.(jpg|png)$/, '.webp');
/** Corpi con una mappa in public/textures/lune. */
export const MAPPED = new Set([401, 402, 501, 502, 503, 504, 505, 601, 602, 603, 604, 605, 606, 607, 608, 609, 610, 611, 701, 702, 703, 704, 705, 801, 808, 901]);
export const ASTEROID_MAPS: Record<string, string> = { 1: 'ceres', 4: 'vesta', 101955: 'bennu', 136108: 'haumea', 136199: 'eris' };
/** Mappe di fantasia: nessuna sonda ha mai fotografato questi corpi da vicino. */
export const IMAGINED = new Set(['136108', '136199']);
/** Zone mai fotografate, completate da chi ha disegnato la mappa. */
export const PARTIAL = new Set([402, 505, 611, 610, 701, 702, 703, 704, 705, 801, 808, 901]);
export const ASTEROID_LOOK = (cls: string): L => (cls === 'TNO' || cls === 'CEN' ? { c1: '#7c6a5e', c2: '#b9a596', look: [2, 0.25, 0, 0.6] } : cls === 'TJN' ? { c1: '#4b423b', c2: '#6d6157', look: [2.2, 0.5, 0, 0.5] } : { c1: '#6f675e', c2: '#a0968a', look: [2.4, 0.55, 0, 0.5] });
