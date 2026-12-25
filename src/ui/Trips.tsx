import { useEffect, useMemo, useRef, useState } from 'react';
import { AU } from '../engine/math';
import { planet, planetPosition, type PlanetId } from '../engine/planets';
import { TRAVEL, chart, conic, cost, hohmann, trip, windows, type Trip } from '../engine/transfer';
import type { Space } from '../render/space';
import { day, num } from './dates';

const heat = (k: number) => { const t = Math.max(0, Math.min(1, k)), c = [[255, 236, 150], [250, 150, 60], [170, 50, 70], [50, 30, 80], [14, 16, 30]], i = Math.min(3, Math.floor(t * 4)), f = t * 4 - i; return c[i].map((v, j) => Math.round(v + (c[i + 1][j] - v) * f)); };
const months = (d: number) => (d > 800 ? `${num(d / 365.25, 1)} anni` : `${num(d)} giorni`);

/** Quando partire da un pianeta per raggiungerne un altro: finestre di lancio, rotta e diagramma dei costi. */
export function Trips({ space, onClose }: { space: Space; onClose: () => void }) {
  const [from, setFrom] = useState<PlanetId>('earth'), [to, setTo] = useState<PlanetId>('mars'), base = useMemo(() => space.jd - 120, [space]), now = useMemo(() => space.jd, [space]), a = planet(from), b = planet(to);
  const grid = useMemo(() => chart(a, b, base), [a, b, base]), wins = useMemo(() => windows(a, b, grid, 4), [a, b, grid]), ref = useMemo(() => hohmann(a, b), [a, b]);
  const [sel, setSel] = useState<Trip | null>(null), [f, setF] = useState(0), [play, setPlay] = useState(false), canvas = useRef<HTMLCanvasElement>(null), zone = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => { setSel(wins.find((w) => w.dep >= now) ?? wins[0] ?? null); setF(0); setPlay(false); }, [wins, now]);
  useEffect(() => { const k = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  useEffect(() => { if (!play) return; let raf = 0, last = performance.now(); const tick = (t: number) => { raf = requestAnimationFrame(tick); const d = (t - last) / 1000; last = t; setF((v) => { const n = v + d / 9; if (n >= 1) { setPlay(false); return 1; } return n; }); }; raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf); }, [play]);

  useEffect(() => {
    const c = canvas.current!, x = c.getContext('2d')!;
    const paint = () => {
      const bb = c.parentElement!.getBoundingClientRect(), r = Math.min(2, devicePixelRatio || 1), w = bb.width, h = bb.height; if (w < 10 || h < 10) return; c.width = w * r; c.height = h * r; x.setTransform(r, 0, 0, r, 0, 0); x.fillStyle = '#05060a'; x.fillRect(0, 0, w, h);
      const side = w > h * 1.25, D = side ? { x: 0, y: 0, w: Math.min(h, w * 0.5), h } : { x: 0, y: 0, w, h: h * 0.56 }, C = side ? { x: D.w + 52, y: 34, w: w - D.w - 64, h: h - 84 } : { x: 52, y: D.h + 30, w: w - 64, h: h - D.h - 76 };
      // schema delle orbite visto dall'alto
      const big = Math.max(a.el[0], b.el[0]) * AU * 1.12, S = Math.min(D.w, D.h) / 2 / big, ox = D.x + D.w / 2, oy = D.y + D.h / 2, P = (v: number[]): [number, number] => [ox + v[0] * S, oy - v[1] * S];
      const ring = (p: typeof a, col: string) => { x.strokeStyle = col; x.lineWidth = 1; x.beginPath(); for (let i = 0; i <= 120; i++) { const q = P(planetPosition(p, (sel?.dep ?? now) + (p.year * i) / 120)); if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); } x.stroke(); };
      ring(a, 'rgba(160,180,230,.5)'); ring(b, 'rgba(160,180,230,.5)'); x.fillStyle = '#fbdc4c'; x.beginPath(); x.arc(ox, oy, 6, 0, 7); x.fill();
      const dot = (v: number[], col: string, name: string, hollow = false) => { const q = P(v); x.beginPath(); x.arc(q[0], q[1], 5, 0, 7); if (hollow) { x.strokeStyle = col; x.lineWidth = 1.5; x.stroke(); } else { x.fillStyle = col; x.fill(); } if (name) { x.font = '13px Barlow, sans-serif'; x.fillStyle = col; x.fillText(name, q[0] + 8, q[1] - 7); } };
      if (sel) {
        const k = conic(sel), pts = k.path(140), t = sel.dep + f * sel.days; x.strokeStyle = '#ff9a5a'; x.lineWidth = 2; x.beginPath(); pts.forEach((v, i) => { const q = P(v); if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }); x.stroke();
        dot(sel.r1, a.color, `${a.name} alla partenza`, true); dot(sel.r2, b.color, `${b.name} all'arrivo`, true); dot(planetPosition(a, t), a.color, f > 0.02 && f < 0.98 ? a.name : ''); dot(planetPosition(b, t), b.color, f > 0.02 && f < 0.98 ? b.name : '');
        const s = P(k.at(t)); x.fillStyle = '#fff'; x.beginPath(); x.arc(s[0], s[1], 4, 0, 7); x.fill(); x.strokeStyle = '#ff9a5a'; x.lineWidth = 1.5; x.stroke();
      }
      // diagramma dei costi: data di partenza in orizzontale, durata in verticale
      zone.current = C; const cw = C.w / grid.nDep, ch = C.h / grid.nTof, top = grid.min * 3;
      for (let j = 0; j < grid.nTof; j++) for (let i = 0; i < grid.nDep; i++) { const v = grid.cost[j * grid.nDep + i]; if (!Number.isFinite(v)) continue; const col = heat((v - grid.min) / (top - grid.min)); x.fillStyle = `rgb(${col})`; x.fillRect(C.x + i * cw, C.y + C.h - (j + 1) * ch, cw + 0.6, ch + 0.6); }
      x.strokeStyle = 'rgba(243,240,232,.5)'; x.lineWidth = 1; x.strokeRect(C.x, C.y, C.w, C.h); x.font = '12px Barlow, sans-serif'; x.fillStyle = 'rgba(243,240,232,.8)';
      const X = (jd: number) => C.x + ((jd - grid.dep0) / (grid.depStep * (grid.nDep - 1))) * C.w, Y = (d: number) => C.y + C.h - ((d - grid.tof0) / (grid.tofStep * (grid.nTof - 1))) * C.h, end = grid.dep0 + grid.depStep * (grid.nDep - 1), yr = (jd: number) => new Date((jd - 2440587.5) * 86400000).getUTCFullYear();
      for (let y = yr(grid.dep0) + 1; y <= yr(end); y += Math.max(1, Math.ceil((yr(end) - yr(grid.dep0)) / 7))) { const jd = Date.UTC(y, 0, 1) / 86400000 + 2440587.5, px = X(jd); x.fillText(String(y), px - 13, C.y + C.h + 15); x.beginPath(); x.moveTo(px, C.y + C.h); x.lineTo(px, C.y + C.h + 4); x.stroke(); }
      for (let i = 0; i <= 4; i++) { const d = grid.tof0 + (grid.tofStep * (grid.nTof - 1) * i) / 4; x.fillText(d > 800 ? `${num(d / 365.25, 1)} a` : `${Math.round(d)} g`, C.x - 46, Y(d) + 4); }
      x.fillText('data di partenza', C.x + C.w / 2 - 44, C.y + C.h + 32); x.fillText('durata del viaggio; chiaro = costa meno', C.x, C.y - 9);
      if (now > grid.dep0 && now < end) { x.strokeStyle = 'rgba(127,212,255,.9)'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(X(now), C.y); x.lineTo(X(now), C.y + C.h); x.stroke(); x.setLineDash([]); x.fillStyle = '#7fd4ff'; x.fillText('oggi', X(now) + 4, C.y + 13); }
      for (const t of wins) { x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); x.arc(X(t.dep), Y(t.days), 6, 0, 7); x.stroke(); }
      if (sel) { x.strokeStyle = '#7fd4ff'; x.lineWidth = 2; x.beginPath(); x.moveTo(X(sel.dep) - 10, Y(sel.days)); x.lineTo(X(sel.dep) + 10, Y(sel.days)); x.moveTo(X(sel.dep), Y(sel.days) - 10); x.lineTo(X(sel.dep), Y(sel.days) + 10); x.stroke(); }
      (window as unknown as { viaggi?: unknown }).viaggi = { finestre: wins.map((t) => ({ partenza: t.dep, arrivo: t.arr, giorni: t.days, v: t.vInfDep })), scelta: sel && { partenza: sel.dep, giorni: sel.days, costo: cost(sel) }, zona: C, minimo: grid.min };
    };
    const ro = new ResizeObserver(paint); ro.observe(c.parentElement!); paint(); return () => { ro.disconnect(); delete (window as unknown as { viaggi?: unknown }).viaggi; };
  }, [a, b, grid, wins, sel, f, now]);
  const tap = (ev: React.PointerEvent) => { const z = zone.current, bb = canvas.current!.getBoundingClientRect(), px = ev.clientX - bb.left, py = ev.clientY - bb.top; if (!z || px < z.x || px > z.x + z.w || py < z.y || py > z.y + z.h) return; const t = trip(a, b, grid.dep0 + ((px - z.x) / z.w) * grid.depStep * (grid.nDep - 1), grid.tof0 + ((z.y + z.h - py) / z.h) * grid.tofStep * (grid.nTof - 1)); if (t) { setSel(t); setF(0); setPlay(false); } };
  const choose = (k: 'from' | 'to', v: PlanetId) => { if (k === 'from') { if (v === to) setTo(from); setFrom(v); } else { if (v === from) setFrom(to); setTo(v); } };
  const custom = sel && !wins.includes(sel);
  return (
    <div className="full tool" role="dialog" aria-label="Viaggi fra pianeti">
      <div className="fullbar"><h2>Quando partire: {a.name} → {b.name}</h2><button className="btn" onClick={onClose}>Chiudi</button></div>
      <div className="skygrid">
        <div className="stagebox"><canvas ref={canvas} onPointerDown={tap} aria-label="Schema delle orbite con la rotta, e diagramma dei costi per data di partenza e durata" /></div>
        <aside className="panel skyside">
          <div className="placebar"><label>Da <select aria-label="Pianeta di partenza" value={from} onChange={(e) => choose('from', e.target.value as PlanetId)}>{TRAVEL.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>A <select aria-label="Pianeta di arrivo" value={to} onChange={(e) => choose('to', e.target.value as PlanetId)}>{TRAVEL.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
          <h3>Finestre di lancio</h3>
          {wins.length ? <ul className="evs">{wins.map((t) => <li key={t.dep}><button aria-pressed={sel === t} onClick={() => { setSel(t); setF(0); setPlay(false); }}><b>Partenza {day(t.dep)}{t.dep < now ? ' (già passata)' : ''}</b><small>arrivo {day(t.arr)}, {months(t.days)} di viaggio</small></button></li>)}</ul> : <p className="small">Nessuna finestra trovata nel periodo esaminato.</p>}
          <p className="small">Fra orbite circolari il viaggio ideale dura {months(ref.days)} e l'occasione si ripete ogni {months(ref.synodic)}.</p>
          {sel && <>
            <h3>{custom ? 'Rotta scelta sul diagramma' : 'Rotta di questa finestra'}</h3>
            <dl>
              <div><dt>Partenza</dt><dd>{day(sel.dep)}</dd></div>
              <div><dt>Arrivo</dt><dd>{day(sel.arr)}</dd></div>
              <div><dt>Durata</dt><dd>{months(sel.days)}</dd></div>
              <div><dt>Velocità oltre la fuga, alla partenza</dt><dd>{num(sel.vInfDep, 2)} km/s (C3 {num(sel.c3, 1)})</dd></div>
              {sel.dvDep !== null && <div><dt>Spinta dall'orbita bassa</dt><dd>{num(sel.dvDep, 2)} km/s</dd></div>}
              <div><dt>Velocità di avvicinamento all'arrivo</dt><dd>{num(sel.vInfArr, 2)} km/s</dd></div>
              {sel.dvArr !== null && <div><dt>Frenata per entrare in orbita bassa</dt><dd>{num(sel.dvArr, 2)} km/s</dd></div>}
            </dl>
            <label className="range">Lungo il viaggio: {day(sel.dep + f * sel.days)}<input type="range" min={0} max={1} step={0.002} value={f} aria-label="Posizione lungo il viaggio" onChange={(e) => { setPlay(false); setF(+e.target.value); }} /></label>
            <div className="group"><button className="btn main" onClick={() => { if (f >= 1) setF(0); setPlay(!play); }}>{play ? 'Pausa' : 'Fai partire'}</button></div>
          </>}
          <p className="small">Tocca il diagramma per provare un'altra data o un'altra durata: i cerchi bianchi sono le finestre, la croce la rotta mostrata.</p>
          <p className="small">È il calcolo usato per progettare le missioni (problema di Lambert), in forma semplice: rotta diretta senza fionde gravitazionali né correzioni, meno di un giro attorno al Sole, orbite basse a {num(300)} km. Le missioni reali scelgono compromessi diversi, per esempio una partenza meno costosa a scapito dell'arrivo.</p>
        </aside>
      </div>
    </div>
  );
}
