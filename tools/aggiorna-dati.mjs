// Riscarica comete e passaggi di asteroidi (NASA/JPL) e satelliti artificiali (CelesTrak): npm run dati
// CelesTrak chiede di non riscaricare lo stesso gruppo più di una volta ogni due ore.
// Con --da <cartella> legge le risposte già salvate invece della rete (comete.json, stations.tle, ...).
import fs from 'node:fs';
import path from 'node:path';

const GROUPS = ['stations', 'visual', 'weather', 'gps-ops', 'galileo'];
const TLE = (g) => `https://celestrak.org/NORAD/elements/gp.php?GROUP=${g}&FORMAT=tle`;
const jd = Date.now() / 86400000 + 2440587.5;
// comete con perielio in una finestra di circa 16 anni attorno a oggi
const window_ = JSON.stringify({ AND: [`tp|RG|${Math.round(jd - 2900)}|${Math.round(jd + 3100)}`] });
const COMETS = `https://ssd-api.jpl.nasa.gov/sbdb_query.api?fields=full_name,e,q,i,om,w,tp,per,M1,K1&sb-kind=c&full-prec=true&sb-cdata=${encodeURIComponent(window_)}`;
// asteroidi oltre circa 100 metri che passano entro 0,05 au nei prossimi tre anni
const PASSES = 'https://ssd-api.jpl.nasa.gov/cad.api?date-min=now&date-max=%2B1100&dist-max=0.05&h-max=22&diameter=true&fullname=true';
const OUT = path.resolve(import.meta.dirname, '../src/data');
const at = process.argv.indexOf('--da'), local = at > 0 ? process.argv[at + 1] : null;

async function get(url, file) {
  if (local) return fs.readFileSync(path.join(local, file), 'utf8');
  const r = await fetch(url, { headers: { 'User-Agent': 'sistema-solare (progetto didattico)' } });
  if (!r.ok) throw new Error(`${url}: risposta ${r.status}`);
  return r.text();
}

/** Distanza dal Sole (au) dopo dt giorni dal perielio, valida per ogni eccentricità. */
export function distanceAt(e, q, dt) {
  const al = (1 - e) / q, tau = 0.01720209895 * Math.abs(dt);
  const f = (s) => {
    const z = al * s * s; let c2, c3;
    if (Math.abs(z) < 1e-6) { c2 = 0.5 - z / 24; c3 = 1 / 6 - z / 120; }
    else if (z > 0) { const r = Math.sqrt(z); c2 = (1 - Math.cos(r)) / z; c3 = (r - Math.sin(r)) / r ** 3; }
    else { const r = Math.sqrt(-z); c2 = (Math.cosh(r) - 1) / -z; c3 = (Math.sinh(r) - r) / r ** 3; }
    return [q * s + e * s ** 3 * c3, q + e * s * s * c2];
  };
  let lo = 0, hi = 1; while (f(hi)[0] < tau) hi *= 2;
  for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (f(m)[0] < tau) lo = m; else hi = m; }
  return f(lo)[1];
}

const raw = JSON.parse(await get(COMETS, 'comets.json'));
if (!Array.isArray(raw.data) || raw.data.length < 100) throw new Error('Elenco comete inatteso: lascio i dati attuali.');
const comets = [];
for (const row of raw.data) {
  const [name, e, q, i, om, w, tp, per, M1, K1] = row.map((v, k) => (k ? (v === null ? null : Number(v)) : v.trim()));
  if (/-[A-Z]{1,2}\b/.test(name.replace(/\(.*\)/, '').replace(/^([PCDXAI])\//, '')) || /-I$/.test(name)) continue; // frammenti
  let dt = jd - tp; if (e < 1 && per) dt = ((dt + per / 2) % per + per) % per - per / 2;
  if (distanceAt(e, q, dt) > 30.1) continue; // oltre l'orbita di Nettuno
  comets.push([name, +e.toFixed(8), +q.toFixed(8), +i.toFixed(5), +om.toFixed(5), +w.toFixed(5), +tp.toFixed(4), e < 1 && per ? +per.toFixed(3) : null, M1, K1]);
}

const cad = JSON.parse(await get(PASSES, 'cad.raw')), col = (r, n) => r[cad.fields.indexOf(n)];
if (!Array.isArray(cad.data) || cad.data.length < 10) throw new Error('Elenco passaggi inatteso: lascio i dati attuali.');
const passes = cad.data.map((r) => [col(r, 'des'), col(r, 'fullname').trim().replace(/\s+/g, ' '), +(+col(r, 'jd')).toFixed(5), Math.round(col(r, 'dist') * 149597870.7), +(+col(r, 'v_rel')).toFixed(2), +col(r, 'h'), col(r, 'diameter') ? +col(r, 'diameter') : null]);

const sats = new Map();
for (const g of GROUPS) {
  const lines = (await get(TLE(g), `${g.replace('-ops', '')}.tle`)).split(/\r?\n/);
  for (let k = 0; k + 2 < lines.length; k += 3) {
    const name = lines[k].trim(), a = lines[k + 1].trimEnd(), b = lines[k + 2].trimEnd();
    if (!a.startsWith('1 ') || !b.startsWith('2 ')) throw new Error(`Riga inattesa nel gruppo ${g}: ${name}`);
    const id = a.slice(2, 7).trim();
    if (sats.has(id) || /R\/B| DEB\b|OBJECT|POISK|NAUKA|WENTIAN|MENGTIAN|MODULE/.test(name)) continue;
    sats.set(id, [g.replace('-ops', ''), name, a, b]);
  }
}
if (!sats.has('25544')) throw new Error('Manca la ISS: lascio i dati attuali.');

fs.writeFileSync(path.join(OUT, 'comete.json'), JSON.stringify({ aggiornate: new Date().toISOString().slice(0, 10), dati: comets }));
fs.writeFileSync(path.join(OUT, 'satelliti.json'), JSON.stringify({ aggiornati: new Date().toISOString().slice(0, 10), dati: [...sats.values()] }));
const rocks = JSON.parse(fs.readFileSync(path.join(OUT, 'asteroidi.json'), 'utf8'));
fs.writeFileSync(path.join(OUT, 'asteroidi.json'), JSON.stringify({ ...rocks, aggiornati: new Date().toISOString().slice(0, 10), passaggi: passes }));
console.log(`Comete: ${comets.length}. Passaggi di asteroidi: ${passes.length}. Satelliti artificiali: ${sats.size}. Ora esegui npm run build.`);
