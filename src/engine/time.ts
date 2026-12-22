/** Il tempo dell'app e' un giorno giuliano UTC; i calcoli orbitali usano il tempo dinamico (69,2 s avanti). */
export const DELTA_T = 69.2 / 86400;
export const toJd = (ms: number): number => ms / 86400000 + 2440587.5;
export const toMs = (jd: number): number => (jd - 2440587.5) * 86400000;
export const tdb = (jd: number): number => jd + DELTA_T;
/** Intervallo di validita' degli elementi JPL dei pianeti: 1800-2050. */
export const JD_MIN = toJd(Date.UTC(1800, 0, 1)), JD_MAX = toJd(Date.UTC(2050, 0, 1));
export const clampJd = (jd: number): number => Math.min(JD_MAX, Math.max(JD_MIN, jd));
