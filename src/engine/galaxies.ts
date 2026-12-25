/** Nove galassie vicine: dati e modelli a punti. Nessuna dipendenza dalla grafica.
 *  I modelli sono ricostruzioni: tipo, dimensioni, inclinazione e struttura (bracci, barra, anelli, fasce di polvere, compagne) seguono le osservazioni,
 *  i singoli punti sono indicativi. Lunghezze in kiloparsec, piano del disco = xy, come per la Via Lattea. */
import { KPC, bag, build, eqToGal, rng, smooth, type Cloud, type Mark } from './milkyway';
import { RAD, fromRaDec, type Vec3 } from './math';
import catalog from '../data/galassie.json';

type RGB = readonly [number, number, number];
const WARM: RGB = [1, 0.86, 0.66], BLUE: RGB = [0.62, 0.76, 1], GOLD: RGB = [1, 0.78, 0.5], PINK: RGB = [1, 0.36, 0.55], WHITE: RGB = [1, 0.92, 0.8], PALE: RGB = [0.8, 0.87, 1];
interface Frame { at: Vec3; rx: number; rz: number }
interface Spiral { arms: number; /** inclinazione della spirale, gradi */ pitch: number; Rin: number; Rout: number; phase: number; width: number; n: number; dir?: 1 | -1; hz?: number; dust?: number; pink?: number; /** quanto si allarga verso l'esterno */ grow?: number; /** lunghezza relativa di ciascun braccio */ reach?: number[]; fade?: number }

