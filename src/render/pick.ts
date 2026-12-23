/** Vista usata per portare un punto (coordinate three, relative alla camera) sullo schermo. */
export interface View { f: number[]; r: number[]; u: number[]; k: number; cx: number; cy: number }
export interface LineHit { /** distanza in pixel */ d: number; /** posizione lungo la linea: numero del segmento piu' frazione */ s: number; /** opacita' della linea in quel punto */ a: number; /** punto relativo alla camera */ at: [number, number, number] }

/** Punto piu' vicino al puntatore su una fila di segmenti (due vertici ciascuno, da from a to).
 *  Lavora sugli stessi vertici che la scheda grafica disegna: si seleziona proprio cio' che si vede. */
export function nearestOnLine(p: ArrayLike<number>, c: ArrayLike<number>, from: number, to: number, off: [number, number, number], scale: number, v: View, x: number, y: number, tol: number, minAlpha = 0.04): LineHit | null {
  const { f, r, u, k, cx, cy } = v; let best: LineHit | null = null, limit = tol;
  for (let i = from; i + 1 < to; i += 2) {
    let ax = p[i * 3] * scale + off[0], ay = p[i * 3 + 1] * scale + off[1], az = p[i * 3 + 2] * scale + off[2], bx = p[i * 3 + 3] * scale + off[0], by = p[i * 3 + 4] * scale + off[1], bz = p[i * 3 + 5] * scale + off[2];
    let za = ax * f[0] + ay * f[1] + az * f[2], zb = bx * f[0] + by * f[1] + bz * f[2], s0 = 0, s1 = 1; if (za <= 0 && zb <= 0) continue;
    // un estremo dietro la camera: si taglia il segmento poco davanti a lei
    const cut = 1e-4 * Math.max(za, zb); if (za < cut) { s0 = (cut - za) / (zb - za); ax += (bx - ax) * s0; ay += (by - ay) * s0; az += (bz - az) * s0; za = cut; } else if (zb < cut) { s1 = (cut - za) / (zb - za); bx = ax + (bx - ax) * s1; by = ay + (by - ay) * s1; bz = az + (bz - az) * s1; zb = cut; }
    const xa = cx + (ax * r[0] + ay * r[1] + az * r[2]) * k / za, ya = cy - (ax * u[0] + ay * u[1] + az * u[2]) * k / za, xb = cx + (bx * r[0] + by * r[1] + bz * r[2]) * k / zb, yb = cy - (bx * u[0] + by * u[1] + bz * u[2]) * k / zb;
    if ((xa < x - limit && xb < x - limit) || (xa > x + limit && xb > x + limit) || (ya < y - limit && yb < y - limit) || (ya > y + limit && yb > y + limit)) continue;
    const dx = xb - xa, dy = yb - ya, q = dx * dx + dy * dy, w = q > 0 ? Math.max(0, Math.min(1, ((x - xa) * dx + (y - ya) * dy) / q)) : 0, d = Math.hypot(xa + dx * w - x, ya + dy * w - y); if (d >= limit) continue;
    // dalla frazione sullo schermo a quella nello spazio: la prospettiva accorcia la parte lontana
    const g = (w * za) / (zb + w * (za - zb)), s = s0 + (s1 - s0) * g, a = c[i * 4 + 3] + (c[i * 4 + 7] - c[i * 4 + 3]) * s; if (a < minAlpha) continue;
    limit = d; best = { d, s: (i - from) / 2 + s, a, at: [ax + (bx - ax) * g, ay + (by - ay) * g, az + (bz - az) * g] };
  }
  return best;
}
