import { useEffect, useRef, useState } from 'react';
import { GalaxyView, type ViewName } from '../render/galaxy';
import { GALACTIC_YEAR, KPC, R0, SUN_SPEED } from '../engine/milkyway';
import { HOLES, facts, type Hole } from '../engine/blackhole';
import { CATALOG, CLUSTERS, DWARFS, GALAXIES, NEIGHBORS, galaxy, photoOf } from '../engine/galaxies';
import type { Vec3 } from '../engine/math';

const n = (v: number, d = 0) => v.toLocaleString('it-IT', { maximumFractionDigits: d, minimumFractionDigits: d });
const span = (ly: number) => (ly >= 1e6 ? `${(ly / 1e6).toLocaleString('it-IT', { maximumFractionDigits: 1 })} milioni di anni luce` : ly >= 100000 ? `${n(Math.round(ly / 1000) * 1000)} anni luce` : ly >= 1000 ? `${n(Math.round(ly / 100) * 100)} anni luce` : `${n(Math.round(ly / 10) * 10)} anni luce`);
const mass = (m: number) => (m >= 1e9 ? `${n(m / 1e9, 1)} miliardi di Soli` : `${n(m / 1e6, 1)} milioni di Soli`);

/** Disegno in scala: orizzonte e ombra del buco nero accanto a orbite note del sistema solare. Misure in unita' astronomiche. */
function Scale({ h }: { h: Hole }) {
  const f = facts(h), big = h.id === 'm87', rings: [number, string][] = big ? [[30.07, 'Nettuno'], [39.5, 'Plutone'], [170, 'Voyager 1']] : [[0.387, 'Mercurio'], [0.723, 'Venere'], [1, 'Terra']], top = Math.max(f.shadowAu, rings[rings.length - 1][0]) * 1.08, k = 92 / top;
  return (
    <svg className="scale" viewBox="-100 -100 300 200" role="img" aria-label={`${h.name} in scala con ${big ? 'le orbite esterne del sistema solare' : 'le orbite dei pianeti interni'}`}>
      {rings.map(([r, name], i) => <g key={name}><circle r={r * k} className="orb" /><line x1={r * k * 0.7} y1={-r * k * 0.7} x2={108} y2={-78 + i * 26} className="lead" /><text x={112} y={-74 + i * 26}>{name}</text></g>)}
      <circle r={f.shadowAu * k} className="shadow" /><circle r={Math.max(1.2, f.rsAu * k)} className="hole" />
      <line x1={f.shadowAu * k * 0.7} y1={f.shadowAu * k * 0.7} x2={108} y2={30} className="lead" /><text x={112} y={34}>ombra</text>
      <line x1={0} y1={Math.max(1.2, f.rsAu * k) * 0.6} x2={108} y2={56} className="lead" /><text x={112} y={60}>orizzonte</text>
      {!big && <><circle r={0.9} className="sun" /><text x={112} y={86} className="dim">punto giallo: il Sole</text></>}
    </svg>
  );
}

