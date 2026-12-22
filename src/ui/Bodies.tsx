import { useMemo, useState } from 'react';
import { ASTEROIDS, DWARFS } from '../engine/asteroids';
import { COMETS, COMETS_DATE } from '../engine/comets';
import { AU, len } from '../engine/math';
import { moonsOf } from '../engine/moons';
import { PLANETS } from '../engine/planets';
import { PROBES } from '../engine/probes';
import { GROUPS, type Group } from '../engine/satellites';
import type { Space } from '../render/space';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

interface At { focus: string; onPick: (id: string) => void }
const Item = ({ id, name, extra, at }: { id: string; name: string; extra?: string; at: At }) => <li><button aria-current={at.focus === id} onClick={() => at.onPick(id)}><span>{name}</span>{extra && <small>{extra}</small>}</button></li>;

export function Bodies({ space, onPick, onClose }: { space: Space; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState(''), focus = space.focus, day = Math.floor(space.jd / 10);
  const at = { focus, onPick };
  // comete ordinate per distanza dal Sole alla data mostrata
  const comets = useMemo(() => COMETS.map((c) => ({ c, r: len(space.position(c.id)!) / AU })).sort((a, b) => a.r - b.r), [day, space]); // eslint-disable-line
  const au = (r: number) => `${r.toLocaleString('it-IT', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} au`;
  const s = plain(q.trim()), rank = (n: string) => { const v = plain(n); return v === s ? 0 : v.startsWith(s) ? 1 : 2; }, found = s ? [...space.bodies.values()].filter((b) => plain(b.name).includes(s)).sort((a, b) => rank(a.name) - rank(b.name)) : [];
  const where = (b: (typeof found)[number]) => (b.moon ? space.bodies.get(b.moon.planet)!.name : b.kind);
  return (
    <nav className="panel bodies" aria-label="Corpi celesti">
      <div className="find"><input type="search" placeholder="Cerca un corpo" aria-label="Cerca un corpo" value={q} onChange={(e) => setQ(e.target.value)} /><button className="x" aria-label="Chiudi elenco" onClick={onClose}>×</button></div>
      <div className="scroll">
        {s ? <ul>{found.slice(0, 80).map((b) => <Item at={at} key={b.id} id={b.id} name={b.name} extra={where(b)} />)}{!found.length && <li className="none">Nessun corpo con questo nome.</li>}</ul> : <>
          <ul><Item at={at} id="sun" name="Sole" />{PLANETS.map((p) => {
            const l = [...moonsOf(p.id)].sort((a, b) => (b.radius ?? 0) - (a.radius ?? 0) || a.a - b.a);
            return <li key={p.id} className="planet"><button aria-current={focus === p.id} onClick={() => onPick(p.id)}><i style={{ background: p.color }} /><span>{p.name}</span></button>
              {l.length > 0 && <details><summary>{l.length === 1 ? '1 luna' : `${l.length} lune`}</summary><ul>{l.map((m) => <Item at={at} key={m.id} id={`m:${m.id}`} name={m.name} extra={m.radius ? `${Math.round(m.radius)} km` : undefined} />)}</ul></details>}</li>;
          })}</ul>
          <h3>Satelliti della Terra</h3>
          <ul>{space.sats.list.filter((x) => x.star).map((x) => <Item at={at} key={x.id} id={x.id} name={x.name} />)}</ul>
          {(Object.keys(GROUPS) as Group[]).map((g) => { const l = space.sats.list.filter((x) => x.group === g && !x.star); return l.length ? <details key={g} className="flat"><summary>{GROUPS[g]} ({l.length})</summary><ul>{l.map((x) => <Item at={at} key={x.id} id={x.id} name={x.name} />)}</ul></details> : null; })}
          <h3>Sonde spaziali</h3>
          <ul>{PROBES.map((p) => { const v = space.position(p.id); return <Item at={at} key={p.id} id={p.id} name={p.name} extra={v ? au(len(v) / AU) : 'fuori data'} />; })}</ul>
          <h3>Pianeti nani e asteroidi</h3>
          <ul>{ASTEROIDS.filter((a) => DWARFS.has(a.des)).map((a) => <Item at={at} key={a.id} id={a.id} name={a.name} extra={a.diameter ? `${Math.round(a.diameter)} km` : undefined} />)}</ul>
          {([['Fascia principale', ['MBA', 'IMB', 'OMB']], ['Vicini alla Terra', ['APO', 'AMO', 'ATE', 'IEO']], ['Troiani, centauri e oltre Nettuno', ['TJN', 'CEN', 'TNO']]] as [string, string[]][]).map(([n, c]) => { const l = ASTEROIDS.filter((a) => c.includes(a.cls) && !DWARFS.has(a.des)).sort((a, b) => a.H - b.H); return <details key={n} className="flat"><summary>{n} ({l.length})</summary><ul>{l.map((a) => <Item at={at} key={a.id} id={a.id} name={a.name} extra={a.diameter ? (a.diameter < 1 ? `${Math.round(a.diameter * 1000)} m` : `${Math.round(a.diameter)} km`) : undefined} />)}</ul></details>; })}
          <h3>Comete in viaggio</h3>
          <ul>{comets.slice(0, 12).map(({ c, r }) => <Item at={at} key={c.id} id={c.id} name={c.name} extra={au(r)} />)}</ul>
          <details className="flat"><summary>Altre {comets.length - 12}, dalla più vicina al Sole</summary><ul>{comets.slice(12).map(({ c, r }) => <Item at={at} key={c.id} id={c.id} name={c.name} extra={au(r)} />)}</ul></details>
          <p className="small">Comete: JPL, {new Date(COMETS_DATE).toLocaleDateString('it-IT')}. Satelliti: CelesTrak, {new Date(space.sats.date).toLocaleDateString('it-IT')}.</p>
        </>}
      </div>
    </nav>
  );
}
