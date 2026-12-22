import { useMemo, useState } from 'react';
import { APPROACHES, ASTEROIDS_DATE, guessDiameter } from '../engine/asteroids';
import { KIND, eclipses, localEclipse, shadowTransits, type Eclipse } from '../engine/events';
import { PROBES } from '../engine/probes';
import { SHOWERS, moonLight, nextPeak, type Shower } from '../engine/showers';
import type { Place } from '../engine/sky';
import { toJd } from '../engine/time';
import type { Space } from '../render/space';
import { day, hour, num } from './dates';

const AU = 149597870.7;
export function Events({ space, place, onClose, onSky, onShower }: { space: Space; place: Place; onClose: () => void; onSky: (jd: number) => void; onShower: (s: Shower, jd: number) => void }) {
  const [base, setBase] = useState(() => toJd(Date.now()));
  const e = useMemo(() => eclipses(base, 5, 7), [base]), t = useMemo(() => shadowTransits(base), [base]), near = useMemo(() => localEclipse(base, place.lat, place.lon), [base, place]), rain = useMemo(() => SHOWERS.map((s) => ({ s, jd: nextPeak(s, base) })).sort((a, b) => a.jd - b.jd), [base]);
  const meets = useMemo(() => PROBES.flatMap((p) => p.encounters.map((x, k) => ({ p, x, k }))).sort((a, b) => a.x.jd - b.x.jd), []), host = (id: string) => space.bodies.get(id)!.name;
  const flybys = APPROACHES.filter((x) => x.jd > base - 1).slice().sort((a, b) => +b.exact - +a.exact || a.jd - b.jd);
  const solar = (x: Eclipse) => { const m = space.direction('earth', 'm:301', x.jd); space.show(x.jd - 0.045, 'earth', 26000, [m[0], m[1], m[2] + 0.12], 2); };
  const lunar = (x: Eclipse) => { const m = space.direction('m:301', 'earth', x.jd); space.show(x.jd - 0.09, 'm:301', 8200, m, 2); };
  const shadow = (start: number) => { const s = space.direction('jupiter', 'sun', start); space.show(start - 0.004, 'jupiter', 330000, [s[0] - s[1] * 0.25, s[1] + s[0] * 0.25, s[2] + 0.12], 2); };
  const pass = (jd: number, id: string, km: number) => space.show(jd - 0.35, km < 6e5 ? id : 'earth', km < 6e5 ? 9e4 : km * 2.6, null, 3);
  const size = (d: number | null, H: number) => { const m = d ? d * 1000 : (guessDiameter(H)[0] + guessDiameter(H)[1]) * 500; return m >= 1000 ? `${num(m / 1000, 1)} km` : `${num(Math.round(m / 10) * 10)} m`; };
  const extra = flybys.filter((x) => !x.exact);
  return (
    <nav className="panel bodies events" aria-label="Eventi">
      <div className="find head"><h2>Eventi</h2><button className="x" aria-label="Chiudi eventi" onClick={onClose}>×</button></div>
      <div className="scroll">
        <div className="from"><span>Dal {day(base)}</span>{Math.abs(space.jd - base) > 20 && <button className="link" onClick={() => setBase(space.jd)}>Usa la data mostrata</button>}{Math.abs(base - toJd(Date.now())) > 2 && <button className="link" onClick={() => setBase(toJd(Date.now()))}>Torna a oggi</button>}</div>
        <h3>Sciami di meteore</h3>
        <ul className="evs">{rain.map(({ s, jd }) => <li key={s.id}><button onClick={() => onShower(s, jd)}><b>{s.name}, {day(jd)}</b><small>massimo alle {hour(jd)}, fino a {num(s.core + s.wide)} l'ora. Luna illuminata: {num(moonLight(jd) * 100)}%</small></button></li>)}</ul>
        <h3>Eclissi di Sole</h3>
        <ul className="evs">{e.sun.map((x) => <li key={x.jd}><button onClick={() => solar(x)}><b>{KIND[x.kind]}, {day(x.jd)}</b><small>massimo alle {hour(x.jd)}</small></button></li>)}
          <li><button onClick={() => onSky(near.jd - 0.02)}><b>La prossima da {place.name}: {day(near.jd)}</b><small>alle {hour(near.jd)}, Sole coperto: {num(near.covered * 100)}%, a {num(near.altitude)}° di altezza</small></button></li></ul>
        <h3>Eclissi di Luna</h3>
        <ul className="evs">{e.moon.map((x) => <li key={x.jd}><button onClick={() => lunar(x)}><b>{KIND[x.kind]}, {day(x.jd)}</b><small>massimo alle {hour(x.jd)}{x.kind === 'penumbral' ? ', appena percettibile' : `, ${KIND[x.kind]} per ${num(x.minutes ?? 0)} minuti`}</small></button></li>)}</ul>
        <h3>Ombre delle lune su Giove</h3>
        <ul className="evs">{t.map((x) => <li key={`${x.id}${x.start}`}><button onClick={() => shadow(x.start)}><b>{x.moon}, {day(x.start)}</b><small>dalle {hour(x.start)} alle {hour(x.end)}</small></button></li>)}</ul>
        <h3>Incontri storici delle sonde</h3>
        <ul className="evs">{meets.map(({ p, x, k }) => <li key={p.id + x.jd}><button onClick={() => space.meet(p.id, k)}><b>{p.name} e {host(x.host)}, {day(x.jd)}</b><small>a {num(Math.round(x.km / 100) * 100)} km dal centro {x.host === 'earth' ? 'della Terra' : 'del pianeta'}</small></button></li>)}</ul>
        <h3>Asteroidi in avvicinamento</h3>
        <ul className="evs">{flybys.filter((x) => x.exact).map((x) => <li key={x.des + x.jd}><button onClick={() => pass(x.jd, `a:${x.des}`, x.km)}><b>{x.name}, {day(x.jd)}</b><small>a {num(x.km / 384400, 1)} volte la distanza della Luna, {num(Math.round(x.km / 1000) * 1000)} km; diametro {x.diameter ? '' : 'stimato '}{size(x.diameter, x.H)}</small></button></li>)}</ul>
        {extra.length > 0 && <details className="flat"><summary>Altri {extra.length}, solo in elenco</summary><ul className="evs plain">{extra.map((x) => <li key={x.des + x.jd}><b>{x.name}, {day(x.jd)}</b><small>a {num(x.km / 384400, 1)} volte la distanza della Luna; diametro {x.diameter ? '' : 'stimato '}{size(x.diameter, x.H)}</small></li>)}</ul></details>}
        <p className="small">Passaggi entro {num((0.05 * AU) / 384400, 0)} distanze lunari fino al 2029, oggetti oltre circa 100 metri. Dati JPL del {new Date(ASTEROIDS_DATE).toLocaleDateString('it-IT')}. Gli orari sono quelli del tuo dispositivo.</p>
      </div>
    </nav>
  );
}