export function Galaxies({ entry, onClose, onSolar }: { entry: Vec3 | null; onClose: () => void; onSolar: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), tags = useRef<HTMLDivElement>(null), side = useRef<HTMLElement>(null), [view, setView] = useState<GalaxyView | null>(null), [, tick] = useState(0);
  const wide = matchMedia('(min-width: 1000px)').matches, [data, setData] = useState(wide), [hole, setHole] = useState<Hole['id']>('sgra'), [lost, setLost] = useState(false), [lostPic, setLostPic] = useState(''), [toast, setToast] = useState('');
  const solar = useRef(onSolar); solar.current = onSolar;
  useEffect(() => {
    const c = canvas.current!, v = new GalaxyView(c, tags.current!, entry); v.onSolar = () => solar.current();
    const fit = () => { const r = c.parentElement!.getBoundingClientRect(); v.resize(r.width, r.height); }; fit(); const ro = new ResizeObserver(fit); ro.observe(c.parentElement!);
    const off = v.subscribe(() => { if (v.notice) { setToast(v.notice); v.notice = ''; } tick((k) => k + 1); }); setView(v); (window as unknown as { galassia: GalaxyView }).galassia = v;
    return () => { off(); ro.disconnect(); v.dispose(); };
  }, []); // eslint-disable-line
  useEffect(() => { if (!toast) return; const id = window.setTimeout(() => setToast(''), 4200); return () => window.clearTimeout(id); }, [toast]);
  // la galassia resta al centro della zona non coperta dal pannello
  useEffect(() => {
    if (!view) return; const fit = () => { const s = canvas.current!.parentElement!.getBoundingClientRect(), p = side.current?.getBoundingClientRect(); if (!p) return; if (wide) view.setFree(0, 0, p.left - s.left, s.height); else view.setFree(0, 0, s.width, Math.max(s.height * 0.35, p.top - s.top)); };
    fit(); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit);
  }, [view, view?.mode, view?.galaxy, data, hole, wide]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select') || e.ctrlKey || e.metaKey || e.altKey) return; const act: Record<string, () => void> = { Escape: onClose, ArrowLeft: () => view?.nudge(0.09, 0), ArrowRight: () => view?.nudge(-0.09, 0), ArrowUp: () => view?.nudge(0, 0.07), ArrowDown: () => view?.nudge(0, -0.07), '+': () => view?.zoom(0.8), '-': () => view?.zoom(1.25) };
      const f = act[e.key]; if (f) { e.preventDefault(); f(); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose, view]);
  const h = HOLES.find((x) => x.id === hole)!, f = facts(h), mode = view?.mode ?? 'via', buco = mode === 'buco', g = galaxy(view?.galaxy ?? GALAXIES[0].id), pic = photoOf(g);
  const title = { via: 'Via Lattea', galassia: 'Galassie vicine', mappa: 'Mappa delle distanze', buco: 'Buchi neri' }[mode], far = [...GALAXIES].sort((a, b) => a.dist - b.dist);
  return (
    <div className="full galaxies" role="dialog" aria-label="Galassie">
      <div className="fullbar"><h2>Galassie</h2><button className="btn" onClick={onClose}>Sistema solare</button></div>
      <div className="stagebox">
        <canvas ref={canvas} aria-label={buco ? `Simulazione di un buco nero come ${h.name}` : mode === 'galassia' ? `Ricostruzione 3D della galassia ${g.name}` : mode === 'mappa' ? 'Mappa 3D delle galassie vicine' : 'Vista 3D della Via Lattea'} /><div ref={tags} className="tags" />
        {buco && <p className="stagenote">Simulazione, non una fotografia</p>}
        {mode === 'galassia' && <p className="stagenote">Ricostruzione, non una fotografia</p>}
        {mode === 'mappa' && view && <p className="stagenote">Distanze in scala. Galassie ingrandite fino a {n(Math.round(view.mag))} volte</p>}
        {view && <section ref={side} className="panel gside" aria-label={title}>
          <div className="seg four" role="group" aria-label="Che cosa guardare">{([['via', 'Via Lattea'], ['galassia', 'Galassie'], ['mappa', 'Mappa'], ['buco', 'Buchi neri']] as const).map(([m, l]) => <button key={m} aria-pressed={mode === m} onClick={() => view.setMode(m)}>{l}</button>)}</div>
          {mode === 'galassia' ? <>
            <div className="chips" role="group" aria-label="Quale galassia">{GALAXIES.map((x) => <button key={x.id} className="btn" aria-pressed={g.id === x.id} onClick={() => view.show(x.id)}>{x.name}</button>)}</div>
            <p className="legend">Punti di vista</p>
            <div className="group views">{([['terra', g.tilt === null ? 'Insieme' : 'Come dalla Terra'], ['alto', "Dall'alto"], ['taglio', 'Di taglio']] as [ViewName, string][]).map(([v, l]) => <button key={v} className="btn" onClick={() => view.look(v)}>{l}</button>)}</div>
            <div className="checks">{([['names', 'Nomi'], ['dust', 'Polvere']] as const).map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={view[k]} onChange={(e) => view.set({ [k]: e.target.checked })} />{l}</label>)}</div>
            {g.id === 'm87' && <div className="group"><button className="btn main" onClick={() => { setHole('m87'); setLost(false); view.setMode('buco'); }}>Guarda il suo buco nero</button></div>}
            {!wide && <div className="group"><button className="btn" aria-expanded={data} onClick={() => setData(!data)}>Dati e foto</button></div>}
            {data && <>
              <h3 className="gname">{g.name} <span>{g.catalog === g.name ? '' : g.catalog}</span></h3>
              <dl>
                <div><dt>Tipo</dt><dd>{g.kind}</dd></div>
                <div><dt>Costellazione</dt><dd>{g.where}</dd></div>
                <div><dt>Distanza</dt><dd>circa {span(g.dist)}</dd></div>
                <div><dt>{g.id === 'antenne' ? 'Estensione con le code' : 'Diametro'}</dt><dd>circa {span(g.size)}</dd></div>
                {g.tilt !== null && <div><dt>Inclinazione vista da qui</dt><dd>{g.tilt}° {g.tilt < 30 ? '(quasi di faccia)' : g.tilt > 70 ? '(quasi di taglio)' : ''}</dd></div>}
              </dl>
              <p className="small">{g.about}</p>
              <figure className="photo">
                {lostPic === g.id ? <p className="small">La foto vera si scarica da internet: ora non è raggiungibile.</p> : <img key={g.id} src={pic.src} alt={`Fotografia della galassia ${g.name} ripresa dal telescopio Hubble`} loading="lazy" onError={() => setLostPic(g.id)} />}
                <figcaption>Foto vera, telescopio Hubble: {g.shows}. Crediti: <a href={pic.page} target="_blank" rel="noreferrer">{g.credit}</a>, CC BY 4.0</figcaption>
              </figure>
              <p className="small">Il modello 3D è una ricostruzione: tipo, dimensioni, inclinazione e struttura seguono le osservazioni, i singoli punti sono indicativi. Girandolo vedi la galassia da lati che dalla Terra non si possono osservare.</p>
            </>}
          </> : mode === 'mappa' ? <>
            <p className="legend">Punti di vista</p>
            <div className="group views">{([['insieme', 'Insieme'], ['alto', "Dall'alto"], ['locale', 'Gruppo Locale']] as [ViewName, string][]).map(([v, l]) => <button key={v} className="btn" onClick={() => view.look(v)}>{l}</button>)}</div>
            <div className="checks">{([['others', 'Altre galassie'], ['clusters', 'Ammassi']] as const).map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={view[k]} onChange={(e) => view.set({ [k]: e.target.checked })} />{l}</label>)}</div>
            <ul className="far">{far.map((x) => <li key={x.id}><button onClick={() => view.show(x.id)}><span>{x.name}</span><span>{span(x.dist)}</span></button></li>)}</ul>
            {view.clusters && <ul className="far">{CLUSTERS.map((c) => <li key={c.id}><button onClick={() => view.focus([c.at[0] / KPC, c.at[1] / KPC, c.at[2] / KPC])}><span>{c.name}</span><span>{span(c.dist)}</span></button></li>)}</ul>}
            {view.others && <details className="flat"><summary>Altre {NEIGHBORS.length} galassie luminose</summary><ul className="far">{[...NEIGHBORS].sort((a, b) => a.dist - b.dist).map((g) => <li key={g.key}><button onClick={() => view.focus([g.at[0] / KPC, g.at[1] / KPC, g.at[2] / KPC])}><span>{g.name}</span><span>{span(g.dist)}</span></button></li>)}</ul></details>}
            <p className="small">La Via Lattea è al centro. Ogni galassia sta nella sua direzione e alla sua distanza; l'asta la collega al piano della Via Lattea e i cerchi segnano 2,5, 10, 25, 50 e 75 milioni di anni luce. Tocca un nome ricostruito per visitare la galassia, gli altri per centrare la mappa.</p>
            <p className="small">Punti gialli: {NEIGHBORS.length} galassie luminose. Punti azzurri: {DWARFS.length} galassie nane. Posizioni e distanze dal <a href={CATALOG.url} target="_blank" rel="noreferrer">Local Volume Database</a> ({CATALOG.version}), che arriva a circa 40 milioni di anni luce: oltre, la mappa è vuota perché il catalogo finisce, non perché manchino galassie. Le distanze hanno un'incertezza del 5-10 per cento, che allunga i gruppi lungo la linea di vista.</p>
            <p className="small">Ammassi: la Vergine ha circa {n(CLUSTERS[0].members)} galassie, la Fornace circa {CLUSTERS[1].members}. I punti arancioni ne indicano posizione ed estensione, non sono galassie catalogate.</p>
          </> : !buco ? <>
            <p className="legend">Punti di vista</p>
            <div className="group views">{([['insieme', 'Insieme'], ['alto', "Dall'alto"], ['taglio', 'Di taglio'], ['centro', 'Centro'], ['sole', 'Dal Sole']] as [ViewName, string][]).map(([v, l]) => <button key={v} className="btn" onClick={() => view.look(v)}>{l}</button>)}</div>
            {view.nearSun && <div className="group"><button className="btn main" onClick={onSolar}>Entra nel sistema solare</button></div>}
            <div className="checks">{([['names', 'Nomi dei bracci'], ['orbit', 'Orbita del Sole'], ['dust', 'Polvere']] as const).map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={view[k]} onChange={(e) => view.set({ [k]: e.target.checked })} />{l}</label>)}</div>
            {!wide && <div className="group"><button className="btn" aria-expanded={data} onClick={() => setData(!data)}>Dati</button></div>}
            {data && <>
              <dl>
                <div><dt>Distanza della vista</dt><dd data-dist>{span(view.dist)}</dd></div>
                <div><dt>Diametro del disco</dt><dd>circa 100.000 anni luce</dd></div>
                <div><dt>Dal Sole al centro</dt><dd>{n(Math.round((R0 * KPC) / 100) * 100)} anni luce</dd></div>
                <div><dt>Velocità del Sole</dt><dd>{SUN_SPEED} km/s</dd></div>
                <div><dt>Un giro del Sole</dt><dd>circa {n(Math.round(GALACTIC_YEAR / 5) * 5)} milioni di anni</dd></div>
              </dl>
              <p className="small">Ricostruzione dalle misure. I bracci seguono le distanze di circa 200 regioni dove nascono stelle (Reid e altri, 2019). Il lato oltre il centro non ha misure dirette: lì le spirali sono prolungate. I singoli punti sono indicativi, non stelle vere.</p>
            </>}
          </> : <>
            <div className="seg" role="group" aria-label="Quale buco nero">{HOLES.map((x) => <button key={x.id} aria-pressed={hole === x.id} onClick={() => { setHole(x.id); setLost(false); }}>{x.name}</button>)}</div>
            <label className="check"><input type="checkbox" checked={view.disk} onChange={(e) => view.set({ disk: e.target.checked })} />Disco di gas</label>
            {!wide && <div className="group"><button className="btn" aria-expanded={data} onClick={() => setData(!data)}>Dati e foto</button></div>}
            {data && <>
              <dl>
                <div><dt>Dove</dt><dd>{h.where}</dd></div>
                <div><dt>Massa</dt><dd>{mass(h.mass)}</dd></div>
                <div><dt>Distanza</dt><dd>{span(h.dist)}</dd></div>
                <div><dt>Raggio dell'orizzonte</dt><dd>{f.rsAu >= 1 ? `${n(f.rsAu)} au` : `${n(f.rsKm / 1e6, 1)} milioni di km`}</dd></div>
                <div><dt>Ombra vista dalla Terra</dt><dd>{n(f.microarcsec)} milionesimi di secondo d'arco</dd></div>
              </dl>
              <figure className="photo">
                {lost ? <p className="small">La foto vera si scarica da internet: ora non è raggiungibile.</p> : <img src={h.photo} alt={`Fotografia radio di ${h.name}: un anello luminoso attorno a un centro scuro`} loading="lazy" onError={() => setLost(true)} />}
                <figcaption>Foto vera del {h.year}, onde radio a 1,3 mm. Crediti: <a href={h.page} target="_blank" rel="noreferrer">{h.credit}</a>, CC BY 4.0</figcaption>
              </figure>
              <Scale h={h} />
              <p className="small">{h.id === 'm87' ? "L'orizzonte da solo supera l'orbita di Plutone." : "L'ombra starebbe dentro l'orbita di Mercurio."} La simulazione mostra un buco nero che non ruota, con un disco sottile di gas: la gravità piega la luce, per questo il retro del disco appare sopra e sotto l'ombra. Il lato che ruota verso di te è più luminoso.</p>
            </>}
          </>}
        </section>}
      </div>
      {toast && <p className="toast" role="status">{toast}</p>}
    </div>
  );
}
