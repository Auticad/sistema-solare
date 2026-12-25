import { describe, expect, it } from 'vitest';
import { ARMS, GALACTIC_YEAR, MARKS, R0, SUN, armRadius, build, cloudAt, CLOUDS, eclToGal, eqToGal, isMeasured, polar, warp } from '../src/engine/milkyway';
import { HOLES, SHADOW, bend, facts } from '../src/engine/blackhole';
import { fromRaDec } from '../src/engine/math';
import { CATALOG, CLUSTERS, CLUSTER_MARKS, DWARFS, EXTRA_MARKS, NEIGHBORS, clusterDots, GALAXIES, JET, LOCAL, MAP_MARKS, buildGalaxy, galaxy, galaxyMarks, mapFrame, mapPlace, miniature, photoOf } from '../src/engine/galaxies';
describe('Via Lattea', () => {
  it('coordinate galattiche: centro e polo nord dove devono stare', () => {
    const c = eqToGal(fromRaDec(266.405, -28.936)), p = eqToGal(fromRaDec(192.859, 27.128)); expect(c[0]).toBeGreaterThan(0.99999); expect(p[2]).toBeGreaterThan(0.99999);
    const n = eclToGal([0, 0, 1]); expect(Math.asin(n[2]) * 180 / Math.PI).toBeCloseTo(29.81, 1); // il polo dell'eclittica e' a 29,8 gradi di latitudine galattica
  });
  it('bracci: valori della tabella 2 di Reid e altri 2019', () => {
    const f = (id: string) => ARMS.find((a) => a.id === id)!;
    expect(armRadius(f('perseo'), 40)).toBeCloseTo(8.87, 2); expect(armRadius(f('sagittario'), 24)).toBeCloseTo(6.04, 2); expect(armRadius(f('scudo'), 23)).toBeCloseTo(4.91, 2); expect(armRadius(f('locale'), 9)).toBeCloseTo(8.26, 2); expect(armRadius(f('norma'), 18)).toBeCloseTo(12.24, 2); expect(armRadius(f('norma'), 378)).toBeCloseTo(4.46, 2);
    expect(armRadius(f('locale'), 0) - R0).toBeGreaterThan(0.2); expect(armRadius(f('locale'), 0) - R0).toBeLessThan(0.6); // il Sole e' sul bordo interno del braccio Locale
    expect(armRadius(f('sagittario'), 0 + 2)).toBeLessThan(R0); expect(armRadius(f('perseo'), 0)).toBeGreaterThan(R0);
    // il tratto non misurato fra Esterno e Norma ha la stessa inclinazione di quello misurato (9,4 gradi), entro un grado
    const a = f('norma'), pitch = Math.atan(Math.log(armRadius(a, 100) / armRadius(a, 340)) / ((240 * Math.PI) / 180)) * 180 / Math.PI; expect(Math.abs(pitch - 9.4)).toBeLessThan(1);
    for (const x of ARMS) for (let b = x.knots[0][0]; b < x.knots[x.knots.length - 1][0]; b += 3) { const R = armRadius(x, b), R2 = armRadius(x, b + 3); expect(R).toBeGreaterThan(3.3); expect(R).toBeLessThan(16); if (Number.isFinite(R2)) expect(R2).toBeLessThan(R * 1.02); } // spirali che si stringono verso il centro
    expect(isMeasured(f('perseo'), 50)).toBe(true); expect(isMeasured(f('perseo'), 180)).toBe(false);
  });
  it('Sole, anno galattico, incurvatura, Nubi di Magellano', () => {
    expect(SUN).toEqual(polar(0, R0)); expect(SUN[0]).toBeCloseTo(-8.15); expect(GALACTIC_YEAR).toBeGreaterThan(205); expect(GALACTIC_YEAR).toBeLessThan(220);
    expect(warp(7, 100)).toBe(0); expect(warp(16, 107.5)).toBeGreaterThan(0.8); expect(warp(16, 107.5)).toBeLessThan(1.2); expect(warp(16, 287.5)).toBeLessThan(-0.8);
    const l = cloudAt(CLOUDS[0]); expect(Math.hypot(l[0] + R0, l[1], l[2])).toBeCloseTo(49.6, 1); expect(l[2]).toBeLessThan(-20);
    expect(MARKS.every((m) => m.at.every(Number.isFinite))).toBe(true);
  });
  it('il modello e\' ripetibile, sottile e con il Sole dentro il disco', () => {
    const a = build(0.05), b = build(0.05); expect(a.stars.n).toBe(b.stars.n); expect(a.stars.data[700]).toBe(b.stars.data[700]); expect(a.stars.n).toBeGreaterThan(10000); expect(a.dust.n).toBeGreaterThan(1200);
    let thin = 0, disc = 0; for (let i = 0; i < a.stars.n; i++) { const [x, y, z] = a.stars.data.subarray(i * 7, i * 7 + 3), R = Math.hypot(x, y); if (R > 3 && R < 12) { disc++; if (Math.abs(z) < 0.6) thin++; } expect(Number.isFinite(x + y + z)).toBe(true); } expect(thin / disc).toBeGreaterThan(0.93);
  });
});
describe('buchi neri', () => {
  it('la luce che passa entro 2,598 raggi viene catturata', () => { expect(SHADOW).toBeCloseTo(2.598, 3); expect(bend(2.55)).toBeNull(); expect(bend(2.5)).toBeNull(); expect(bend(2.65)).not.toBeNull(); expect(bend(2.65)!).toBeGreaterThan(3); });
  it('lontano dal buco nero la deviazione e\' quella di Einstein', () => { for (const b of [30, 60, 150]) { const want = 2 / b + ((15 * Math.PI) / 16) / (b * b); expect(bend(b)! / want).toBeGreaterThan(0.97); expect(bend(b)! / want).toBeLessThan(1.03); } });
  it('dimensioni: Sgr A* dentro l\'orbita di Mercurio, M87* oltre quella di Plutone', () => {
    const s = facts(HOLES[0]), m = facts(HOLES[1]); expect(s.shadowAu).toBeLessThan(0.3075); expect(s.rsAu).toBeCloseTo(0.085, 2); expect(m.rsAu).toBeGreaterThan(49.3); expect(m.rsAu).toBeCloseTo(128, -1);
    expect(s.microarcsec).toBeGreaterThan(48); expect(s.microarcsec).toBeLessThan(58); expect(m.microarcsec).toBeGreaterThan(36); expect(m.microarcsec).toBeLessThan(44); // anelli misurati da EHT: circa 52 e 42
  });
});

