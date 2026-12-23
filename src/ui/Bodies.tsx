import { useMemo } from 'react';
import { ASTEROIDS, DWARFS } from '../engine/asteroids';
import { COMETS, COMETS_DATE } from '../engine/comets';
import { AU, len } from '../engine/math';
import { MOONS, moonsOf } from '../engine/moons';
import { PLANETS } from '../engine/planets';
import { PROBES } from '../engine/probes';
import { GROUPS, type Group } from '../engine/satellites';
import type { Space } from '../render/space';
import { Fold } from './Menu';

interface At { focus: string; onPick: (id: string) => void }
const Item = ({ id, name, extra, at }: { id: string; name: string; extra?: string; at: At }) => <li><button aria-current={at.focus === id} onClick={() => at.onPick(id)}><span>{name}</span>{extra && <small>{extra}</small>}</button></li>;

export function Bodies({ space, onPick, open, onOpen }: { space: Space; onPick: (id: string) => void; open: string | null; onOpen: (id: string | null) => void }) {
  const focus = space.focus, day = Math.floor(space.jd / 10);
  const at = { focus, onPick };
  // comete ordinate per distanza dal Sole alla data mostrata
  const comets = useMemo(() => COMETS.map((c) => ({ c, r: len(space.position(c.id)!) / AU })).sort((a, b) => a.r - b.r), [day, space]); // eslint-disable-line
  const au = (r: number) => `${r.toLocaleString('it-IT', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} au`;
  const fold = { open, onOpen };
  return <>
    <Fold id="pianeti" title="Sole e pianeti" hint={`con ${MOONS.length} lune`} {...fold}>
          <ul><Item at={at} id="sun" name="Sole" />{PLANETS.map((p) => {
            const l = [...moonsOf(p.id)].sort((a, b) => (b.radius ?? 0) - (a.radius ?? 0) || a.a - b.a);
            return <li key={p.id} className="planet"><button aria-current={focus === p.id} onClick={() => onPick(p.id)}><i style={{ background: p.color }} /><span>{p.name}</span></button>
              {l.length > 0 && <details name="lune"><summary>{l.length === 1 ? '1 luna' : `${l.length} lune`}</summary><ul>{l.map((m) => <Item at={at} key={m.id} id={`m:${m.id}`} name={m.name} extra={m.radius ? `${Math.round(m.radius)} km` : undefined} />)}</ul></details>}</li>;
          })}</ul>
    </Fold>
    <Fold id="satelliti" title="Satelliti artificiali" hint={String(space.sats.list.length)} {...fold}>
          <ul>{space.sats.list.filter((x) => x.star).map((x) => <Item at={at} key={x.id} id={x.id} name={x.name} />)}</ul>
          {(Object.keys(GROUPS) as Group[]).map((g) => { const l = space.sats.list.filter((x) => x.group === g && !x.star); return l.length ? <details key={g} name="gruppi" className="flat"><summary>{GROUPS[g]} ({l.length})</summary><ul>{l.map((x) => <Item at={at} key={x.id} id={x.id} name={x.name} />)}</ul></details> : null; })}
    </Fold>
    <Fold id="sonde" title="Sonde spaziali" hint={String(PROBES.length)} {...fold}>
          <ul>{PROBES.map((p) => { const v = space.position(p.id); return <Item at={at} key={p.id} id={p.id} name={p.name} extra={v ? au(len(v) / AU) : 'fuori data'} />; })}</ul>
    </Fold>
    <Fold id="asteroidi" title="Pianeti nani e asteroidi" hint={String(ASTEROIDS.length)} {...fold}>
          <ul>{ASTEROIDS.filter((a) => DWARFS.has(a.des)).map((a) => <Item at={at} key={a.id} id={a.id} name={a.name} extra={a.diameter ? `${Math.round(a.diameter)} km` : undefined} />)}</ul>
          {([['Fascia principale', ['MBA', 'IMB', 'OMB']], ['Vicini alla Terra', ['APO', 'AMO', 'ATE', 'IEO']], ['Troiani, centauri e oltre Nettuno', ['TJN', 'CEN', 'TNO']]] as [string, string[]][]).map(([n, c]) => { const l = ASTEROIDS.filter((a) => c.includes(a.cls) && !DWARFS.has(a.des)).sort((a, b) => a.H - b.H); return <details key={n} name="gruppi" className="flat"><summary>{n} ({l.length})</summary><ul>{l.map((a) => <Item at={at} key={a.id} id={a.id} name={a.name} extra={a.diameter ? (a.diameter < 1 ? `${Math.round(a.diameter * 1000)} m` : `${Math.round(a.diameter)} km`) : undefined} />)}</ul></details>; })}
    </Fold>
    <Fold id="comete" title="Comete in viaggio" hint={String(comets.length)} {...fold}>
          <ul>{comets.slice(0, 12).map(({ c, r }) => <Item at={at} key={c.id} id={c.id} name={c.name} extra={au(r)} />)}</ul>
          <details className="flat"><summary>Altre {comets.length - 12}, dalla più vicina al Sole</summary><ul>{comets.slice(12).map(({ c, r }) => <Item at={at} key={c.id} id={c.id} name={c.name} extra={au(r)} />)}</ul></details>
          <p className="small">Comete: JPL, {new Date(COMETS_DATE).toLocaleDateString('it-IT')}. Satelliti: CelesTrak, {new Date(space.sats.date).toLocaleDateString('it-IT')}.</p>
    </Fold>
  </>;
}
