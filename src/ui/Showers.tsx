import { useMemo } from 'react';
import { AU, add, mul, type Vec3 } from '../engine/math';
import { preciseEarth } from '../engine/precise';
import { SHOWERS, distanceToStream, moonLight, nearestPeak, viewpoint, zhr, type Shower } from '../engine/showers';
import { radiantNight, type Place } from '../engine/sky';
import { tdb, toMs } from '../engine/time';
import type { Space } from '../render/space';
import { day, hour, num } from './dates';

/** Dall'alto, da tre settimane prima del massimo: si vede la Terra entrare nello sciame e uscirne. */
export const showerFromAbove = (space: Space, peak: number): void => { const e = preciseEarth(tdb(peak)), a = Math.atan2(e[1], e[0]) - 0.44; space.show(peak - 22, 'sun', 3.1 * AU, [Math.cos(a), Math.sin(a), 0.97], 5); };

export function ShowersPanel({ space, shower, place, onPick, onClose, onSky }: { space: Space; shower: Shower; place: Place; onPick: (s: Shower) => void; onClose: () => void; onSky: (jd: number) => void }) {
  const jd = space.jd, t = tdb(jd), half = Math.floor(jd / 5), peak = useMemo(() => nearestPeak(shower, jd), [half, shower]); // eslint-disable-line
  const best = useMemo(() => radiantNight(shower, peak, place), [shower, peak, place]), rate = zhr(shower, t), gap = distanceToStream(shower, t), top = shower.core + shower.wide;
  const W = 272, H = 64, A = shower.from * 1.12, B = shower.to * 1.12, x = (d: number) => ((d - A) / (B - A)) * W, y = (z: number) => H - 2 - (z / top) * (H - 10);
  const line = useMemo(() => Array.from({ length: 181 }, (_, k) => { const d = A + ((B - A) * k) / 180; return `${x(d).toFixed(1)},${y(zhr(shower, tdb(peak + d))).toFixed(1)}`; }).join(' '), [peak, shower]); // eslint-disable-line
  const d = jd - peak, inside = d > A && d < B, state = rate < 1 ? 'Sciame non attivo' : rate < top * 0.15 ? 'Attività debole' : rate < top * 0.6 ? 'Attività in crescita o in calo' : 'Vicino al massimo';
  const look = (sun: number, side: number, up: number): Vec3 => { const v = viewpoint(shower, tdb(peak)); return add(add(mul(v.sun, sun), mul(v.side, side)), [0, 0, up]); };
  const follow = () => space.show(peak - 14, 'earth', 0.42 * AU, look(0.75, 0.2, 0.5), 5), close = () => space.show(peak - 0.03, 'earth', 74000, look(0.55, 0.8, 0), 1), short = (j: number) => new Date(toMs(j)).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  return (
    <section className="panel card pers" aria-label="Sciame meteorico">
      <div className="top"><div><p className="kind">Sciame meteorico</p><h2>{shower.name}</h2></div><button className="x" aria-label="Chiudi sciame" onClick={onClose}>×</button></div>
      <select aria-label="Scegli lo sciame" value={shower.id} onChange={(e) => onPick(SHOWERS.find((s) => s.id === e.target.value)!)}>{SHOWERS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Attività prevista attorno al ${day(peak)}`}>
        <polygon points={`0,${H - 2} ${line} ${W},${H - 2}`} /><polyline points={line} />{inside && <><line x1={x(d)} x2={x(d)} y1={2} y2={H - 2} /><circle cx={x(d)} cy={y(rate)} r={4} /></>}
      </svg>
      <p className="scale"><span>{short(peak + A)}</span><span>massimo, {day(peak)}</span><span>{short(peak + B)}</span></p>
      <dl>
        <div><dt>Meteore all'ora</dt><dd>{rate < 1 ? 'meno di 1' : num(rate)} su {num(top)}</dd></div>
        <div><dt>Terra dal centro</dt><dd>{num(gap, 3)} au</dd></div>
        <div><dt>Luna illuminata</dt><dd>{num(moonLight(peak) * 100)}%</dd></div>
        <div className="long"><dt>Velocità d'ingresso</dt><dd>{shower.v} km/s</dd></div>
        <div className="long"><dt>Origine</dt><dd>{shower.parent.name.replace(/^./, (c) => c.toUpperCase())}</dd></div>
        <div className="long"><dt>Da {place.name}</dt><dd>{best ? `radiante a ${num(best.alt)}°, ${hour(best.jd)}` : 'radiante non visibile'}</dd></div>
      </dl>
      <p className="small">{state}. {shower.note ? `${shower.note} ` : ''}Il conteggio vale per un cielo perfetto con il radiante allo zenit: è un modello tarato sui valori IMO. Le particelle hanno orbite e direzione vere, ma numero simbolico.</p>
      <div className="group"><button className="btn main" onClick={() => showerFromAbove(space, peak)}>Dall'alto</button><button className="btn" onClick={follow}>Segui la Terra</button><button className="btn" onClick={close}>Da vicino</button><button className="btn" onClick={() => onSky(best?.jd ?? peak)}>Dal cielo di casa</button></div>
    </section>
  );
}
