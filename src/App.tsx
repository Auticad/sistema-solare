import { Suspense, lazy, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Space, SPEEDS } from './render/space';
import { toJd, toMs } from './engine/time';
import { nearestPeak, nextPeak, showerOf, SHOWERS } from './engine/showers';
import { PLACES, type Place } from './engine/sky';
import { SCALES, load, loadPlace, save, savePlace, type Prefs } from './storage';
import { Bodies } from './ui/Bodies';
import { Events } from './ui/Events';
import { Panel, matches, plain, type Row } from './ui/Menu';
import { eventSections } from './ui/eventList';
import { Help } from './ui/Help';
import { ShowersPanel, showerFromAbove } from './ui/Showers';
import { PLACED, places } from './data/luoghi';
import { HEIGHTS } from './engine/heights';
import { SOURCES } from './engine/tiles';
import { Tip } from './ui/Tip';
import type { Vec3 } from './engine/math';

// Le viste a tutto schermo si scaricano solo quando si aprono: l'avvio resta leggero.
const Compare = lazy(() => import('./ui/Compare').then((m) => ({ default: m.Compare }))), Sky = lazy(() => import('./ui/Sky').then((m) => ({ default: m.Sky }))), Galaxies = lazy(() => import('./ui/Galaxies').then((m) => ({ default: m.Galaxies }))), Trips = lazy(() => import('./ui/Trips').then((m) => ({ default: m.Trips }))), EclipseMap = lazy(() => import('./ui/EclipseMap').then((m) => ({ default: m.EclipseMap })));

