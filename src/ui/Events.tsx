import { toJd } from '../engine/time';
import type { Space } from '../render/space';
import { Fold, Rows, type Section } from './Menu';
import { day } from './dates';

export function Events({ space, sections, base, setBase, open, onOpen }: { space: Space; sections: Section[]; base: number; setBase: (jd: number) => void; open: string | null; onOpen: (id: string | null) => void }) {
  const today = toJd(Date.now());
  return <>
    <div className="from"><span>Dal {day(base)}</span>{Math.abs(space.jd - base) > 20 && <button className="link" onClick={() => setBase(space.jd)}>Usa la data mostrata</button>}{Math.abs(base - today) > 2 && <button className="link" onClick={() => setBase(today)}>Torna a oggi</button>}</div>
    {sections.map((s) => <Fold key={s.id} id={s.id} title={s.title} hint={s.hint} open={open} onOpen={onOpen}>
      <Rows rows={s.rows} />{s.more && <details className="flat"><summary>{s.more.title}</summary><Rows rows={s.more.rows} /></details>}{s.note && <p className="small">{s.note}</p>}
    </Fold>)}
  </>;
}
