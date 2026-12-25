import { useEffect, useMemo, useRef, useState } from 'react';
import { centralPath, localView, solarEclipses, summary } from '../engine/eclipsePath';
import { KIND } from '../engine/events';
import { PLACES, type Place } from '../engine/sky';
import { day, hour, num } from './dates';

const where = (lat: number, lon: number) => `${num(Math.abs(lat), 1)}° ${lat >= 0 ? 'N' : 'S'}, ${num(Math.abs(lon), 1)}° ${lon >= 0 ? 'E' : 'O'}`;
const span = (s: number) => `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;

/** Un'eclisse di Sole sulla carta della Terra: la fascia dove e' totale o anulare, e che cosa si vede dal luogo scelto. */
export function EclipseMap({ start, place, onPlace, onSee, onClose }: { start: number; place: Place; onPlace: (p: Place) => void; onSee: (jd: number) => void; onClose: () => void }) {
  const list = useMemo(() => solarEclipses(start - 2, 10), [start]), [pick, setPick] = useState(0), [world, setWorld] = useState(false), [msg, setMsg] = useState(''), canvas = useRef<HTMLCanvasElement>(null), [img, setImg] = useState<HTMLImageElement | null>(null);
  const e = list[pick], path = useMemo(() => centralPath(e.jd), [e]), sum = useMemo(() => summary(path), [path]), local = useMemo(() => localView(e.jd, place.lat, place.lon), [e, place]), known = PLACES.some((p) => p.name === place.name);
  useEffect(() => { const i = new Image(); i.onload = () => setImg(i); i.src = `${import.meta.env.BASE_URL}textures/earth.webp`; }, []);
  useEffect(() => { const k = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const locate = () => { if (!navigator.geolocation) { setMsg('Questo browser non fornisce la posizione.'); return; } setMsg('Attendo la posizione...'); navigator.geolocation.getCurrentPosition((g) => { setMsg(''); onPlace({ name: 'La mia posizione', lat: +g.coords.latitude.toFixed(3), lon: +g.coords.longitude.toFixed(3) }); }, () => setMsg('Posizione non disponibile: scegli una città.'), { timeout: 10000 }); };

  useEffect(() => {
    const c = canvas.current!, x = c.getContext('2d')!;
    const paint = () => {
      const b = c.parentElement!.getBoundingClientRect(), r = Math.min(2, devicePixelRatio || 1), w = b.width, h = b.height; if (w < 10 || h < 10) return; c.width = w * r; c.height = h * r; x.setTransform(r, 0, 0, r, 0, 0);
      // longitudini rese continue lungo il percorso, cosi' una fascia che attraversa il cambio di data non si spezza
      const L: number[] = []; for (const p of path) { let l = p.lon; if (L.length) { while (l - L[L.length - 1] > 180) l -= 360; while (l - L[L.length - 1] < -180) l += 360; } L.push(l); }
      const near = (l: number, ref: number) => { while (l - ref > 180) l -= 360; while (l - ref < -180) l += 360; return l; };
      let lon0 = -180, lon1 = 180, lat0 = -90, lat1 = 90; const showCity = !!local?.seen;
      if (!world && path.length) {
        const lons = [...L], lats = path.flatMap((p) => [p.north[0], p.south[0]]); if (showCity) { lons.push(near(place.lon, L[L.length >> 1])); lats.push(place.lat); }
        lon0 = Math.min(...lons) - 9; lon1 = Math.max(...lons) + 9; lat0 = Math.max(-90, Math.min(...lats) - 9); lat1 = Math.min(90, Math.max(...lats) + 9);
        const want = (w / h) * (lat1 - lat0); if (want > lon1 - lon0) { const m = (lon0 + lon1) / 2; lon0 = m - want / 2; lon1 = m + want / 2; } else { const m = (lat0 + lat1) / 2, hh = ((lon1 - lon0) * h) / w; lat0 = m - hh / 2; lat1 = m + hh / 2; if (lat0 < -90) { lat1 += -90 - lat0; lat0 = -90; } if (lat1 > 90) { lat0 -= lat1 - 90; lat1 = 90; } }
        if (lon1 - lon0 > 359 || lat1 - lat0 > 179) { lon0 = -180; lon1 = 180; lat0 = -90; lat1 = 90; }
      }
      const X = (lon: number) => ((lon - lon0) / (lon1 - lon0)) * w, Y = (lat: number) => ((lat1 - lat) / (lat1 - lat0)) * h;
      x.fillStyle = '#0b1220'; x.fillRect(0, 0, w, h);
      if (img) for (const k of [-360, 0, 360]) { const a = X(-180 + k), bx = X(180 + k); if (bx < 0 || a > w) continue; x.drawImage(img, a, Y(90), bx - a, Y(-90) - Y(90)); }
      x.fillStyle = 'rgba(5,8,16,.32)'; x.fillRect(0, 0, w, h);
      const step = lon1 - lon0 > 200 ? 30 : lon1 - lon0 > 70 ? 10 : 5; x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = 1; x.font = '12px Barlow, sans-serif'; x.fillStyle = 'rgba(243,240,232,.6)'; x.beginPath();
      for (let l = Math.ceil(lon0 / step) * step; l <= lon1; l += step) { x.moveTo(X(l), 0); x.lineTo(X(l), h); } for (let l = Math.ceil(lat0 / step) * step; l <= lat1; l += step) { x.moveTo(0, Y(l)); x.lineTo(w, Y(l)); } x.stroke();
      for (let l = Math.ceil(lat0 / step) * step; l <= lat1; l += step) if (Math.abs(l) < 90) x.fillText(`${Math.abs(l)}°${l > 0 ? 'N' : l < 0 ? 'S' : ''}`, 4, Y(l) - 3);
      const tone = sum?.total ? '255,86,64' : '255,170,60';
      if (path.length) for (const k of [-360, 0, 360]) {
        x.beginPath(); path.forEach((p, i) => { const l = near(p.north[1], L[i]) + k; if (i) x.lineTo(X(l), Y(p.north[0])); else x.moveTo(X(l), Y(p.north[0])); }); for (let i = path.length - 1; i >= 0; i--) x.lineTo(X(near(path[i].south[1], L[i]) + k), Y(path[i].south[0])); x.closePath(); x.fillStyle = `rgba(${tone},.5)`; x.fill(); x.strokeStyle = `rgba(${tone},.95)`; x.lineWidth = 1.2; x.stroke();
        x.beginPath(); L.forEach((l, i) => { if (i) x.lineTo(X(l + k), Y(path[i].lat)); else x.moveTo(X(l + k), Y(path[i].lat)); }); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1; x.setLineDash([5, 4]); x.stroke(); x.setLineDash([]);
        // tacche con l'ora, ogni 20 minuti
        let last = -1e9; path.forEach((p, i) => { const m = Math.round(p.jd * 1440); if (m % 20 || i === 0) return; const a = X(L[i] + k), b = Y(p.lat); if (a < 0 || a > w || Math.abs(a - last) < 46) return; last = a; x.fillStyle = '#fff'; x.beginPath(); x.arc(a, b, 2.5, 0, 7); x.fill(); x.font = '12px Barlow, sans-serif'; x.lineWidth = 3; x.strokeStyle = 'rgba(5,8,16,.8)'; x.strokeText(hour(p.jd), a - 14, b - 8); x.fillText(hour(p.jd), a - 14, b - 8); });
        if (sum) { const i = path.indexOf(sum.best), a = X(L[i] + k), b = Y(sum.best.lat); x.strokeStyle = '#fbdc4c'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 8, 0, 7); x.stroke(); x.font = '600 13px Barlow, sans-serif'; x.lineWidth = 3; x.strokeStyle = 'rgba(5,8,16,.8)'; x.fillStyle = '#fbdc4c'; x.strokeText('durata massima', a + 12, b + 16); x.fillText('durata massima', a + 12, b + 16); }
      }
      for (const k of [-360, 0, 360]) { const a = X(place.lon + k), b = Y(place.lat); if (a < -20 || a > w + 20) continue; x.fillStyle = '#7fd4ff'; x.strokeStyle = '#05080f'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); x.stroke(); x.font = '600 14px Barlow, sans-serif'; x.lineWidth = 3; x.strokeStyle = 'rgba(5,8,16,.85)'; x.strokeText(place.name, a + 9, b + 5); x.fillStyle = '#7fd4ff'; x.fillText(place.name, a + 9, b + 5); }
      (window as unknown as { eclisse?: unknown }).eclisse = { punti: path.length, totale: sum?.total ?? null, secondi: sum?.best.seconds ?? null, larghezza: sum?.best.width ?? null, vista: [lon0, lon1, lat0, lat1], luogo: local ? { tipo: local.kind, coperto: local.covered, visibile: local.seen } : null, mappa: !!img };
    };
    const ro = new ResizeObserver(paint); ro.observe(c.parentElement!); paint(); return () => { ro.disconnect(); delete (window as unknown as { eclisse?: unknown }).eclisse; };
  }, [path, sum, local, place, world, img]);

  const central = e.kind === 'annular' ? 'fase anulare' : 'totalità';
  return (
    <div className="full tool" role="dialog" aria-label="Percorso delle eclissi di Sole">
      <div className="fullbar"><h2>Eclisse {KIND[e.kind]} di Sole, {day(e.jd)}</h2><button className="btn" onClick={onClose}>Chiudi</button></div>
      <div className="skygrid">
        <div className="stagebox"><canvas ref={canvas} aria-label="Carta della Terra con la fascia dell'eclisse" /></div>
        <aside className="panel skyside">
          <div className="placebar"><select aria-label="Quale eclisse" value={pick} onChange={(ev) => setPick(+ev.target.value)}>{list.map((q, i) => <option key={q.jd} value={i}>{day(q.jd)}, {KIND[q.kind]}</option>)}</select></div>
          <dl>
            <div><dt>Massimo</dt><dd>alle {hour(e.jd)}</dd></div>
            {sum ? <>
              <div><dt>Dove dura di più</dt><dd>{where(sum.best.lat, sum.best.lon)}</dd></div>
              <div><dt>Durata massima della {central}</dt><dd>{span(sum.best.seconds)}</dd></div>
              <div><dt>Larghezza della fascia lì</dt><dd>{num(Math.round(sum.best.width))} km</dd></div>
              <div><dt>La fascia tocca la Terra</dt><dd>dalle {hour(path[0].jd)} alle {hour(path[path.length - 1].jd)}</dd></div>
            </> : <div><dt>Fascia centrale</dt><dd>nessuna: l'ombra piena manca la Terra</dd></div>}
          </dl>
          <h3>Da {place.name}</h3>
          <div className="placebar"><select aria-label="Luogo" value={known ? place.name : ''} onChange={(ev) => { const p = PLACES.find((q) => q.name === ev.target.value); if (p) onPlace(p); }}>{!known && <option value="">{place.name}</option>}{PLACES.map((p) => <option key={p.name}>{p.name}</option>)}</select><button className="btn" onClick={locate}>Dove sono</button></div>
          {msg && <p className="small">{msg}</p>}
          {local?.seen ? <>
            <p className="small"><b>{local.kind === 'partial' ? `Parziale: Sole coperto al ${num(local.covered * 100)}%` : `${local.kind === 'total' ? 'Totale' : 'Anulare'}: sei dentro la fascia`}</b></p>
            <table className="steps"><tbody>{local.steps.map((s) => <tr key={s.name}><td>{s.name}</td><td>{hour(s.jd)}</td><td>{s.alt > 0 ? `Sole a ${num(s.alt)}°` : 'Sole sotto l\'orizzonte'}</td></tr>)}</tbody></table>
          </> : <p className="small">Da qui questa eclisse non si vede{local ? ': avviene con il Sole sotto l\'orizzonte' : ''}.</p>}
          <div className="group"><button className="btn" onClick={() => onSee(e.jd)}>Guarda dallo spazio</button><button className="btn" aria-pressed={world} onClick={() => setWorld(!world)}>Mondo intero</button></div>
          <p className="small">{sum ? `Dentro la fascia ${sum.total ? 'rossa il Sole è coperto del tutto' : 'arancione la Luna, più piccola del Sole, ne lascia un anello'}; la linea tratteggiata è il centro, con le ore di passaggio. ` : ''}Fuori dalla fascia, in una regione molto più ampia non disegnata, l'eclisse è parziale. Orari nel fuso di questo dispositivo.</p>
          <p className="small">La fascia è calcolata dalla geometria dell'ombra della Luna su una Terra senza rilievi: i bordi possono scostarsi di qualche chilometro da quelli ufficiali. Non guardare mai il Sole senza filtri certificati.</p>
        </aside>
      </div>
    </div>
  );
}
