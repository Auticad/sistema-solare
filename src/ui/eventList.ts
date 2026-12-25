import { APPROACHES, ASTEROIDS_DATE, guessDiameter } from '../engine/asteroids';
import { KIND, eclipses, localEclipse, shadowTransits, type Eclipse } from '../engine/events';
import { PROBES } from '../engine/probes';
import { SHOWERS, moonLight, nextPeak, type Shower } from '../engine/showers';
import type { Place } from '../engine/sky';
import { toMs } from '../engine/time';
import type { Space } from '../render/space';
import type { Section } from './Menu';
import { day, hour, num } from './dates';

const AU = 149597870.7, up = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
const brief = (jd: number) => new Date(toMs(jd)).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: '2-digit' });
/** Tutti gli eventi a partire da una data, divisi per tipo: li usano sia il menu sia la ricerca. */
export function eventSections(space: Space, place: Place, base: number, onSky: (jd: number) => void, onShower: (s: Shower, jd: number) => void, onPath: (jd: number) => void, onTrips: () => void): Section[] {
  const e = eclipses(base, 5, 7), t = shadowTransits(base), near = localEclipse(base, place.lat, place.lon), rain = SHOWERS.map((s) => ({ s, jd: nextPeak(s, base) })).sort((a, b) => a.jd - b.jd), host = (id: string) => space.bodies.get(id)!.name;
  const meets = PROBES.flatMap((p) => p.encounters.map((x, k) => ({ p, x, k }))).sort((a, b) => a.x.jd - b.x.jd), fly = APPROACHES.filter((x) => x.jd > base - 1).slice().sort((a, b) => a.jd - b.jd), exact = fly.filter((x) => x.exact), rest = fly.filter((x) => !x.exact);
  const solar = (x: Eclipse) => { const m = space.direction('earth', 'm:301', x.jd); space.show(x.jd - 0.045, 'earth', 26000, [m[0], m[1], m[2] + 0.12], 2); };
  const lunar = (x: Eclipse) => space.show(x.jd - 0.09, 'm:301', 8200, space.direction('m:301', 'earth', x.jd), 2);
  const shadow = (start: number) => { const s = space.direction('jupiter', 'sun', start); space.show(start - 0.004, 'jupiter', 330000, [s[0] - s[1] * 0.25, s[1] + s[0] * 0.25, s[2] + 0.12], 2); };
  const pass = (jd: number, id: string, km: number) => space.show(jd - 0.35, km < 6e5 ? id : 'earth', km < 6e5 ? 9e4 : km * 2.6, null, 3);
  const size = (d: number | null, H: number) => { const m = d ? d * 1000 : (guessDiameter(H)[0] + guessDiameter(H)[1]) * 500; return `${d ? '' : 'stimato '}${m >= 1000 ? `${num(m / 1000, 1)} km` : `${num(Math.round(m / 10) * 10)} m`}`; };
  const rock = (x: (typeof fly)[number]) => ({ key: x.des + x.jd, title: `${x.name}, ${day(x.jd)}`, detail: `a ${num(x.km / 384400, 1)} volte la distanza della Luna; diametro ${size(x.diameter, x.H)}` });
  return [
    { id: 'sciami', title: 'Sciami di meteore', hint: brief(rain[0].jd), rows: rain.map(({ s, jd }) => ({ key: s.id, title: `${s.name}, ${day(jd)}`, detail: `massimo alle ${hour(jd)}, fino a ${num(s.core + s.wide)} l'ora. Luna illuminata: ${num(moonLight(jd) * 100)}%`, go: () => onShower(s, jd) })) },
    { id: 'sole', title: 'Eclissi di Sole', hint: brief(e.sun[0].jd), rows: [{ key: 'percorso', title: 'Percorso sulla Terra', detail: `la fascia dove è totale sulla carta, e gli orari da ${place.name}`, go: () => onPath(e.sun[0].jd) }, ...e.sun.map((x) => ({ key: `s${x.jd}`, title: `${up(KIND[x.kind])}, ${day(x.jd)}`, detail: `massimo alle ${hour(x.jd)}`, go: () => solar(x) })), { key: 'qui', title: `La prossima da ${place.name}: ${day(near.jd)}`, detail: `alle ${hour(near.jd)}, Sole coperto: ${num(near.covered * 100)}%, a ${num(near.altitude)}° di altezza`, go: () => onSky(near.jd - 0.02) }] },
    { id: 'luna', title: 'Eclissi di Luna', hint: brief(e.moon[0].jd), rows: e.moon.map((x) => ({ key: `l${x.jd}`, title: `${up(KIND[x.kind])}, ${day(x.jd)}`, detail: `massimo alle ${hour(x.jd)}${x.kind === 'penumbral' ? ', appena percettibile' : `, ${KIND[x.kind]} per ${num(x.minutes ?? 0)} minuti`}`, go: () => lunar(x) })) },
    { id: 'viaggi', title: 'Viaggi fra pianeti', hint: 'Marte', rows: [{ key: 'marte', title: 'Quando partire per Marte', detail: 'finestre di lancio, rotta e costi; anche fra altri pianeti', go: onTrips }] },
    { id: 'giove', title: 'Ombre delle lune su Giove', hint: brief(t[0].start), rows: t.map((x) => ({ key: `${x.id}${x.start}`, title: `${x.moon}, ${day(x.start)}`, detail: `dalle ${hour(x.start)} alle ${hour(x.end)}`, go: () => shadow(x.start) })) },
    { id: 'incontri', title: 'Incontri storici delle sonde', hint: String(meets.length), rows: meets.map(({ p, x, k }) => ({ key: p.id + x.jd, title: `${p.name} e ${host(x.host)}, ${day(x.jd)}`, detail: `a ${num(Math.round(x.km / 100) * 100)} km dal centro ${x.host === 'earth' ? 'della Terra' : 'del pianeta'}`, go: () => space.meet(p.id, k) })) },
    { id: 'passaggi', title: 'Asteroidi in avvicinamento', hint: exact.length ? brief(exact[0].jd) : '', rows: exact.map((x) => ({ ...rock(x), go: () => pass(x.jd, `a:${x.des}`, x.km) })), more: rest.length ? { title: `Altri ${rest.length}, solo in elenco`, rows: rest.map(rock) } : undefined, note: `Passaggi entro ${num((0.05 * AU) / 384400, 0)} distanze lunari fino al 2029, oggetti oltre circa 100 metri. Dati JPL del ${new Date(ASTEROIDS_DATE).toLocaleDateString('it-IT')}.` }
  ];
}
