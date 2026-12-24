import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** Una voce trovata dalla ricerca o elencata fra gli eventi. */
export interface Row { key: string; title: string; detail: string; go?: () => void }
export interface Section { id: string; title: string; hint: string; rows: Row[]; more?: { title: string; rows: Row[] }; note?: string }

export const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Tutte le parole scritte devono comparire, in qualsiasi ordine, all'inizio di una parola: «iss» non deve trovare «eclissi». */
export const matches = (words: string[], text: string): boolean => { const v = plain(text).split(/[^a-z0-9]+/); return words.every((w) => w.split(/[^a-z0-9]+/).filter(Boolean).every((x) => v.some((y) => y.startsWith(x)))); };

/** Voce principale del menu: il titolo resta visibile, scorre solo il contenuto. Una sola aperta alla volta. */
export function Fold({ id, title, hint, open, onOpen, children }: { id: string; title: string; hint?: string; open: string | null; onOpen: (id: string | null) => void; children: ReactNode }) {
  const on = open === id;
  return <section className={on ? 'fold on' : 'fold'}><h3><button aria-expanded={on} onClick={() => onOpen(on ? null : id)}><span>{title}</span>{hint && <small>{hint}</small>}</button></h3>{on && <div className="scroll">{children}</div>}</section>;
}
export const Rows = ({ rows }: { rows: Row[] }) => <ul className="evs">{rows.map((r) => <li key={r.key}>{r.go ? <button onClick={r.go}><b>{r.title}</b><small>{r.detail}</small></button> : <div className="fixed"><b>{r.title}</b><small>{r.detail}</small></div>}</li>)}</ul>;

/** Pannello di sinistra: ricerca in alto, poi le voci oppure i risultati. */
export function Panel({ label, q, setQ, seek, results, total, open, onClose, children }: { label: string; q: string; setQ: (v: string) => void; seek: number; results: Row[]; total: number; open: string | null; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLInputElement>(null), seen = useRef(0);
  useLayoutEffect(() => { if (seek !== seen.current) { seen.current = seek; box.current?.focus(); box.current?.select(); } }, [seek]);
  const active = plain(q.trim()) !== '';
  return (
    <nav className={`panel bodies${!active && open ? ' opened' : ''}`} aria-label={label}>
      <form className="find" role="search" onSubmit={(e) => { e.preventDefault(); const r = results.find((x) => x.go); if (active && r) { r.go!(); box.current?.blur(); } }}>
        <input ref={box} type="search" enterKeyHint="search" autoComplete="off" placeholder="Cerca corpi, luoghi, eventi" aria-label="Cerca corpi, luoghi, eventi" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { if (q) { e.preventDefault(); setQ(''); } else box.current?.blur(); } }} />
        <button type="button" className="x" aria-label="Chiudi menu" onClick={onClose}>×</button>
      </form>
      {active ? <div className="scroll found" aria-label="Risultati"><Rows rows={results} />{!total && <p className="none">Nessun risultato per «{q.trim()}».</p>}{total > results.length && <p className="small">Primi {results.length} risultati su {total}: aggiungi una parola per restringere.</p>}</div> : children}
    </nav>
  );
}
