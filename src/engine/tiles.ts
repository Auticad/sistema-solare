/** Mappe ad alta risoluzione divise in riquadri: dove si trovano e quali servono per la vista attuale. Nessuna dipendenza dalla grafica. */
import { VESTA_SHIFT } from '../data/luoghi';
import type { Vec3 } from './math';

export interface Source {
  /** lato di un riquadro in gradi al livello 0 */ span: number; /** punti per lato */ px: number;
  /** primo livello piu' fine della mappa di base, ultimo livello pubblicato */ z0: number; z1: number;
  /** longitudine della mappa = longitudine nell'app + shift */ shift: number; /** metri per punto della mappa originale */ res: number;
  /** correzione di luminosita' per pareggiare la mappa di base */ gain: Vec3; /** mappa in bianco e nero: il colore viene dalla base */ mono: boolean;
  /** contrasto, 1 se non indicato: il mosaico di Encelado e' molto accentuato */ contrast?: number; credit: string; note?: string; url: (z: number, x: number, y: number) => string;
}
const box = (s: { span: number }, z: number, x: number, y: number) => { const d = s.span / 2 ** z; return { w: -180 + x * d, n: 90 - y * d, d }; };
const trek = (path: string) => (z: number, x: number, y: number) => `https://trek.nasa.gov/tiles/${path}/1.0.0/default/default028mm/${z}/${y}/${x}.jpg`;
const wms = (map: string, layer: string) => (z: number, x: number, y: number) => { const b = box({ span: 180 }, z, x, y); return `https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/${map}_simp_cyl.map&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&SRS=EPSG:4326&STYLES=&FORMAT=image/jpeg&WIDTH=512&HEIGHT=512&LAYERS=${layer}&BBOX=${b.w},${b.n - b.d},${b.w + b.d},${b.n}`; };
const same = (g: number): Vec3 => [g, g, g];
export const SOURCES: Record<string, Source> = {
  'm:301': { span: 180, px: 256, z0: 3, z1: 8, shift: 0, res: 100, gain: same(1.4), mono: true, credit: 'LRO, NASA Moon Trek', url: trek('Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02') },
  mars: { span: 180, px: 256, z0: 3, z1: 7, shift: 0, res: 232, gain: [1.35, 0.97, 0.75], mono: false, credit: 'Viking, NASA Mars Trek', url: trek('Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m') },
  earth: { span: 288, px: 512, z0: 2, z1: 7, shift: 0, res: 500, gain: same(1.4), mono: false, credit: 'Blue Marble, NASA GIBS', note: 'Da vicino le nuvole spariscono per lasciar vedere il suolo.', url: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_ShadedRelief_Bathymetry/default/500m/${z}/${y}/${x}.jpeg` },
  mercury: { span: 180, px: 512, z0: 2, z1: 7, shift: 0, res: 166, gain: same(1.8), mono: true, credit: 'MESSENGER, USGS', url: wms('mercury/mercury', 'MESSENGER') },
  'a:1': { span: 180, px: 512, z0: 1, z1: 5, shift: 0, res: 140, gain: same(0.78), mono: true, credit: 'Dawn, USGS', url: wms('asteroid_belt/ceres', 'Ceres_FC_global') },
  'a:4': { span: 180, px: 512, z0: 1, z1: 5, shift: VESTA_SHIFT, res: 60, gain: same(1.08), mono: true, credit: 'Dawn, USGS', url: wms('asteroid_belt/vesta', 'Dawn_HAMO_global') },
  'm:502': { span: 180, px: 512, z0: 1, z1: 5, shift: 0, res: 500, gain: same(1.12), mono: true, credit: 'Voyager e Galileo, USGS', note: 'Il dettaglio massimo copre solo alcune zone: altrove le sonde sono passate lontano.', url: wms('jupiter/europa', 'GALILEO_VOYAGER') },
  'm:602': { span: 180, px: 512, z0: 1, z1: 4, shift: 0, res: 100, gain: same(1.23), mono: true, contrast: 0.45, credit: 'Cassini, USGS', url: wms('saturn/enceladus', 'CASSINI_100m') },
  pluto: { span: 180, px: 512, z0: 1, z1: 5, shift: 0, res: 300, gain: same(0.72), mono: true, credit: 'New Horizons, USGS', note: 'Nel 2015 New Horizons ha fotografato da vicino una sola faccia: il resto resta sfocato o ricostruito.', url: wms('pluto/pluto', 'NEWHORIZONS_PLUTO_MOSAIC') }
};
export const RAD = Math.PI / 180;
/** Direzione, nel sistema solidale al corpo (x: meridiano zero, z: polo nord), di un punto della superficie. */
export const onBody = (lat: number, lon: number): Vec3 => { const c = Math.cos(lat * RAD); return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)]; };
export interface Tile { key: string; z: number; x: number; y: number; /** ovest e nord in gradi, nelle longitudini dell'app; lato in gradi */ w: number; n: number; d: number; dist: number; /** vicino ai poli i riquadri sono spicchi stretti: ne bastano meno fitti */ thin: number }
export function tileAt(s: Source, z: number, x: number, y: number): Tile { const b = box(s, z, x, y); return { key: `${z}/${x}/${y}`, z, x, y, w: b.w - s.shift, n: b.n, d: b.d, dist: 0, thin: 1 }; }

/** Riquadri da mostrare. cam: posizione della camera nel sistema del corpo, in raggi; fwd: direzione dello sguardo; half: semiangolo del cono visibile;
 *  pxk: punti dello schermo per radiante; tall: di quanto le cime piu' alte spuntano oltre l'orizzonte, in radianti. */
export function choose(s: Source, cam: Vec3, fwd: Vec3, half: number, pxk: number, max = 140, tall = 0): Tile[] {
  const D = Math.hypot(...cam), up: Vec3 = [cam[0] / D, cam[1] / D, cam[2] / D], horizon = Math.acos(Math.min(1, 1 / D)) + tall, out: Tile[] = [], list: Tile[] = [];
  const look = (z: number, x: number, y: number) => {
    const t = tileAt(s, z, x, y); if (t.n <= -90 + 1e-9 || t.w + s.shift >= 180 - 1e-9) return;
    // punto del riquadro piu' vicino alla verticale della camera, e raggio angolare del riquadro
    const la0 = Math.max(-90, t.n - t.d), e = Math.min(t.w + t.d, 180 - s.shift), lat = (t.n + la0) / 2, lon = (t.w + e) / 2, c = onBody(lat, lon);
    const low = la0 <= 0 && t.n >= 0 ? 1 : Math.cos(Math.min(Math.abs(la0), Math.abs(t.n)) * RAD), rad = Math.min(Math.PI, Math.hypot((t.n - la0) / 2, ((e - t.w) / 2) * low) * RAD);
    const off = Math.acos(Math.max(-1, Math.min(1, c[0] * up[0] + c[1] * up[1] + c[2] * up[2]))); if (off - rad > horizon) return;
    if (rad < 0.8) { const v = [c[0] - cam[0], c[1] - cam[1], c[2] - cam[2]], l = Math.hypot(...v), a = Math.acos(Math.max(-1, Math.min(1, (v[0] * fwd[0] + v[1] * fwd[1] + v[2] * fwd[2]) / l))); if (l > rad && a - Math.asin(Math.min(1, rad / l)) > half) return; }
    const near = Math.max(0, off - rad); t.dist = Math.sqrt(Math.max((D - 1) ** 2, D * D + 1 - 2 * D * Math.cos(near))); t.thin = Math.max(0.5, Math.sqrt(low)); list.push(t);
  };
  const fine = (t: Tile) => ((t.d * t.thin * RAD) / s.px / t.dist) * pxk <= 1.25 || t.z >= s.z1;
  const cols = Math.ceil(360 / (s.span / 2 ** s.z0) - 1e-9), rows = Math.ceil(180 / (s.span / 2 ** s.z0) - 1e-9);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) look(s.z0, x, y);
  while (list.length) {
    // prima si dividono i riquadri piu' vicini: se il numero massimo e' raggiunto restano grandi i piu' lontani
    let k = 0; for (let i = 1; i < list.length; i++) if (list[i].dist / list[i].d < list[k].dist / list[k].d) k = i; const t = list.splice(k, 1)[0];
    if (fine(t) || out.length + list.length + 4 > max) out.push(t); else for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) look(t.z + 1, t.x * 2 + i, t.y * 2 + j);
  }
  return out.sort((a, b) => a.dist - b.dist);
}