/** Attrezzi per comporre una galassia: ogni metodo aggiunge una componente. */
export class Maker {
  private stars; private dustBag; private r; private f: Frame = { at: [0, 0, 0], rx: 0, rz: 0 };
  constructor(seed: number, private amount: number, /** misura dei punti: 1 per una galassia di 16 kpc di raggio */ private unit: number) { this.r = rng(seed); this.stars = bag(Math.round(300000 * amount) + 4000); this.dustBag = bag(Math.round(70000 * amount) + 1000); }
  private N(n: number) { return Math.round(n * this.amount); }
  /** Le componenti aggiunte dentro `body` sono spostate e ruotate (attorno a x, poi attorno a z; radianti). */
  frame(f: Partial<Frame>, body: () => void) { const old = this.f; this.f = { at: [0, 0, 0], rx: 0, rz: 0, ...f }; body(); this.f = old; }
  private out(p: Vec3): Vec3 { const { at, rx, rz } = this.f, cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz), y = p[1] * cx - p[2] * sx, z = p[1] * sx + p[2] * cx; return [at[0] + p[0] * cz - y * sz, at[1] + p[0] * sz + y * cz, at[2] + z]; }
  star(p: Vec3, c: RGB, a: number, s: number) { this.stars.put(this.out(p), c, a, s * this.unit); }
  dark(p: Vec3, a: number, s: number) { this.dustBag.put(this.out(p), [0, 0, 0], a, s * this.unit); }
  each(n: number, f: (r: { u: () => number; g: () => number }) => void) { for (let i = this.N(n); i > 0; i--) f(this.r); }
  /** Disco con densita' che cala in modo esponenziale: scala Rd, bordo Rmax, spessore hz. */
  disc(n: number, Rd: number, Rmax: number, hz: number, c: RGB, a: number, s = 0.2) {
    this.each(n, (r) => { let R = 0; do R = -Rd * Math.log(1 - r.u()) - Rd * Math.log(1 - r.u()); while (R > Rmax); const f = r.u() * 2 * Math.PI; this.star([R * Math.cos(f), R * Math.sin(f), hz * r.g()], c, a * smooth(Rmax, Rmax * 0.8, R), s * (0.75 + 0.5 * r.u())); });
  }
  /** Sferoide di stelle vecchie (profilo di Hernquist): raggio di scala a, schiacciamento q lungo z. */
  spheroid(n: number, a: number, rmax: number, q: number, c: RGB, alpha: number, s: number) {
    this.each(n, (r) => { let d = 0; do { const w = Math.sqrt(r.u()); d = (a * w) / (1 - w); } while (!(d < rmax)); const v: Vec3 = [r.g(), r.g(), r.g()], l = Math.hypot(...v) || 1; this.star([(v[0] / l) * d, (v[1] / l) * d, (v[2] / l) * d * q], c, alpha, s * (0.75 + 0.5 * r.u())); });
  }
  /** Bracci a spirale logaritmica: stelle giovani azzurre sulla cresta, stelle piu' vecchie attorno, nubi rosate di idrogeno, polvere sul bordo interno. */
  spiral(o: Spiral) {
    const K = 400, t = Math.tan(o.pitch * RAD), dir = o.dir ?? 1, hz = o.hz ?? 0.07, grow = o.grow ?? 0.5, fade = o.fade ?? o.Rout;
    for (let j = 0; j < o.arms; j++) {
      const Rout = o.Rout * (o.reach?.[j] ?? 1), top = Math.log(Rout / o.Rin) / t, cdf = new Float64Array(K + 1), R = (th: number) => o.Rin * Math.exp(t * th);
      for (let i = 0; i < K; i++) { const th = ((i + 0.5) / K) * top, x = R(th); cdf[i + 1] = cdf[i] + x * Math.exp(-(x - o.Rin) / fade) * smooth(Rout, Rout * 0.82, x) * (0.5 + 0.5 * Math.sin(th * 3.1 + j * 1.7) ** 2); }
      const pick = (r: { u: () => number }) => { const x = r.u() * cdf[K]; let lo = 0, hi = K; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cdf[m] <= x) lo = m; else hi = m; } return ((lo + r.u()) / K) * top; };
      const at = (th: number, dR: number, z: number): Vec3 => { const x = R(th) + dR, f = o.phase + (2 * Math.PI * j) / o.arms + dir * th; return [x * Math.cos(f), x * Math.sin(f), z]; }, w = (th: number) => o.width * (R(th) / o.Rin) ** grow, share = (o.reach?.[j] ?? 1) / o.arms;
      this.each(o.n * share, (r) => { const th = pick(r); this.star(at(th + (r.g() * 0.3 * w(th)) / R(th), r.g() * w(th), hz * r.g()), BLUE, 0.085, 0.11 + 0.09 * r.u()); });
      this.each(o.n * share * 0.4, (r) => { const th = pick(r); this.star(at(th, r.g() * w(th) * 1.9, hz * 2.2 * r.g()), WARM, 0.06, 0.16 + 0.08 * r.u()); });
      this.each(o.n * share * (o.pink ?? 0.04), (r) => { const th = pick(r); this.star(at(th, r.g() * w(th) * 0.6, hz * 0.6 * r.g()), PINK, 0.5, 0.075 + 0.04 * r.u()); });
      this.each(o.n * share * (o.dust ?? 0.27), (r) => { const th = pick(r); this.dark(at(th, -1.3 * w(th) + r.g() * w(th) * 0.7, hz * 0.65 * r.g()), 0.11, 0.2 + 0.14 * r.u()); });
    }
  }
  bar(n: number, half: number, wide: number, hz: number, c: RGB, a: number) { this.each(n, (r) => { const u = r.g() * half * 0.46; if (Math.abs(u) > half * 1.05) return; this.star([u, r.g() * wide, r.g() * hz], c, a, 0.15 + 0.08 * r.u()); }); }
  ring(n: number, R: number, w: number, hz: number, c: RGB, a: number, s: number) { this.each(n, (r) => { const x = R + r.g() * w, f = r.u() * 2 * Math.PI; this.star([x * Math.cos(f), x * Math.sin(f), hz * r.g()], c, a, s * (0.8 + 0.4 * r.u())); }); }
  dustRing(n: number, R: number, w: number, hz: number, a: number, s: number) { this.each(n, (r) => { const x = R + r.g() * w, f = r.u() * 2 * Math.PI; this.dark([x * Math.cos(f), x * Math.sin(f), hz * r.g()], a, s * (0.8 + 0.4 * r.u())); }); }
  blob(n: number, at: Vec3, rad: number, c: RGB | null, a: number, s: number) { this.each(n, (r) => { const p: Vec3 = [at[0] + r.g() * rad, at[1] + r.g() * rad, at[2] + r.g() * rad * 0.6]; if (c) this.star(p, c, a, s); else this.dark(p, a, s); }); }
  /** Ammassi globulari: punti compatti e luminosi sparsi nell'alone. Il numero non dipende dalla quantita' richiesta. */
  globulars(n: number, rmax: number) { for (let i = 0; i < n; i++) { const d = 0.6 + rmax * this.r.u() ** 2.4, v: Vec3 = [this.r.g(), this.r.g(), this.r.g()], l = Math.hypot(...v) || 1; this.star([(v[0] / l) * d, (v[1] / l) * d, (v[2] / l) * d], [1, 0.9, 0.72], 0.7, 0.06); } }
  /** Coda di marea: una scia che parte dal bordo di un disco, si allarga e si incurva. Angoli in gradi. */
  tail(n: number, from: Vec3, R0: number, L: number, phi: number, sweep: number, lift: number) {
    this.each(n, (r) => { const t = r.u() ** 1.15, R = R0 + L * t, f = (phi + sweep * t ** 0.85) * RAD, w = 0.5 + 2.2 * t; this.star([from[0] + R * Math.cos(f) + r.g() * w, from[1] + R * Math.sin(f) + r.g() * w, from[2] + lift * t * t + r.g() * w * 0.6], PALE, 0.04, 0.3 + 0.2 * r.u()); });
    const f = (phi + sweep) * RAD; this.blob(n * 0.04, [from[0] + (R0 + L) * Math.cos(f), from[1] + (R0 + L) * Math.sin(f), from[2] + lift], 1.6, PALE, 0.07, 0.3);
  }
  done(): { stars: Cloud; dust: Cloud } { return { stars: this.stars.done(), dust: this.dustBag.done() }; }
}

