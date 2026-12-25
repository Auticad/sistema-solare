import { useEffect, useMemo, useRef, useState } from 'react';
import { Body, Illumination } from 'astronomy-engine';
import lines from '../data/costellazioni.json';
import stars from '../data/stelle.json';
import { RAD } from '../engine/math';
import { SHOWERS, zhr } from '../engine/showers';
import { PLACES, SKY_BODIES, altAz, observer, satAltAz, skyRotation, starAltAz, sunMoon, tonight, visiblePasses, type Pass, type Place } from '../engine/sky';
import { tdb, toMs } from '../engine/time';
import type { Space } from '../render/space';
import { Aim, askSensors, type Grant } from './Aim';
import { hour, num, shortDay } from './dates';

/** Colori da astro: piu' caldo o piu' freddo secondo l'indice B-V. */
const tint = (bv: number) => { const k = Math.max(0, Math.min(1, (bv + 0.2) / 1.8)); return `rgb(${Math.round(190 + 65 * Math.min(1, k * 2.2))},${Math.round(212 + 22 * k)},${Math.round(255 - 95 * k)})`; };

export function Sky({ space, place, onPlace, onClose }: { space: Space; place: Place; onPlace: (p: Place) => void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), [msg, setMsg] = useState(''), [aim, setAim] = useState<Grant | null>(null), [names, setNames] = useState(true), where = useRef(place), show = useRef(names); where.current = place; show.current = names;
  const jd = space.jd, night = useMemo(() => tonight(jd, place), [Math.floor(jd * 2), place]); // eslint-disable-line
  const mid = night ? (night.dusk + night.dawn) / 2 : jd, rain = SHOWERS.filter((s) => zhr(s, tdb(mid)) >= 2);
  const iss = space.sats.list.find((s) => s.id === 's:25544'), base = Math.floor(jd * 2) / 2, passes = useMemo<Pass[]>(() => (iss ? visiblePasses(iss, base, 7, place) : []), [iss, base, place]);

  useEffect(() => {
    const c = canvas.current!, x = c.getContext('2d')!; let raf = 0, last = 0, w = 0, h = 0, r = 1;
    const fit = () => { const b = c.parentElement!.getBoundingClientRect(); r = Math.min(2, devicePixelRatio || 1); w = b.width; h = b.height; c.width = w * r; c.height = h * r; last = 0; }; const ro = new ResizeObserver(fit); ro.observe(c.parentElement!); fit();
    const paint = () => {
      const p = where.current, t = space.jd, o = observer(p), rot = skyRotation(t, o), R = Math.min(w, h) / 2 - 24, X = w / 2, Y = h / 2, at = (alt: number, az: number): [number, number] => { const d = ((90 - alt) / 90) * R; return [X - d * Math.sin(az * RAD), Y - d * Math.cos(az * RAD)]; };
      const sun = altAz(Body.Sun, t, o), day = Math.max(0, Math.min(1, (sun.alt + 14) / 18)), full = Math.max(0, Math.min(1, (sun.alt + 3) / 12));
      x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); x.save(); x.beginPath(); x.arc(X, Y, R, 0, 7); x.clip();
      const mix = (a: number[], b: number[], k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k)), top = mix(mix([9, 12, 24], [28, 42, 84], day), [70, 128, 198], full), low = mix(mix([16, 20, 36], [112, 84, 92], day), [150, 190, 226], full), g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, `rgb(${top})`); g.addColorStop(1, `rgb(${low})`); x.fillStyle = g; x.fillRect(0, 0, w, h);
      const dim = 1 - Math.max(0, Math.min(1, (sun.alt + 15) / 12)), taken: [number, number, number][] = [];
      const label = (s: string, a: number, b: number, col: string, bold = false, dx = 9) => { x.font = `${bold ? 600 : 400} ${bold ? 15 : 13}px Barlow, sans-serif`; const n = x.measureText(s).width; let lx = a + dx; if (lx + n > X + Math.sqrt(Math.max(0, R * R - (b - Y) ** 2)) - 3) lx = a - dx - n; const busy = (q: number) => taken.some(([u, v, m]) => q < u + m + 6 && q + n > u - 6 && Math.abs(v - b) < 15); if (busy(lx) && bold && lx > a) lx = a - dx - n; if (busy(lx)) return; taken.push([lx, b, n]); x.lineWidth = 3; x.strokeStyle = `rgba(${full > 0.4 ? '18,34,66' : top},.7)`; x.strokeText(s, lx, b + 4); x.fillStyle = col; x.fillText(s, lx, b + 4); };
      if (dim > 0.02) {
        x.strokeStyle = `rgba(150,170,220,${0.22 * dim})`; x.lineWidth = 1; x.beginPath(); for (const l of lines.linee) { let pen = false; for (const [ra, de] of l) { const q = starAltAz(rot, ra, de); if (q.alt < -8) { pen = false; continue; } const [a, b] = at(q.alt, q.az); if (pen) x.lineTo(a, b); else x.moveTo(a, b); pen = true; } } x.stroke();
        for (let k = 0; k < stars.length; k += 4) { const m = stars[k + 2]; if (m > 2.2 + 3.5 * dim) continue; const q = starAltAz(rot, stars[k], stars[k + 1]); if (q.alt < 0) continue; const [a, b] = at(q.alt, q.az); x.globalAlpha = dim * Math.min(1, 1.15 - m * 0.13); x.fillStyle = tint(stars[k + 3]); x.beginPath(); x.arc(a, b, Math.max(0.6, 2.9 - m * 0.42), 0, 7); x.fill(); } x.globalAlpha = 1;
      }
      const small = R < 230, bodies = SKY_BODIES.map(([b, n, col]) => ({ b, n, col, ...altAz(b, t, o), at: null as [number, number, number] | null })).filter((v) => v.alt > -1).reverse();
      for (const v of bodies) {
        const [a, b] = at(v.alt, v.az), S = v.b === Body.Sun, L = v.b === Body.Moon; if (!S && !L && v.b !== Body.Venus && full > 0.4) continue; if ((v.b === Body.Uranus || v.b === Body.Neptune) && dim < 0.6) continue;
        const size = S ? 11 : L ? 10 : v.b === Body.Venus ? 5.5 : v.b === Body.Jupiter ? 5 : v.b === Body.Uranus || v.b === Body.Neptune ? 2.2 : 4;
        if (S) { const k = x.createRadialGradient(a, b, 4, a, b, 60); k.addColorStop(0, 'rgba(255,240,190,.9)'); k.addColorStop(1, 'rgba(255,230,160,0)'); x.fillStyle = k; x.fillRect(a - 60, b - 60, 120, 120); }
        x.fillStyle = v.col; x.beginPath(); x.arc(a, b, size, 0, 7); x.fill();
        if (L) { const f = Illumination(Body.Moon, new Date(toMs(t))).phase_fraction, s = altAz(Body.Sun, t, o), [u, z] = at(Math.max(-85, s.alt), s.az), dir = Math.atan2(z - b, u - a); x.save(); x.translate(a, b); x.rotate(dir); x.fillStyle = `rgb(${mix(top, [40, 44, 58], 0.5)})`; x.beginPath(); x.arc(0, 0, size, Math.PI / 2, -Math.PI / 2); x.ellipse(0, 0, size * Math.abs(1 - 2 * f), size, 0, -Math.PI / 2, Math.PI / 2, f > 0.5); x.fill(); x.restore(); }
        v.at = [a, b, size];
      }
      for (const v of bodies.reverse()) if (v.at) label(v.n, v.at[0], v.at[1], v.col, true, v.at[2] + 6);
      for (const s of space.sats.list.filter((q) => q.star)) { const v = satAltAz(s, t, p); if (!v || v.alt < 0) continue; const [a, b] = at(v.alt, v.az); x.fillStyle = v.lit ? '#fbdc4c' : '#7d7a6c'; x.beginPath(); x.arc(a, b, 3.5, 0, 7); x.fill(); if (v.lit) { x.strokeStyle = 'rgba(251,220,76,.55)'; x.lineWidth = 1.5; x.beginPath(); let pen = false; for (let k = -12; k <= 12; k++) { const q = satAltAz(s, t + k / 2880, p); if (!q || q.alt < 0) { pen = false; continue; } const [u, z] = at(q.alt, q.az); if (pen) x.lineTo(u, z); else x.moveTo(u, z); pen = true; } x.stroke(); } label(s.name, a, b, v.lit ? '#fbdc4c' : '#a9a591', true); }
      if (dim > 0.3) for (const s of SHOWERS) { const rate = zhr(s, tdb(t)); if (rate < 2) continue; const q = starAltAz(rot, s.ra, s.dec); if (q.alt > 0) { const [a, b] = at(q.alt, q.az); x.strokeStyle = '#ffe08a'; x.lineWidth = 1.5; const n = 12, ph = (performance.now() / 1600) % 1; for (let k = 0; k < n; k++) { const an = (k / n) * 6.283 + 0.3 * (k % 3), d = 26 + ((ph + k * 0.37) % 1) * R * 0.55 * (0.5 + 0.5 * ((k * 7) % 5) / 4), l = 10 + d * 0.16; x.globalAlpha = Math.min(1, 0.25 + rate / 60) * (1 - ((ph + k * 0.37) % 1)) * 0.9; x.beginPath(); x.moveTo(a + Math.cos(an) * d, b + Math.sin(an) * d); x.lineTo(a + Math.cos(an) * (d + l), b + Math.sin(an) * (d + l)); x.stroke(); } x.globalAlpha = 1; x.beginPath(); x.arc(a, b, 7, 0, 7); x.stroke(); label(`Radiante ${s.of}`, a, b, '#ffe08a', true, 13); } }
      if (dim > 0.4 && show.current) for (const [n, ra, de, k] of lines.nomi as [string, number, number, number][]) { if (small ? k > 1 : k > 2) continue; const q = starAltAz(rot, ra, de); if (q.alt < 8) continue; const [a, b] = at(q.alt, q.az); label(n.replace(/\u2005/g, ' '), a - x.measureText(n).width / 2, b, `rgba(160,176,220,${0.75 * dim})`, false, 0); }
      x.restore(); x.strokeStyle = '#3a3f4e'; x.lineWidth = 1.5; x.beginPath(); x.arc(X, Y, R, 0, 7); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 1; for (const a of [30, 60]) { x.beginPath(); x.arc(X, Y, ((90 - a) / 90) * R, 0, 7); x.stroke(); }
      x.font = '600 15px Barlow, sans-serif'; x.fillStyle = '#f3f0e8'; x.textAlign = 'center'; for (const [n, az] of [['N', 0], ['E', 90], ['S', 180], ['O', 270]] as const) { x.fillText(n, X - (R + 13) * Math.sin(az * RAD), Y - (R + 13) * Math.cos(az * RAD) + 5); } x.textAlign = 'left';
      // Sole e Luna ingranditi quando i dischi si toccano
      const e = sunMoon(t, p); if (e.alt > -1 && e.covered > 0) { const Q = small ? 38 : 56, k = Q / e.rs / 1.5, a = w - Q * 1.5 - 14, b = Q * 1.5 + 10; x.save(); x.beginPath(); x.arc(a, b, Q * 1.35, 0, 7); x.clip(); x.fillStyle = `rgb(${mix(top, [8, 10, 20], e.covered)})`; x.fillRect(a - 90, b - 90, 180, 180); if (e.covered >= 0.999) { const m = x.createRadialGradient(a, b, e.rs * k * 0.9, a, b, e.rs * k * 2.1); m.addColorStop(0, 'rgba(255,255,245,.95)'); m.addColorStop(1, 'rgba(255,255,245,0)'); x.fillStyle = m; x.fillRect(a - 90, b - 90, 180, 180); } x.fillStyle = '#ffe08a'; x.beginPath(); x.arc(a, b, e.rs * k, 0, 7); x.fill(); x.fillStyle = `rgb(${mix(top, [8, 10, 20], e.covered)})`; x.beginPath(); x.arc(a + e.dx * k, b - e.dy * k, e.rm * k, 0, 7); x.fill(); x.restore(); x.strokeStyle = '#fbdc4c'; x.lineWidth = 1.5; x.beginPath(); x.arc(a, b, Q * 1.35, 0, 7); x.stroke(); x.font = '600 14px Barlow, sans-serif'; x.fillStyle = '#fbdc4c'; x.textAlign = 'center'; x.fillText(`Sole coperto: ${num(e.covered * 100)}%`, a - 8, b + Q * 1.35 + 18); x.textAlign = 'left'; }
    };
    const loop = (now: number) => { raf = requestAnimationFrame(loop); if (now - last < 45 || c.hidden) return; last = now; paint(); }; raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [space]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const known = PLACES.some((p) => p.name === place.name), jump = (t: number) => { space.setJd(t); if (space.speed > 1) space.setSpeed(1); };
  const locate = () => { if (!navigator.geolocation) { setMsg('Questo browser non fornisce la posizione.'); return; } setMsg('Attendo la posizione...'); navigator.geolocation.getCurrentPosition((g) => { setMsg(''); onPlace({ name: 'La mia posizione', lat: +g.coords.latitude.toFixed(3), lon: +g.coords.longitude.toFixed(3) }); }, () => setMsg('Posizione non disponibile: scegli una città o scrivi le coordinate.'), { timeout: 10000 }); };
  const coord = (k: 'lat' | 'lon', v: string) => { const n = parseFloat(v.replace(',', '.')); if (Number.isFinite(n) && Math.abs(n) <= (k === 'lat' ? 90 : 180)) onPlace({ ...place, name: 'Luogo scelto', [k]: n }); };
  return (
    <div className={`full sky2${aim ? ' aiming' : ''}`} role="dialog" aria-label="Il cielo da casa">
      <div className="fullbar"><h2>Il cielo da {place.name}</h2><div className="group"><button className="btn" aria-pressed={aim !== null} onClick={async () => { if (aim) setAim(null); else setAim(await askSensors()); }}>Punta il cielo</button><button className="btn" onClick={onClose}>Chiudi</button></div></div>
      <div className="skygrid">
        <div className="stagebox"><canvas ref={canvas} hidden={aim !== null} aria-label="Mappa del cielo visibile: il centro è lo zenit, il bordo l'orizzonte" />{aim && <Aim space={space} place={place} grant={aim} msg={msg} onLocate={locate} />}</div>
        <aside className="panel skyside">
          <div className="placebar"><select aria-label="Luogo" value={known ? place.name : ''} onChange={(e) => { const p = PLACES.find((q) => q.name === e.target.value); if (p) onPlace(p); }}>{!known && <option value="">{place.name}</option>}{PLACES.map((p) => <option key={p.name}>{p.name}</option>)}</select><button className="btn" onClick={locate}>Dove sono</button></div>
          <details className="flat"><summary>Coordinate: {num(place.lat, 2)}, {num(place.lon, 2)}</summary><div className="placebar"><label>Latitudine <input key={`a${place.lat}`} defaultValue={place.lat} inputMode="decimal" onBlur={(e) => coord('lat', e.target.value)} /></label><label>Longitudine <input key={`o${place.lon}`} defaultValue={place.lon} inputMode="decimal" onBlur={(e) => coord('lon', e.target.value)} /></label></div></details>
          {msg && <p className="small">{msg}</p>}
          {night ? <><h3>Notte del {shortDay(night.dusk)}: buio dalle {hour(night.dusk)} alle {hour(night.dawn)}</h3>
            <ul className="evs">{night.list.map((v) => <li key={v.name}><button onClick={() => jump(v.best)}><b><i style={{ background: v.color }} />{v.name}</b><small>dalle {hour(v.start)} alle {hour(v.end)}; al punto più alto alle {hour(v.best)}, {num(v.alt)}° verso {v.dir}, magnitudine {num(v.mag, 1)}</small></button></li>)}</ul>
            {night.missing.length > 0 && <p className="small">Non visibili stanotte: {night.missing.join(', ')}.</p>}</> : <p className="small">In questa data il cielo non diventa buio.</p>}
          {rain.length > 0 && <p className="small">{rain.length > 1 ? 'Sciami attivi' : 'Sciame attivo'}: {rain.map((s) => `${s.name}, circa ${num(zhr(s, tdb(mid)))} l'ora in condizioni ideali`).join('; ')}.</p>}
          <h3>Passaggi visibili della ISS</h3>
          {passes.length ? <ul className="evs">{passes.slice(0, 8).map((p) => <li key={p.start}><button onClick={() => jump(p.start - 0.0003)}><b>{shortDay(p.start)}, {hour(p.start)}</b><small>da {p.from} a {p.to}, altezza massima {num(p.max)}°, dura {num(Math.max(1, (p.end - p.start) * 1440))} min</small></button></li>)}</ul>
            : <p className="small">{iss && Math.abs(jd - iss.epoch) > 28 ? 'I dati della ISS valgono solo entro 30 giorni: torna ad «Adesso».' : 'Nessun passaggio visibile nei prossimi 7 giorni.'}</p>}
          <div className="group"><button className="btn" onClick={() => night && jump(night.dusk + 0.04)}>Stasera</button><button className="btn" onClick={() => { space.now(); space.setSpeed(0); }}>Adesso, dal vivo</button><button className="btn" aria-pressed={names} onClick={() => setNames(!names)}>Costellazioni</button></div>
          <p className="small">Il centro è lo zenit, il bordo l'orizzonte. L'est è a sinistra, come quando guardi in alto con il nord davanti a te. La posizione resta sul dispositivo.</p>
        </aside>
      </div>
    </div>
  );
}
