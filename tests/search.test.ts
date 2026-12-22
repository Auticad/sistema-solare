import { expect, it } from 'vitest';
import { matches, plain } from '../src/ui/Menu';
it('ricerca: parole in qualsiasi ordine, senza accenti, solo a inizio parola', () => {
  const m = (q: string, t: string) => matches(plain(q).split(/\s+/).filter(Boolean), t);
  expect(m('nettuno voyager', 'Voyager 2 e Nettuno, 25 agosto 1989')).toBe(true); expect(m('voy 1989', 'Voyager 2 e Nettuno, 25 agosto 1989')).toBe(true);
  expect(m('iss', 'Eclissi di Sole Totale, 2 agosto 2027')).toBe(false); expect(m('eclissi 2027', 'Eclissi di Sole Totale, 2 agosto 2027')).toBe(true); expect(m('67p churyumov', '67P/Churyumov-Gerasimenko cometa')).toBe(true); expect(m('eclissi 2050', 'Eclissi di Sole Totale, 2 agosto 2027')).toBe(false);
});