export interface Galaxy {
  id: string; name: string; catalog: string; kind: string; where: string; /** ascensione retta e declinazione J2000, gradi */ ra: number; dec: number; /** anni luce */ dist: number; /** diametro, anni luce */ size: number;
  /** inclinazione del disco vista dalla Terra, gradi (0 = di faccia); null se non c'e' un disco */ tilt: number | null; /** raggio da inquadrare, kpc */ span: number; /** identificativo dell'immagine nell'archivio ESA/Hubble */ pic: string; credit: string; shows: string; about: string;
  marks: [string, Vec3][]; /** misura dei punti, se diversa da quella ricavata dal diametro */ unit?: number; make: (m: Maker) => void;
}
const RADIUS = (g: { size: number }) => g.size / 2 / KPC;
/** Getto di M87: direzione nel modello e lunghezza in kpc (circa 5000 anni luce). */
export const JET = { dir: [0.92, 0.36, 0.16] as Vec3, len: 1.5 };

export const GALAXIES: Galaxy[] = [
  { id: 'm31', name: 'Andromeda', catalog: 'M31', kind: 'spirale', where: 'Andromeda', ra: 10.6847, dec: 41.2687, dist: 2.53e6, size: 152000, tilt: 77, span: 25, pic: 'heic1502a', credit: 'NASA, ESA, J. Dalcanton, B. F. Williams, L. C. Johnson (University of Washington), the PHAT team, R. Gendler', shows: 'un tratto del disco, lungo oltre 40.000 anni luce',
    about: "La grande galassia più vicina, visibile a occhio nudo sotto un cielo buio. Ha un anello di stelle giovani a circa 33.000 anni luce dal centro e due compagne ellittiche, M32 e M110. Si sta avvicinando alla Via Lattea.",
    marks: [['M32', [1.5, -5.5, 2]], ['M110', [-7, 13, -3]], ['Anello di stelle giovani', [0, -10, 0]]],
    make: (m) => {
      m.spheroid(26000, 1.1, 9, 0.62, GOLD, 0.05, 0.16); m.disc(70000, 5.5, 24, 0.3, WARM, 0.045);
      m.ring(15000, 10, 0.9, 0.08, BLUE, 0.08, 0.13); m.ring(700, 10, 0.7, 0.05, PINK, 0.5, 0.08); m.ring(7000, 15, 1.3, 0.1, BLUE, 0.07, 0.13);
      m.spiral({ arms: 2, pitch: 8, Rin: 4, Rout: 21, phase: 0, width: 0.55, n: 14000, dust: 0.35 });
      m.dustRing(9000, 9.1, 0.7, 0.05, 0.12, 0.3); m.dustRing(5000, 14, 1, 0.06, 0.1, 0.35); m.dustRing(3000, 5.5, 0.6, 0.05, 0.1, 0.3);
      m.frame({ at: [1.5, -5.5, 2] }, () => m.spheroid(5000, 0.22, 2.5, 0.8, GOLD, 0.08, 0.1)); m.frame({ at: [-7, 13, -3], rz: 0.6 }, () => m.spheroid(7000, 0.9, 6, 0.55, WARM, 0.045, 0.2));
    } },
  { id: 'm33', name: 'Triangolo', catalog: 'M33', kind: 'spirale a bracci larghi e frammentati', where: 'Triangolo', ra: 23.4621, dec: 30.6599, dist: 2.8e6, size: 60000, tilt: 54, span: 10, pic: 'heic1901a', credit: 'NASA, ESA, M. Durbin, J. Dalcanton, B. F. Williams (University of Washington)', shows: 'la zona centrale, in un mosaico di 54 riprese',
    about: "La terza galassia del Gruppo Locale per grandezza, dopo Andromeda e la Via Lattea. Non ha un rigonfiamento centrale evidente. Ospita NGC 604, una delle più grandi regioni di formazione stellare conosciute nelle galassie vicine.",
    marks: [['NGC 604', [-2.6, 2.4, 0]]],
    make: (m) => {
      m.disc(60000, 1.9, 9.5, 0.2, WARM, 0.045); m.spheroid(1500, 0.12, 1, 0.8, GOLD, 0.08, 0.1);
      m.spiral({ arms: 2, pitch: 32, Rin: 0.6, Rout: 8.5, phase: 0.4, width: 0.22, n: 20000, pink: 0.07, dust: 0.18, grow: 0.7 });
      m.spiral({ arms: 5, pitch: 38, Rin: 1.5, Rout: 8, phase: 1.3, width: 0.2, n: 6000, pink: 0.08, dust: 0.1, grow: 0.8, reach: [1, 0.7, 0.9, 0.6, 0.8] });
      m.blob(400, [-2.6, 2.4, 0], 0.13, PINK, 0.6, 0.09); m.blob(500, [-2.6, 2.4, 0], 0.2, BLUE, 0.1, 0.1);
    } },
  { id: 'cena', name: 'Centaurus A', catalog: 'NGC 5128', kind: 'ellittica attraversata da una fascia di polvere', where: 'Centauro', ra: 201.3651, dec: -43.0191, dist: 12e6, size: 60000, tilt: 75, span: 16, unit: 1.3, pic: 'heic1110a', credit: 'NASA, ESA, the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration; R. O’Connell (University of Virginia), WFC3 Scientific Oversight Committee', shows: 'la fascia di polvere al centro, vista da vicino',
    about: "Una galassia ellittica che ha inglobato una spirale: ne resta la fascia di polvere deformata, piena di stelle appena nate. È la galassia attiva più vicina: dal buco nero centrale partono getti visibili in onde radio e raggi X, non rappresentati qui.",
    marks: [['Fascia di polvere', [6.5, 0, 0]]],
    make: (m) => {
      m.spheroid(150000, 4.5, 26, 1.14, WARM, 0.04, 0.3);
      const bend = (R: number, f: number) => 0.15 * R * Math.sin(f + R * 0.32) * (R / 7);
      m.each(11000, (r) => { const R = 7 * r.u() ** 0.8, f = r.u() * 2 * Math.PI; m.dark([R * Math.cos(f), R * Math.sin(f), bend(R, f) + 0.16 * r.g()], 0.1, 0.26 + 0.2 * r.u()); });
      m.each(7000, (r) => { const R = 2 + 5.6 * Math.sqrt(r.u()), f = r.u() * 2 * Math.PI; m.star([R * Math.cos(f), R * Math.sin(f), bend(R, f) + 0.2 * r.g()], BLUE, 0.085, 0.12 + 0.08 * r.u()); });
      m.each(600, (r) => { const R = 2 + 5.4 * Math.sqrt(r.u()), f = r.u() * 2 * Math.PI; m.star([R * Math.cos(f), R * Math.sin(f), bend(R, f) + 0.14 * r.g()], PINK, 0.5, 0.08); });
      m.globulars(300, 20);
    } },
  { id: 'm101', name: 'Girandola', catalog: 'M101', kind: 'spirale vista di faccia', where: 'Orsa Maggiore', ra: 210.8024, dec: 54.3488, dist: 22.7e6, size: 170000, tilt: 18, span: 28, pic: 'heic0602a', credit: 'ESA e NASA; K. D. Kuntz (GSFC), F. Bresolin (University of Hawaii), J. Trauger (JPL), J. Mould (NOAO), Y.-H. Chu (University of Illinois)', shows: "l'intera galassia",
    about: "Quasi il doppio della Via Lattea e vista quasi esattamente di faccia. I bracci sono asimmetrici, più lunghi da un lato: l'effetto di incontri ravvicinati con le galassie compagne. Nei bracci esterni brillano enormi nubi di idrogeno.",
    marks: [],
    make: (m) => {
      m.spheroid(6000, 0.5, 4, 0.7, GOLD, 0.06, 0.14);
      m.frame({ at: [1.6, -1.1, 0] }, () => { m.disc(60000, 5.2, 26, 0.3, WARM, 0.045); });
      m.spiral({ arms: 3, pitch: 24, Rin: 1.6, Rout: 24, phase: 0.3, width: 0.5, n: 34000, pink: 0.08, dust: 0.25, grow: 0.6, reach: [1, 0.7, 0.84] });
      m.spiral({ arms: 2, pitch: 30, Rin: 6, Rout: 22, phase: 2.2, width: 0.5, n: 7000, pink: 0.1, dust: 0.1, reach: [1, 0.7] });
    } },
  { id: 'm51', name: 'Vortice', catalog: 'M51', kind: 'spirale a due bracci, con una compagna', where: 'Cani da Caccia', ra: 202.4696, dec: 47.1952, dist: 25e6, size: 76000, tilt: 22, span: 15, pic: 'heic0506a', credit: 'NASA, ESA, S. Beckwith (STScI), The Hubble Heritage Team (STScI/AURA)', shows: "l'intera galassia con la compagna",
    about: "Il modello di spirale per eccellenza: due bracci netti, bordati di polvere e punteggiati di nubi rosate. La compagna NGC 5195 le è passata accanto e ora sta dietro la punta di un braccio: l'incontro ha reso i bracci così marcati. Fu la prima galassia in cui si riconobbe una spirale, nel 1845.",
    marks: [['NGC 5195', [8.7, 10.3, -2.5]]],
    make: (m) => {
      m.disc(45000, 2.6, 11, 0.22, WARM, 0.045); m.spheroid(8000, 0.35, 3, 0.7, GOLD, 0.06, 0.12);
      m.spiral({ arms: 2, pitch: 19, Rin: 1, Rout: 11.5, phase: 0, width: 0.32, n: 42000, pink: 0.09, dust: 0.4, grow: 0.55, fade: 9, reach: [1, 0.88] });
      m.frame({ at: [8.7, 10.3, -2.5], rx: 0.5, rz: 0.9 }, () => { m.spheroid(16000, 0.55, 5, 0.6, GOLD, 0.05, 0.16); });
      m.each(1500, (r) => { const t = r.u(); m.dark([7.2 + 2.6 * t + 0.25 * r.g(), 8.6 + 2.2 * t + 0.25 * r.g(), -1.2 + 0.2 * r.g()], 0.13, 0.22); });
    } },
  { id: 'm104', name: 'Sombrero', catalog: 'M104', kind: 'spirale vista quasi di taglio', where: 'Vergine', ra: 189.9976, dec: -11.6231, dist: 31.1e6, size: 50000, tilt: 84, span: 11, unit: 1, pic: 'opo0328a', credit: 'NASA/ESA, The Hubble Heritage Team (STScI/AURA)', shows: "l'intera galassia",
    about: "Un rigonfiamento centrale enorme e luminoso, tagliato da un anello scuro di polvere: visto quasi di taglio ricorda un cappello a tesa larga. Ha circa 2000 ammassi globulari, una decina di volte quelli della Via Lattea.",
    marks: [['Anello di polvere', [0, -7, 0]]],
    make: (m) => {
      m.spheroid(140000, 3.2, 18, 0.78, WHITE, 0.04, 0.3); m.disc(14000, 2.6, 8, 0.1, WARM, 0.04, 0.16);
      m.dustRing(26000, 7, 0.5, 0.06, 0.2, 0.3); m.dustRing(6000, 5.6, 0.4, 0.05, 0.1, 0.28); m.ring(5000, 7.3, 0.6, 0.08, BLUE, 0.05, 0.13); m.globulars(500, 18);
    } },
  { id: 'm87', name: 'M87', catalog: 'M87, Virgo A', kind: 'ellittica gigante', where: 'Vergine', ra: 187.7059, dec: 12.3911, dist: 55e6, size: 120000, tilt: null, span: 24, unit: 1.6, pic: 'heic0815f', credit: 'NASA, ESA, the Hubble Heritage Team (STScI/AURA); P. Cote (Herzberg Institute of Astrophysics), E. Baltz (Stanford University)', shows: "il centro della galassia con il getto e gli ammassi globulari",
    about: "La galassia dominante dell'ammasso della Vergine: migliaia di miliardi di stelle vecchie, senza disco né bracci, e circa 13.000 ammassi globulari. Dal buco nero centrale, il primo mai fotografato, parte un getto di plasma lungo circa 5000 anni luce.",
    marks: [['Getto', [JET.dir[0] * JET.len, JET.dir[1] * JET.len, JET.dir[2] * JET.len]]],
    make: (m) => {
      m.spheroid(170000, 7, 42, 0.94, [1, 0.84, 0.6], 0.03, 0.3); m.globulars(1800, 40); m.blob(60, [0, 0, 0], 0.04, WHITE, 0.5, 0.4);
      // getto: nodi luminosi lungo una linea sottile
      const d = JET.dir, n = Math.hypot(...d), knots = [0.06, 0.3, 0.52, 0.56, 0.72, 0.9];
      m.each(700, (r) => { const t = r.u() < 0.6 ? knots[Math.floor(r.u() * knots.length)] + 0.025 * r.g() : r.u(); if (t < 0 || t > 1) return; const k = (t * JET.len) / n, w = 0.012 + 0.02 * t; m.star([d[0] * k + r.g() * w, d[1] * k + r.g() * w, d[2] * k + r.g() * w], [0.72, 0.84, 1], 0.5, 0.035); });
    } },
  { id: 'n1300', name: 'NGC 1300', catalog: 'NGC 1300', kind: 'spirale barrata', where: 'Eridano', ra: 49.921, dec: -19.4111, dist: 60e6, size: 110000, tilt: 35, span: 19, pic: 'opo0501a', credit: 'NASA, ESA, The Hubble Heritage Team (STScI/AURA)', shows: "l'intera galassia",
    about: "L'esempio più netto di spirale barrata: una barra dritta di stelle attraversa il centro e i due bracci partono dalle sue estremità. Lungo la barra corrono due strisce di polvere che portano gas verso il nucleo, dove si avvolge una piccola spirale.",
    marks: [['Barra', [0, -1.6, 0]]],
    make: (m) => {
      m.disc(45000, 4.2, 16.5, 0.28, WARM, 0.04); m.spheroid(9000, 0.45, 3.5, 0.7, GOLD, 0.06, 0.13); m.bar(22000, 6.5, 0.75, 0.35, GOLD, 0.045); m.ring(1500, 0.5, 0.08, 0.03, BLUE, 0.2, 0.06);
      m.spiral({ arms: 2, pitch: 11, Rin: 6.5, Rout: 15.5, phase: 0, width: 0.5, n: 30000, pink: 0.1, dust: 0.3, fade: 30 });
      m.blob(700, [6.5, 0.4, 0], 0.5, PINK, 0.4, 0.08); m.blob(700, [-6.5, -0.4, 0], 0.5, PINK, 0.4, 0.08);
      // due strisce di polvere lungo la barra, una per lato
      m.each(2600, (r) => { const t = r.u(), side = r.u() < 0.5 ? 1 : -1; m.dark([side * (0.3 + 6.1 * t) + 0.15 * r.g(), side * (0.1 + 0.38 * t) + 0.14 * r.g(), 0.04 * r.g()], 0.07, 0.2); });
    } },
  { id: 'antenne', name: 'Antenne', catalog: 'NGC 4038 e NGC 4039', kind: 'due spirali in collisione', where: 'Corvo', ra: 180.4708, dec: -18.8694, dist: 75e6, size: 360000, tilt: null, span: 27, unit: 1, pic: 'heic0615a', credit: 'NASA, ESA, the Hubble Heritage Team (STScI/AURA)-ESA/Hubble Collaboration; B. Whitmore (STScI)', shows: 'i due corpi centrali, senza le code',
    about: "Due spirali che si stanno fondendo da alcune centinaia di milioni di anni. L'urto comprime il gas e accende miliardi di stelle nuove; la gravità ha strappato due lunghe code di stelle, le «antenne» che danno il nome alla coppia. È un'anteprima di ciò che accadrà fra la Via Lattea e Andromeda.",
    marks: [['NGC 4038', [0, 3.2, 0]], ['NGC 4039', [1.5, -3.6, 0.8]], ['Coda di marea', [2, 22, 1.5]]],
    make: (m) => {
      const A: Vec3 = [0, 3.2, 0], B: Vec3 = [1.5, -3.6, 0.8];
      m.frame({ at: A, rx: 0.5, rz: 0.3 }, () => { m.disc(34000, 2.1, 8.5, 0.35, WARM, 0.045); m.spheroid(6000, 0.4, 2.5, 0.7, GOLD, 0.06, 0.12); m.spiral({ arms: 2, pitch: 28, Rin: 0.8, Rout: 7.5, phase: 0.5, width: 0.4, n: 18000, pink: 0.14, dust: 0.3, hz: 0.15 }); });
      m.frame({ at: B, rx: -0.7, rz: 2 }, () => { m.disc(24000, 1.8, 7, 0.35, GOLD, 0.045); m.spheroid(7000, 0.4, 2.5, 0.7, GOLD, 0.06, 0.12); m.spiral({ arms: 2, pitch: 30, Rin: 0.8, Rout: 5, phase: 1, width: 0.4, n: 8000, pink: 0.1, dust: 0.3, hz: 0.15 }); });
      // zona di sovrapposizione: polvere e stelle appena nate
      m.blob(4500, [1.4, -0.4, 0.4], 1.5, null, 0.12, 0.3); m.blob(600, [1.2, -0.3, 0.3], 1.4, PINK, 0.5, 0.08); m.blob(3500, [1, -0.2, 0.3], 1.6, BLUE, 0.085, 0.13);
      m.tail(9000, A, 4, 30, 125, -75, 5); m.tail(12000, B, 3, 38, -140, 95, -5);
    } }
];
export const galaxy = (id: string) => GALAXIES.find((g) => g.id === id)!;
export const photoOf = (g: Galaxy) => ({ src: `https://cdn.esahubble.org/archives/images/screen/${g.pic}.jpg`, page: `https://esahubble.org/images/${g.pic}/` });
/** Costruisce stelle e polvere di una galassia. `amount` scala il numero dei punti. */
export function buildGalaxy(g: Galaxy, amount = 1, seed = 11): { stars: Cloud; dust: Cloud } { const m = new Maker(seed + g.id.length * 31 + g.dist / 1e6, amount, g.unit ?? Math.max(0.6, RADIUS(g) / 16)); g.make(m); return m.done(); }
export const galaxyMarks = (g: Galaxy): Mark[] => g.marks.map(([name, at], i) => ({ id: `${g.id}:${i}`, name, at, rank: 2 + i, from: 0, to: 1e12 }));

