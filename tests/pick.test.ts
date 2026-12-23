import { describe, expect, it } from 'vitest';
import { COMETS, cometDays, universal } from '../src/engine/comets';
import { nearestOnLine, type View } from '../src/render/pick';
const view: View = { f: [0, 0, -1], r: [1, 0, 0], u: [0, 1, 0], k: 100, cx: 200, cy: 100 };
describe('selezione delle traiettorie', () => {
  it('trova il punto giusto anche in prospettiva', () => { // dal punto (-1,0,-1) a (1,0,-3): sullo schermo x va da 100 a 233
    const h = nearestOnLine([-1, 0, -1, 1, 0, -3], [1, 1, 1, 1, 1, 1, 1, 1], 0, 2, [0, 0, 0], 1, view, 200, 104, 8)!;
    expect(h.d).toBeCloseTo(4, 5); expect(h.at[0]).toBeCloseTo(0, 5); expect(h.at[2]).toBeCloseTo(-2, 5); expect(h.s).toBeCloseTo(0.5, 5); });
  it('ignora linee lontane, dietro la camera o quasi invisibili', () => {
    const go = (p: number[], a: number, y = 100) => nearestOnLine(p, [1, 1, 1, a, 1, 1, 1, a], 0, 2, [0, 0, 0], 1, view, 200, y, 8);
    expect(go([-1, 0, -2, 1, 0, -2], 1, 120)).toBeNull(); expect(go([-1, 0, 2, 1, 0, 2], 1)).toBeNull(); expect(go([-1, 0, -2, 1, 0, -2], 0.01)).toBeNull(); expect(go([-1, 0, -2, 1, 0, -2], 1)).not.toBeNull(); });
  it('un segmento che passa dietro la camera si seleziona solo davanti', () => { const h = nearestOnLine([1, 0, -4, 1, 0, 4], [1, 1, 1, 1, 1, 1, 1, 1], 0, 2, [0, 0, 0], 1, view, 250, 100, 8)!; expect(h.at[2]).toBeCloseTo(-2, 4); });
  it('comete: il tempo ricavato dal punto e\' l\'inverso del moto', () => { for (const c of COMETS.slice(0, 80)) for (const d of [-300, -20, 0.5, 90, 400]) { if (c.period && Math.abs(d) > c.period / 2) continue; expect(cometDays(c, universal(c, d))).toBeCloseTo(d, 5); } });
});
