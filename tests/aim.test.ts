import { describe, expect, it } from 'vitest';
import { absoluteAlpha, blend, dirOf, fromDevice, fromLook, horizon, pointing, project, toward, turn } from '../src/engine/aim';
import { cross, dot, len } from '../src/engine/math';

const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));
describe('Puntamento del cielo', () => {
  it('telefono appoggiato sul tavolo: il retro guarda in basso, il bordo alto a nord', () => { const b = fromDevice(0, 0, 0); near(b.f, [0, 0, -1]); near(b.u, [0, 1, 0]); near(b.r, [1, 0, 0]); });
  it('telefono in piedi davanti a chi guarda a nord: punta a nord, orizzonte in piano', () => { const b = fromDevice(0, 90, 0), p = pointing(b); near(b.f, [0, 1, 0]); near(b.u, [0, 0, 1]); near(b.r, [1, 0, 0]); expect(p.alt).toBeCloseTo(0, 9); expect(p.az).toBeCloseTo(0, 9); });
  it('girandosi verso est, sud, ovest il puntamento segue', () => { for (const [alpha, az] of [[270, 90], [180, 180], [90, 270]]) { const p = pointing(fromDevice(alpha, 90, 0)); expect(p.az).toBeCloseTo(az, 6); expect(p.alt).toBeCloseTo(0, 6); } });
  it('inclinando il telefono verso il cielo sale l\'altezza; sopra la testa punta allo zenit', () => { expect(pointing(fromDevice(0, 135, 0)).alt).toBeCloseTo(45, 6); expect(pointing(fromDevice(0, 180, 0)).alt).toBeCloseTo(90, 6); expect(pointing(fromDevice(0, 60, 0)).alt).toBeCloseTo(-30, 6); });
  it('la base resta ortonormale e destrorsa per ogni orientamento, anche a schermo ruotato', () => {
    for (const [a, b, g, s] of [[10, 20, 30, 0], [200, 100, -40, 90], [333, -70, 80, 270], [45, 179, 5, 180]]) { const k = fromDevice(a, b, g, s); for (const v of [k.f, k.r, k.u]) expect(len(v)).toBeCloseTo(1, 9); expect(dot(k.f, k.r)).toBeCloseTo(0, 9); expect(dot(k.f, k.u)).toBeCloseTo(0, 9); near(cross(k.r, k.f), k.u); expect(pointing(k).az).toBeCloseTo(pointing(fromDevice(a, b, g)).az, 6); }
    // telefono in orizzontale, in piedi, con il bordo alto a sinistra (nord) e il retro verso est: lo schermo, ruotato di 90 gradi, ha il cielo in alto e il sud a destra
    const l = fromDevice(0, 0, -90, 90); near(l.f, [1, 0, 0]); near(l.u, [0, 0, 1]); near(l.r, [0, -1, 0]);
  });
  it('vista manuale: stesso risultato del telefono tenuto dritto', () => { const a = fromLook(123, 35), b = fromDevice(360 - 123, 90 + 35, 0); near(a.f, b.f); near(a.r, b.r); near(a.u, b.u); });
  it('proiezione: il centro al centro, est a destra, alto in alto, dietro niente', () => {
    const b = fromLook(0, 0), F = 500; near(project(b, dirOf(0, 0), F)!, [0, 0]); expect(project(b, dirOf(0, 10), F)![0]).toBeCloseTo(500 * Math.tan(10 * Math.PI / 180), 6); expect(project(b, dirOf(10, 0), F)![1]).toBeCloseTo(-500 * Math.tan(10 * Math.PI / 180), 6); expect(project(b, dirOf(0, 180), F)).toBeNull();
    const t = toward(b, dirOf(0, 90)); expect(t.x).toBeCloseTo(1, 9); expect(t.off).toBeCloseTo(90, 6); expect(toward(b, dirOf(60, 0)).y).toBeCloseTo(-1, 9);
  });
  it('orizzonte: una retta al centro guardando in piano, piu\' in basso guardando in alto', () => {
    const a = horizon(fromLook(40, 0), 500); if (!('at' in a)) throw new Error('manca'); expect(a.at(0)).toBeCloseTo(0, 9); expect(a.at(200)).toBeCloseTo(0, 9); expect(a.below).toBe(1);
    const b = horizon(fromLook(40, 20), 500); if (!('at' in b)) throw new Error('manca'); expect(b.at(0)).toBeCloseTo(500 * Math.tan(20 * Math.PI / 180), 6);
    expect(horizon(fromLook(0, 90), 500)).toEqual({ all: 'cielo' }); expect(horizon(fromDevice(0, 0, 0), 500)).toEqual({ all: 'terra' });
  });
  it('correzione della bussola e passaggio morbido', () => {
    expect(pointing(turn(fromLook(10, 30), 25)).az).toBeCloseTo(35, 6); expect(pointing(turn(fromLook(10, 30), 25)).alt).toBeCloseTo(30, 6);
    const m = blend(fromLook(0, 0), fromLook(20, 0), 0.5); expect(pointing(m).az).toBeCloseTo(10, 4); expect(len(m.u)).toBeCloseTo(1, 9); expect(dot(m.r, m.f)).toBeCloseTo(0, 9);
  });
  it('nord vero: Android assoluto, iPhone dalla bussola, altrimenti ignoto', () => {
    expect(absoluteAlpha({ alpha: 123, absolute: true })).toBe(123); expect(absoluteAlpha({ alpha: 50, webkitCompassHeading: 90 })).toBe(270); expect(absoluteAlpha({ alpha: 50, absolute: false })).toBeNull(); expect(absoluteAlpha({ alpha: null, absolute: true })).toBeNull();
  });
});