const two = (n: number) => String(n).padStart(2, '0');
const localInput = (jd: number) => { const d = new Date(toMs(jd)); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`; };

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState<Space | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let s: Space; const c = canvas.current!;
    try { s = new Space(c, box.current!, load()); } catch (e) { console.error(e); setFailed(true); return; }
    const fit = () => { const r = c.parentElement!.getBoundingClientRect(); s.resize(r.width, r.height); }; fit();
    const ro = new ResizeObserver(fit); ro.observe(c.parentElement!); setSpace(s); (window as unknown as { spazio: Space }).spazio = s;
    void s.refreshSats();
    return () => { ro.disconnect(); s.dispose(); setSpace(null); };
  }, []);
  return (
    <div className="app">
      <div className="sky"><canvas ref={canvas} aria-label="Vista 3D del sistema solare" /><div ref={box} className="tags" /></div>
      {failed && <p className="notice">Questo browser non riesce ad avviare la grafica 3D (WebGL 2). Prova ad aggiornarlo o ad attivare l'accelerazione hardware.</p>}
      {space && <Controls space={space} />}
    </div>
  );
}

function Controls({ space }: { space: Space }) {
  useSyncExternalStore(space.subscribe, space.getVersion);
  const wide = matchMedia('(min-width: 1000px)').matches;
  const [left, setLeft] = useState<'corpi' | 'eventi' | null>(wide ? 'corpi' : null), setList = (v: boolean) => setLeft(v ? 'corpi' : null), [over, setOver] = useState<'confronto' | 'cielo' | 'galassie' | 'viaggi' | 'eclisse' | null>(null), [pathJd, setPathJd] = useState(0), [entry, setEntry] = useState<Vec3 | null>(null), [place, setPlaceState] = useState<Place>(() => loadPlace(PLACES[0])), [show, setShow] = useState(false), [help, setHelp] = useState(false), [card, setCard] = useState(true), [data, setData] = useState(wide), [editing, setEditing] = useState<string | null>(null);
  const prefs = space.prefs, set = (p: Partial<Prefs>) => { const v = { ...prefs, ...p }; save(v); space.setPrefs(v); };
  const setPlace = (p: Place) => { savePlace(p); setPlaceState(p); };
  useEffect(() => { space.hold = over !== null; return () => { space.hold = false; }; }, [over, space]);
  useEffect(() => { space.onFar = () => { setEntry(space.outward()); setOver('galassie'); }; return () => { space.onFar = null; }; }, [space]);
  const openSky = (jd?: number) => { if (jd !== undefined) { space.setJd(jd); space.setSpeed(2); } else if (space.speed > 2) space.setSpeed(2); if (!space.playing) space.toggle(); setOver('cielo'); };
  const [q, setQ] = useState(''), [seek, setSeek] = useState(0), [openBodies, setOpenBodies] = useState<string | null>(null), [openEvents, setOpenEvents] = useState<string | null>(null), [base, setBase] = useState(() => toJd(Date.now()));
  const words = useMemo(() => plain(q).split(/\s+/).filter(Boolean), [q]), need = left === 'eventi' || words.length > 0;
  const sections = useMemo(() => (need ? eventSections(space, place, base, (jd) => openSky(jd), (s, peak) => { const v = { ...space.prefs, shower: s.id }; save(v); space.setPrefs(v); showerFromAbove(space, peak); setShow(false); }, (jd) => { setPathJd(jd); setOver('eclisse'); }, () => setOver('viaggi')) : []), [need, space, place, base]); // eslint-disable-line
  /** Ricerca unica: prima i nomi che iniziano come il testo scritto, poi gli eventi, poi le corrispondenze parziali. */
  const hits = useMemo(() => {
    if (!words.length) return []; const s = words.join(' '), l: { r: Row; at: number }[] = [], close = (go: () => void) => () => { go(); if (!wide) setLeft(null); };
    for (const b of space.bodies.values()) { const n = plain(b.name), type = b.moon ? `luna di ${space.bodies.get(b.moon.planet)!.name}` : b.kind; if (words.length > 1 ? matches(words, `${b.name} ${type}`) : n.includes(s)) l.push({ at: n === s ? 0 : n.startsWith(s) ? 1 : n.includes(` ${s}`) || n.includes(`/${s}`) ? 3 : 5, r: { key: b.id, title: b.name, detail: type, go: close(() => space.go(b.id)) } }); }
    for (const id of PLACED) { const host = space.bodies.get(id)!; for (const p of places(id)) { const n = plain(p.name); if (words.length > 1 ? matches(words, `${p.name} ${host.name} ${p.kind}`) : n.includes(s)) l.push({ at: n === s ? 1 : n.startsWith(s) ? 2 : n.includes(` ${s}`) ? 4 : 6, r: { key: `@${id}${p.name}`, title: p.name, detail: `${p.kind}, ${host.name}`, go: close(() => space.visit(id, p)) } }); } }
    for (const x of sections) for (const r of [...x.rows, ...(x.more?.rows ?? [])]) if (matches(words, `${x.title} ${r.title}`)) l.push({ at: !r.go ? 6 : plain(r.title).startsWith(s) || plain(x.title).startsWith(s) ? 2 : 4, r: { ...r, key: x.id + r.key, title: r.title, detail: `${x.title}: ${r.detail}`, go: r.go && close(r.go) } });
    return l.sort((a, b) => a.at - b.at);
  }, [words, sections, space]); // eslint-disable-line
  const search = () => { if (!left) setLeft('corpi'); if (!wide) setShow(false); setSeek((n) => n + 1); };
  const [toast, setToast] = useState('');
  useEffect(() => { if (!space.notice) return; setToast(space.notice); space.notice = ''; }, [space.notice, space]);
  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(''), 4200); return () => window.clearTimeout(id); }, [toast]);
  useEffect(() => { setCard(true); }, [space.focus]);
  // il corpo scelto resta al centro della zona lasciata libera dai pannelli
  useEffect(() => {
    const fit = () => {
      const q = (s: string) => document.querySelector(s)?.getBoundingClientRect(), W = innerWidth, H = innerHeight, head = q('header'), top = head?.bottom ?? 0, foot = q('footer')?.top ?? H, l = q('.bodies'), c = q('.side > *');
      if (head) document.documentElement.style.setProperty('--head', `${Math.round(head.height)}px`);
      if (wide) { const a = l?.right ?? 0, b = c?.left ?? W; space.setFree(a, top, b - a, foot - top); } else space.setFree(0, top, W, Math.min(foot, c?.top ?? foot) - top);
    };
    fit(); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit);
  }, [space, space.focus, left, openBodies, openEvents, show, card, data, wide, prefs.shower]);

  const finder = useRef(search); finder.current = search;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement; if (el.closest('input, select, dialog, .full') || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key; if (k === ' ' && el.closest('button, summary')) return;
      const act: Record<string, () => void> = { ' ': () => space.toggle(), ArrowLeft: () => space.nudge(0.09, 0), ArrowRight: () => space.nudge(-0.09, 0), ArrowUp: () => space.nudge(0, 0.07), ArrowDown: () => space.nudge(0, -0.07), '+': () => space.zoom(0.8), '-': () => space.zoom(1.25), '.': () => space.setSpeed(space.speed + 1), ',': () => space.setSpeed(space.speed - 1), PageUp: () => space.close && space.setTilt(space.tilt + 6), PageDown: () => space.close && space.setTilt(space.tilt - 6), q: () => space.close && space.turn(-8), e: () => space.close && space.turn(8), Home: () => space.overview(), r: () => space.flip(), n: () => space.now(), Escape: () => space.unpin(), '/': () => finder.current() };
      const f = act[k] ?? act[k.toLowerCase()]; if (f) { e.preventDefault(); f(); }
      else if (/^[0-9]$/.test(k)) { e.preventDefault(); space.go(['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'][+k]); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [space]);

  const shower = showerOf(prefs.shower), d = new Date(toMs(space.jd)), info = space.info(), many = info.b.planet && info.b.planet.id !== 'mercury' && info.b.planet.id !== 'venus';
  const pick = (id: string) => { space.go(id); if (!wide) setList(false); };
  return (
    <>
      <header>
        <h1>Sistema solare</h1>
        <div className="group">
          <button className="btn" aria-expanded={left === 'corpi'} onClick={() => { setQ(''); setLeft(left === 'corpi' ? null : 'corpi'); if (!wide) setShow(false); }}>Corpi</button>
          <button className="btn" aria-expanded={left === 'eventi'} onClick={() => { setQ(''); setLeft(left === 'eventi' ? null : 'eventi'); if (!wide) setShow(false); }}>Eventi</button>
          <button className="btn" onClick={() => setOver('confronto')}>Confronto</button>
          <button className="btn" onClick={() => openSky()}>Cielo</button>
          <button className="btn" onClick={() => { setEntry(null); setOver('galassie'); }}>Galassie</button>
          <button className="btn" aria-expanded={show} onClick={() => { setShow(!show); if (!wide) setList(false); }}>Mostra</button>
          <button className="btn minor" onClick={search}>Cerca</button>
          <button className="btn minor" aria-label="Vista generale" onClick={() => space.overview()}>Vista<span className="long"> generale</span></button>
          <button className="btn minor" onClick={() => setHelp(true)}>Aiuto</button>
        </div>
      </header>

      {left && <Panel label={left === 'corpi' ? 'Corpi celesti' : 'Eventi'} q={q} setQ={setQ} seek={seek} results={hits.slice(0, 60).map((h) => h.r)} total={hits.length} open={left === 'corpi' ? openBodies : openEvents} onClose={() => setLeft(null)}>
        {left === 'corpi' ? <Bodies space={space} onPick={pick} open={openBodies} onOpen={setOpenBodies} /> : <Events space={space} sections={wide ? sections : sections.map((x) => ({ ...x, rows: x.rows.map((r) => ({ ...r, go: r.go && (() => { r.go!(); setLeft(null); }) })) }))} base={base} setBase={setBase} open={openEvents} onOpen={setOpenEvents} />}
      </Panel>}

      <div className="tips"><i className="spot" /><Tip space={space} /></div>
      <div className="side">
        {show && <section className="panel show" aria-label="Che cosa mostrare">
          {([['orbits', 'Orbite e traiettorie'], ['axes', 'Assi di rotazione'], ['names', 'Nomi'], ['minor', 'Lune irregolari'], ['sats', 'Satelliti artificiali'], ['probes', 'Sonde spaziali'], ['asteroids', 'Asteroidi'], ['hover', 'Dati al passaggio del mouse']] as const).map(([k, l]) =>
            <label key={k} className="check"><input type="checkbox" checked={prefs[k]} onChange={(e) => set({ [k]: e.target.checked })} />{l}</label>)}
          <label className="check pick">Sciame meteorico <select value={prefs.shower ?? ''} onChange={(e) => { const s = showerOf(e.target.value); set({ shower: s?.id ?? null }); if (s) { setShow(false); showerFromAbove(space, nextPeak(s, space.jd)); } }}><option value="">Nessuno</option>{SHOWERS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <p className="legend">Comete</p>
          <div className="seg" role="group" aria-label="Comete">{([['no', 'Nessuna'], ['giove', 'Entro Giove'], ['tutte', 'Entro Nettuno']] as const).map(([v, l]) => <button key={v} aria-pressed={prefs.comets === v} onClick={() => set({ comets: v })}>{l}</button>)}</div>
          <p className="legend">Dimensioni</p>
          <div className="seg" role="group" aria-label="Dimensioni dei corpi">{SCALES.map((v) => <button key={v} aria-pressed={prefs.scale === v} onClick={() => set({ scale: v })}>{v === 1 ? 'Reali' : `× ${v}`}</button>)}</div>
          <p className="small">{prefs.scale === 1 ? 'Dimensioni e distanze sono nella stessa scala.' : `Ogni corpo, con le orbite delle sue lune, è ${prefs.scale} volte più grande: le proporzioni fra i corpi restano reali, le distanze dal Sole pure.`}</p>
        </section>}
        {shower && !show && <ShowersPanel space={space} shower={shower} place={place} onPick={(s) => { set({ shower: s.id }); showerFromAbove(space, nearestPeak(s, space.jd)); }} onClose={() => set({ shower: null })} onSky={openSky} />}
        {card && (wide || !show) && (wide || !shower) && <section className="panel card" aria-label="Scheda del corpo scelto">
          <div className="top"><div><p className="kind">{info.type}</p><h2>{info.b.name}</h2></div><button className="x" aria-label="Chiudi scheda" onClick={() => setCard(false)}>×</button></div>
          {data && !(wide && space.close) && <dl>{info.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          {data && !(wide && space.close) && info.note && <p className="small">{info.note}</p>}
          <div className="group">
            {!wide && <button className="btn" aria-expanded={data} onClick={() => setData(!data)}>Dati</button>}
            {many && (wide || !space.close) && <button className="btn" onClick={() => space.system(info.b.id)}>Con le lune</button>}
            {info.b.id !== 'sun' && (wide || !space.close) && <button className="btn" onClick={() => space.go(info.b.id)}>Avvicina</button>}
            {info.b.moon && (wide || !space.close) && <button className="btn" onClick={() => space.system(info.b.moon!.planet)}>{info.b.moon.planet === 'earth' ? 'Vai alla Terra' : `Vai a ${space.bodies.get(info.b.moon.planet)!.name}`}</button>}
            {info.b.sat && <button className="btn" onClick={() => space.go(info.b.id, 21000 * prefs.scale)}>Vedi l'orbita</button>}
            {info.b.probe && <button className="btn" onClick={() => space.route(info.b.id)}>Vedi la rotta</button>}
            {info.b.ast && (wide || !space.close) && <button className="btn" onClick={() => space.go(info.b.id, Math.max(5, info.b.ast!.a * 3.2) * 149597870)}>Vedi l'orbita</button>}
            {info.b.comet && <button className="btn" onClick={() => space.go(info.b.id, 9 * 149597870)}>Vedi la traiettoria</button>}
          </div>
          {SOURCES[info.b.id] && <div className="ground">
            <div className="group">
              <button className="btn" onClick={() => space.descend()}>Superficie</button>
              <select aria-label="Vai a un luogo della superficie" value="" onChange={(e) => { const p = places(info.b.id)[+e.target.value]; if (p) space.visit(info.b.id, p); }}><option value="">Vai a un luogo</option>{places(info.b.id).map((p, i) => ({ p, i })).filter((x) => x.p.top).sort((a, b) => a.p.name.localeCompare(b.p.name, 'it', { numeric: true })).map(({ p, i }) => <option key={i} value={i}>{p.name}, {p.kind}</option>)}</select>
            </div>
            {space.surface && <>
              {HEIGHTS[info.b.id] && <>
                <label className="lean"><span>Inclinazione</span><input type="range" min={0} max={82} step={1} value={Math.round(space.tilt)} aria-label="Inclinazione della vista" aria-valuetext={`${Math.round(space.tilt)} gradi`} onChange={(e) => space.setTilt(+e.target.value)} /></label>
                <div className="lean"><span>Rilievo</span><div className="seg" role="group" aria-label="Altezza del rilievo">{[1, 2, 4].map((v) => <button key={v} aria-pressed={space.boost === v} onClick={() => space.setBoost(v)}>{v === 1 ? 'Reale' : `× ${v}`}</button>)}</div></div>
                {Math.abs(space.heading) > 2 && <div className="group"><button className="btn" onClick={() => space.turn(-space.heading)}>Nord in alto</button></div>}
              </>}
              <div className="group light">{HEIGHTS[info.b.id] && <button className="btn" onClick={() => space.lowSun()}>Luce radente</button>}<label className="check"><input type="checkbox" checked={space.full} onChange={(e) => space.setFull(e.target.checked)} />Luce uniforme</label></div>
              {(wide || data) && <p className="small" data-surface>Al centro: {space.surface.place}. Distanza {space.surface.height}.{space.surface.soil ? ` Altezza del suolo ${space.surface.soil}.` : ''} {space.surface.loading ? 'Scarico il dettaglio.' : `Dettaglio: ${space.surface.detail}.`} Mappa: {space.surface.credit}.{(wide || data) && space.surface.note ? ` ${space.surface.note}` : ''}</p>}
            </>}
          </div>}
          {!!info.b.probe?.encounters.length && <div className="group meets" role="group" aria-label="Rivivi un incontro"><span>Rivivi l'incontro con</span>{info.b.probe.encounters.map((e, k) => <button key={e.jd} className="btn" onClick={() => space.meet(info.b.id, k)}>{space.bodies.get(e.host)!.name}</button>)}</div>}
        </section>}
      </div>

      <footer className="panel">
        <div className="when">
          {editing === null
            ? <button className="date" title="Scegli una data" onClick={() => setEditing(localInput(space.jd))}><b>{d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}</b><span>{two(d.getHours())}:{two(d.getMinutes())}:{two(d.getSeconds())}</span></button>
            : <form onSubmit={(e) => { e.preventDefault(); const t = new Date(editing).getTime(); if (Number.isFinite(t)) space.setJd(toJd(t)); setEditing(null); }}><input type="datetime-local" autoFocus aria-label="Data e ora" value={editing} min="1800-01-02T00:00" max="2049-12-31T00:00" onChange={(e) => setEditing(e.target.value)} /><button className="btn main">Vai</button></form>}
          <button className="btn" onClick={() => { setEditing(null); space.now(); }}>Adesso</button>
        </div>
        <div className="play">
          <button className="btn" aria-pressed={space.reverse} title="Inverti il verso del tempo" onClick={() => space.flip()}>{space.reverse ? 'Indietro' : 'Avanti'}</button>
          <button className="btn main" onClick={() => space.toggle()}>{space.playing ? 'Pausa' : 'Riprendi'}</button>
          <label className="speed"><span>{SPEEDS[space.speed][1]}</span><input type="range" min={0} max={SPEEDS.length - 1} step={1} value={space.speed} aria-label="Velocità del tempo" aria-valuetext={SPEEDS[space.speed][1]} onChange={(e) => space.setSpeed(+e.target.value)} /></label>
        </div>
      </footer>
      <Suspense fallback={null}>
      {over === 'confronto' && <Compare onClose={() => setOver(null)} onGo={(id) => { setOver(null); space.go(id); }} />}
      {over === 'cielo' && <Sky space={space} place={place} onPlace={setPlace} onClose={() => setOver(null)} />}
      {over === 'galassie' && <Galaxies entry={entry} onClose={() => setOver(null)} onSolar={() => { setOver(null); space.overview(); }} />}
      {over === 'viaggi' && <Trips space={space} onClose={() => setOver(null)} />}
      {over === 'eclisse' && <EclipseMap start={pathJd} place={place} onPlace={setPlace} onClose={() => setOver(null)} onSee={(jd) => { setOver(null); const m = space.direction('earth', 'm:301', jd); space.show(jd - 0.045, 'earth', 26000, [m[0], m[1], m[2] + 0.12], 2); }} />}
      </Suspense>
      {toast && <p className="toast" role="status">{toast}</p>}
      {help && <Help onClose={() => setHelp(false)} />}
    </>
  );
}
