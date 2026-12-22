import { expect, it } from 'vitest';
import { PLACES, tonight } from '../src/engine/sky';
import { toJd } from '../src/engine/time';
it("il buio non dipende dall'ora di partenza e cade dopo il tramonto", () => {
  const r = ['12:00', '13:07', '18:30', '23:41'].map((h) => tonight(toJd(Date.parse(`2026-12-22T${h}:00Z`)), PLACES[0])!);
  for (const x of r) { expect(Math.abs(x.dusk - r[0].dusk) * 1440).toBeLessThan(1); expect(Math.abs(x.dawn - r[0].dawn) * 1440).toBeLessThan(1); }
  // controllo indipendente: mezzogiorno solare 12:15 CET, declinazione -23,44, Sole a -6 gradi => 17:11 CET
  const p = PLACES[0], R = Math.PI / 180, H = Math.acos((Math.sin(-6 * R) - Math.sin(p.lat * R) * Math.sin(-23.44 * R)) / (Math.cos(p.lat * R) * Math.cos(23.44 * R))) / R;
  const noon = 12 - p.lon / 15 - 1.6 / 60; expect(Math.abs(r[0].dusk - toJd(Date.UTC(2026, 11, 22)) - (noon + H / 15) / 24) * 1440).toBeLessThan(1.5);
});
