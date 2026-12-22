import { useMemo } from 'react';
import { distanceToStream, moonLight, peakOf, zhr } from '../engine/perseids';
import { tdb, toMs } from '../engine/time';
import type { Space } from '../render/space';
import { day, num } from './dates';

/** Dall'alto, da tre settimane prima del massimo: si vede la Terra entrare nello sciame e uscirne. */
export const perseidsFromAbove = (space: Space, peak: number): void => space.show(peak - 24, 'sun', 3.1 * 149597870.7, [0.35, -0.75, 0.8], 5);

export function PerseidsPanel({ space, onClose, onSky }: { space: Space; onClose: () => void; onSky: (jd: number) => void }) {
  const jd = space.jd, t = tdb(jd), year = new Date(toMs(jd)).getUTCFullYear(), peak = useMemo(() => peakOf(year), [year]), rate = zhr(t), gap = distanceToStream(t);
  const W = 272, H = 64, A = -30, B = 14, x = (d: number) => ((d - A) / (B - A)) * W, y = (z: number) => H - 2 - (z / 100) * (H - 10);
  const line = useMemo(() => Array.from({ length: 89 }, (_, k) => { const d = A + k / 2; return `${x(d).toFixed(1)},${y(zhr(tdb(peak + d))).toFixed(1)}`; }).join(' '), [peak]); // eslint-disable-line
  const d = jd - peak, inside = d > A && d < B, state = rate < 1 ? 'Sciame non attivo' : rate < 15 ? 'Attività debole' : rate < 60 ? 'Attività in crescita o in calo' : 'Vicino al massimo';
  const above = () => perseidsFromAbove(space, peak), follow = () => space.show(peak - 14, 'earth', 0.42 * 149597870.7, [0.2, 0.75, 0.5], 5), close = () => space.show(peak - 0.03, 'earth', 74000, [-0.2, 0.9, 0.42], 1);
  return (
    <section className="panel card pers" aria-label="Perseidi">
      <div className="top"><div><p className="kind">Sciame meteorico</p><h2>Perseidi</h2></div><button className="x" aria-label="Chiudi Perseidi" onClick={onClose}>×</button></div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Attività prevista attorno al ${day(peak)}`}>
        <polygon points={`0,${H - 2} ${line} ${W},${H - 2}`} /><polyline points={line} />{inside && <><line x1={x(d)} x2={x(d)} y1={2} y2={H - 2} /><circle cx={x(d)} cy={y(rate)} r={4} /></>}
      </svg>
      <p className="scale"><span>14 luglio</span><span>massimo, {day(peak).replace(/ \d{4}$/, '')}</span><span>27 agosto</span></p>
      <dl>
        <div><dt>Meteore all'ora</dt><dd>{rate < 1 ? 'meno di 1' : num(rate)}</dd></div>
        <div><dt>Terra dal centro</dt><dd>{num(gap, 3)} au</dd></div>
        <div><dt>Luna illuminata</dt><dd>{num(moonLight(peak) * 100)}%</dd></div>
      </dl>
      <p className="small">{state}. Il conteggio vale per un cielo perfetto con il radiante allo zenit: è un modello tarato sui valori IMO. Le particelle hanno orbite e direzione vere, ma numero simbolico.</p>
      <div className="group"><button className="btn main" onClick={above}>Dall'alto</button><button className="btn" onClick={follow}>Segui la Terra</button><button className="btn" onClick={close}>Da vicino</button><button className="btn" onClick={() => onSky(Math.floor(peak - 0.5) + 0.5 + 1.5 / 24)}>Dal cielo di casa</button></div>
    </section>
  );
}