describe('Galassie vicine', () => {
  const deg = 180 / Math.PI, lb = (id: string) => { const p = mapPlace(galaxy(id)), d = Math.hypot(...p); return [((Math.atan2(p[1], p[0]) * deg) + 360) % 360, Math.asin(p[2] / d) * deg, d]; };
  it('catalogo: nove galassie, ognuna con foto, crediti e dati plausibili', () => {
    expect(GALAXIES.length).toBe(9); expect(new Set(GALAXIES.map((g) => g.id)).size).toBe(9);
    for (const g of GALAXIES) { expect(g.dist).toBeGreaterThan(2e6); expect(g.dist).toBeLessThan(1e8); expect(g.size).toBeGreaterThan(4e4); expect(g.credit).toMatch(/NASA/); expect(photoOf(g).src).toMatch(/^https:\/\/cdn\.esahubble\.org\/archives\/images\/screen\/[a-z0-9]+\.jpg$/); expect(g.about.length).toBeGreaterThan(80); expect(galaxyMarks(g).every((m) => m.at.every(Number.isFinite))).toBe(true); }
    expect(GALAXIES.filter((g) => g.dist < LOCAL).map((g) => g.id)).toEqual(['m31', 'm33']);
  });
  it('mappa: direzioni galattiche note e distanze rispettate', () => {
    const a = lb('m31'); expect(a[0]).toBeCloseTo(121.17, 1); expect(a[1]).toBeCloseTo(-21.57, 1); expect(a[2]).toBeCloseTo(2.53e6, -3);
    const v = lb('m87'); expect(v[0]).toBeCloseTo(283.78, 1); expect(v[1]).toBeCloseTo(74.49, 1); const c = lb('cena'); expect(c[0]).toBeCloseTo(309.5, 0); expect(c[1]).toBeCloseTo(19.4, 0);
    expect(MAP_MARKS.filter((m) => m.go).length).toBe(10); expect(MAP_MARKS[0].go).toBe('via');
  });
  it('mappa: vista dal Sole ogni galassia ha la sua inclinazione', () => {
    for (const g of GALAXIES) { const [x, y, n] = mapFrame(g), p = mapPlace(g), d = p.map((k) => k / g.dist), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      expect(dot(x, y)).toBeCloseTo(0, 6); expect(dot(x, n)).toBeCloseTo(0, 6); expect(dot(n, n)).toBeCloseTo(1, 6); expect(Math.acos(Math.abs(dot(n, d))) * deg).toBeCloseTo(g.tilt ?? 40, 4); }
    const m = miniature(galaxy('m104'), 0.01); expect(m.stars.n).toBeGreaterThan(1000);
  });
  it('modelli: ripetibili, finiti, con la forma giusta', () => {
    const pts = (id: string) => { const c = buildGalaxy(galaxy(id), 0.05).stars, out: number[][] = []; for (let i = 0; i < c.n; i++) { const p = [...c.data.subarray(i * 7, i * 7 + 3)]; expect(Number.isFinite(p[0] + p[1] + p[2])).toBe(true); out.push(p); } return out; };
    const a = buildGalaxy(galaxy('m51'), 0.05), b = buildGalaxy(galaxy('m51'), 0.05); expect(a.stars.n).toBe(b.stars.n); expect(a.stars.data[900]).toBe(b.stars.data[900]); expect(a.dust.n).toBeGreaterThan(500);
    for (const g of GALAXIES) expect(pts(g.id).length).toBeGreaterThan(4000);
    const rms = (v: number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length);
    // spirale di faccia: disco sottile
    const w = pts('m51').filter((p) => { const R = Math.hypot(p[0], p[1]); return R > 2 && R < 10 && Math.hypot(p[0] - 8.7, p[1] - 10.3) > 6; }); expect(w.filter((p) => Math.abs(p[2]) < 0.8).length / w.length).toBeGreaterThan(0.95);
    // ellittica gigante: quasi sferica, senza disco
    const e = pts('m87'); expect(rms(e.map((p) => p[2])) / rms(e.map((p) => p[0]))).toBeGreaterThan(0.8); expect(rms(e.map((p) => p[2])) / rms(e.map((p) => p[0]))).toBeLessThan(1.1);
    // Sombrero: rigonfiamento che domina, piu' alto del disco
    const s = pts('m104'); expect(rms(s.map((p) => p[2])) / rms(s.map((p) => p[0]))).toBeGreaterThan(0.45);
    // spirale barrata: lungo la barra ci sono molte piu' stelle che di traverso
    const n = pts('n1300'), along = n.filter((p) => Math.abs(p[0]) > 2 && Math.abs(p[0]) < 6 && Math.abs(p[1]) < 1).length, across = n.filter((p) => Math.abs(p[1]) > 2 && Math.abs(p[1]) < 6 && Math.abs(p[0]) < 1).length; expect(along).toBeGreaterThan(across * 2.5);
    // Antenne: le code arrivano molto oltre i due corpi
    const t = pts('antenne'); expect(Math.max(...t.map((p) => Math.hypot(p[0], p[1])))).toBeGreaterThan(30); expect(Math.hypot(...JET.dir) * JET.len).toBeGreaterThan(1.4);
  });
  it('catalogo del Volume Locale: galassie luminose e nane al posto giusto', () => {
    expect(CATALOG.source).toMatch(/Local Volume Database/); expect(NEIGHBORS.length).toBeGreaterThan(35); expect(DWARFS.length).toBeGreaterThan(500);
    const gal = (p: number[]) => { const d = Math.hypot(...p); return [((Math.atan2(p[1], p[0]) * 180) / Math.PI + 360) % 360, (Math.asin(p[2] / d) * 180) / Math.PI, d]; };
    const m81 = NEIGHBORS.find((g) => g.key === 'm_081')!, a = gal(m81.at); expect(a[0]).toBeCloseTo(142.09, 0); expect(a[1]).toBeCloseTo(40.9, 0); expect(a[2] / 1e6).toBeGreaterThan(11); expect(a[2] / 1e6).toBeLessThan(12.5);
    const lmc = DWARFS.find((d) => d.name === 'Grande Nube di Magellano')!; expect(lmc.dist / 1e3).toBeGreaterThan(155); expect(lmc.dist / 1e3).toBeLessThan(170); expect(Math.abs(gal(lmc.at)[0] - 280.5)).toBeLessThan(1); expect(Math.abs(gal(lmc.at)[1] + 32.9)).toBeLessThan(1);
    for (const k of ['m_031', 'm_033', 'ngc_5128', 'm_101', 'ngc_4594']) expect(NEIGHBORS.some((g) => g.key === k)).toBe(false);
    expect(NEIGHBORS.every((g) => g.dist > 1e6 && g.dist < 4.5e7 && g.at.every(Number.isFinite))).toBe(true); const ids = [...MAP_MARKS, ...EXTRA_MARKS, ...CLUSTER_MARKS].map((m) => m.id); expect(new Set(ids).size).toBe(ids.length); expect(EXTRA_MARKS.some((m) => m.name === 'NGC 6822')).toBe(true);
  });
  it('ammassi: Vergine attorno a M87, punti indicativi sempre uguali ed entro il raggio', () => {
    const v = CLUSTERS[0], m87 = mapPlace(galaxy('m87')), sep = Math.hypot(v.at[0] - m87[0], v.at[1] - m87[1], v.at[2] - m87[2]); expect(sep).toBeLessThan(2.5e6);
    const a = clusterDots(v), b = clusterDots(v); expect(a.length).toBe(v.dots); expect(a[7]).toEqual(b[7]); for (const p of a) expect(Math.hypot(p[0] - v.at[0], p[1] - v.at[1], p[2] - v.at[2])).toBeLessThanOrEqual(v.radius * 1.001);
  });
});