/** Mappa: posizione rispetto al Sole in coordinate galattiche, anni luce. */
export const mapPlace = (g: { ra: number; dec: number; dist: number }): Vec3 => { const d = eqToGal(fromRaDec(g.ra, g.dec)); return [d[0] * g.dist, d[1] * g.dist, d[2] * g.dist]; };
/** Assi del disco nella mappa: vista dal Sole la galassia ha la sua inclinazione vera; l'angolo attorno alla linea di vista e' convenzionale. */
export function mapFrame(g: Galaxy): [Vec3, Vec3, Vec3] {
  const d = eqToGal(fromRaDec(g.ra, g.dec)), i = (g.tilt ?? 40) * RAD, cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
  const e = unit(cross(d, Math.abs(d[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1])), n = unit([-d[0] * Math.cos(i) + e[0] * Math.sin(i), -d[1] * Math.cos(i) + e[1] * Math.sin(i), -d[2] * Math.cos(i) + e[2] * Math.sin(i)]), x = unit(cross(e, n)), y = cross(n, x);
  return [x, y, n];
}
/** Entro questa distanza, in anni luce, una galassia fa parte del Gruppo Locale: sulla mappa si ingrandisce meno, per non coprire le vicine. */
export const LOCAL = 4e6;
/** Nomi sulla mappa, in kpc: la Via Lattea al centro, le altre dove stanno davvero. */
export const MAP_MARKS: Mark[] = [{ id: 'map:via', name: 'Via Lattea', at: [0, 0, 0], rank: 0, from: 0, to: 1e12, go: 'via' }, ...GALAXIES.map((g, i): Mark => { const p = mapPlace(g); return { id: `map:${g.id}`, name: g.name, at: [p[0] / KPC, p[1] / KPC, p[2] / KPC], rank: 2 + i, from: 0, to: g.dist < LOCAL ? 6e7 : 1e12, go: g.id, below: true }; }),
  ...[2.5, 10, 25, 50, 75].map((R, i): Mark => ({ id: `map:r${i}`, name: `${String(R).replace('.', ',')} milioni di anni luce`, at: [(Math.cos(250 * RAD) * R * 1e6) / KPC, (Math.sin(250 * RAD) * R * 1e6) / KPC, 0], rank: 30 + i, from: R * 1.2e6, to: R * 1.6e7 }))];
/** Catalogo delle galassie vicine: Local Volume Database (Pace 2025, CC0). Da qui vengono anche le distanze di Andromeda, Triangolo, Centaurus A, Girandola e Sombrero. */
export const CATALOG = { source: catalog.fonte, url: catalog.indirizzo, version: catalog.versione, date: catalog.estratte };
const MODELLED = new Set(['m_031', 'm_033', 'ngc_5128', 'm_101', 'ngc_4594']);
export interface Neighbor { key: string; name: string; /** posizione in anni luce, coordinate galattiche */ at: Vec3; dist: number; /** magnitudine apparente */ mag: number | null; ref: string }
/** Galassie luminose entro circa 40 milioni di anni luce, oltre alle nove ricostruite. */
export const NEIGHBORS: Neighbor[] = (catalog.grandi as [string, string, number, number, number, number | null, string, string][]).filter((g) => !MODELLED.has(g[0]) && g[4] > 1).map(([key, name, ra, dec, mly, mag, ref]) => ({ key, name, at: mapPlace({ ra, dec, dist: mly * 1e6 }), dist: mly * 1e6, mag, ref })).sort((a, b) => (a.mag ?? 99) - (b.mag ?? 99));
export interface Dwarf { name: string; host: string; at: Vec3; dist: number; /** magnitudine assoluta */ mv: number | null }
/** Galassie nane con una distanza misurata: ogni punto della mappa e' una galassia vera. */
export const DWARFS: Dwarf[] = (catalog.nane as [string, string, number, number, number, number | null, string][]).map(([name, host, ra, dec, mly, mv]) => ({ name, host, at: mapPlace({ ra, dec, dist: mly * 1e6 }), dist: mly * 1e6, mv }));
/** Ammassi di galassie: centro, distanza e raggio (anni luce), numero di galassie note. I punti disegnati sono indicativi, non galassie catalogate. */
export const CLUSTERS = [
  { id: 'vergine', name: 'Ammasso della Vergine', ra: 187.71, dec: 12.39, dist: 53.8e6, radius: 7.2e6, members: 1300, dots: 420, ref: 'Mei et al. 2007' },
  { id: 'fornace', name: 'Ammasso della Fornace', ra: 54.62, dec: -35.45, dist: 65.2e6, radius: 2.3e6, members: 58, dots: 58, ref: 'Blakeslee et al. 2009' }
].map((c) => ({ ...c, at: mapPlace(c) }));
/** Punti indicativi di un ammasso: densi al centro, radi ai bordi, sempre gli stessi. */
export function clusterDots(c: (typeof CLUSTERS)[number]): Vec3[] { const r = rng(c.dist / 1e5), out: Vec3[] = []; while (out.length < c.dots) { const v: Vec3 = [r.g(), r.g(), r.g()], k = (c.radius / 2.2); if (Math.hypot(...v) < 2.2) out.push([c.at[0] + v[0] * k, c.at[1] + v[1] * k, c.at[2] + v[2] * k]); } return out; }
const kpc = (p: Vec3): Vec3 => [p[0] / KPC, p[1] / KPC, p[2] / KPC];
/** Nomi in piu' sulla mappa: galassie luminose (le piu' brillanti hanno la precedenza), nane del Gruppo Locale, ammassi. Un clic centra la mappa su quel punto. */
export const EXTRA_MARKS: Mark[] = [
  ...NEIGHBORS.map((g, i): Mark => ({ id: `map:n:${g.key}`, name: g.name, at: kpc(g.at), rank: 60 + i, from: 0, to: g.dist * 14, go: '@', below: true })),
  ...DWARFS.filter((d) => d.dist < 5e6 && (d.mv ?? 0) <= -11.5).map((d, i): Mark => ({ id: `map:d:${d.name}`, name: d.name, at: kpc(d.at), rank: 140 + i, from: 0, to: 2.6e7, go: '@', below: true }))
];
export const CLUSTER_MARKS: Mark[] = CLUSTERS.map((c, i): Mark => ({ id: `map:c:${c.id}`, name: c.name, at: kpc([c.at[0], c.at[1], c.at[2] + c.radius * 0.9]), rank: 40 + i, from: 0, to: 1e12, go: '@' }));
/** Cerchi di riferimento sul piano della Via Lattea, in milioni di anni luce. */
export const MAP_RINGS = [2.5, 10, 25, 50, 75];
/** Piccolo modello per la mappa: pochi punti, gia' orientato, in anni luce attorno al proprio centro. */
export function miniature(g: Galaxy | null, amount = 0.04): { stars: Cloud; dust: Cloud } {
  const c = g ? buildGalaxy(g, amount) : build(amount); if (!g) return c; const [x, y, n] = mapFrame(g);
  for (const k of [c.stars, c.dust]) for (let i = 0; i < k.n; i++) { const a = k.data[i * 7], b = k.data[i * 7 + 1], z = k.data[i * 7 + 2]; k.data[i * 7] = a * x[0] + b * y[0] + z * n[0]; k.data[i * 7 + 1] = a * x[1] + b * y[1] + z * n[1]; k.data[i * 7 + 2] = a * x[2] + b * y[2] + z * n[2]; }
  return c;
}
