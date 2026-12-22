import { toMs } from '../engine/time';
const d = (jd: number) => new Date(toMs(jd));
export const day = (jd: number): string => d(jd).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
export const shortDay = (jd: number): string => d(jd).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
export const hour = (jd: number): string => d(jd).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
export const num = (v: number, k = 0): string => v.toLocaleString('it-IT', { maximumFractionDigits: k, minimumFractionDigits: k });
