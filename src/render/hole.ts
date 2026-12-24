/** Buco nero non rotante con disco sottile di gas: per ogni punto dello schermo si segue a ritroso il raggio di luce.
 *  Lunghezze in raggi dell'orizzonte. Passo e accelerazione sono gli stessi di engine/blackhole.ts, dove sono verificati. */
export const HOLE_FRAGMENT = /* glsl */`
precision highp float;
uniform vec3 uCam, uRight, uUp, uFwd; uniform vec2 uRes, uOff; uniform float uTan, uTime, uDisk; uniform int uSteps;
const float RIN = 3., ROUT = 13.;
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
// cielo inventato: stelle e una fascia chiara, per vedere come la gravita' piega lo sfondo
vec3 sky(vec3 d) {
  vec3 c = vec3(0.);
  for (int k = 0; k < 2; k++) { float S = k == 0 ? 46. : 105., lim = k == 0 ? .84 : .74; vec3 q = d * S, id = floor(q), f = fract(q) - .5; float h = hash(id + float(k) * 31.7);
    if (h > lim) { vec3 o = vec3(hash(id + 3.1), hash(id + 7.7), hash(id + 11.3)) * .6 - .3; float b = (h - lim) * (k == 0 ? 7. : 3.2); c += mix(vec3(1., .82, .66), vec3(.72, .82, 1.), hash(id + 5.5)) * b * smoothstep(k == 0 ? .1 : .12, 0., length(f - o)); } }
  float lat = dot(d, normalize(vec3(.35, .62, .7))); c += vec3(.2, .17, .15) * exp(-lat * lat * 22.) * (.35 + .65 * vnoise(d * 9.)) * (1. - .65 * exp(-lat * lat * 300.) * vnoise(d * 21.));
  return c;
}
float streak(vec3 c, float rc, float ang) { float s = sin(ang), k = cos(ang); vec2 q = vec2(k * c.x - s * c.z, s * c.x + k * c.z); return .6 * vnoise(vec3(q * 1.1, rc * .7)) + .4 * vnoise(vec3(q * 3.1, rc * 2.3 + 7.)); }
// luce del disco nel punto c: piu' caldo verso l'interno, piu' chiaro e azzurro dal lato che ruota verso chi guarda
vec4 glow(vec3 c, float rc, vec3 ray) {
  float x = RIN / rc, I = pow(x, 3.) * (1. - sqrt(x)) / .0567, vo = sqrt(.5 / (rc - 1.)), ga = 1. / sqrt(1. - vo * vo);
  vec3 u = normalize(vec3(c.z, 0., -c.x)); float g = sqrt(1. - 1. / rc) / (ga * (1. - vo * dot(u, -ray)));
  float om = sqrt(.5 / (rc * rc * rc)), P = 46., t1 = mod(uTime, P), t2 = mod(uTime + P * .5, P), w = 1. - abs(2. * t1 / P - 1.), n = streak(c, rc, -om * t1) * w + streak(c, rc, -om * t2) * (1. - w);
  float T = pow(max(I, 0.), .25) * g; vec3 k = mix(vec3(1., .25, .05), vec3(1., .62, .25), smoothstep(.25, .7, T)); k = mix(k, vec3(1., .93, .8), smoothstep(.7, 1.15, T)); k = mix(k, vec3(.78, .88, 1.), smoothstep(1.15, 1.7, T));
  float edge = smoothstep(RIN, RIN + .25, rc) * smoothstep(ROUT, ROUT - 4., rc);
  return vec4(k * I * pow(g, 3.5) * (.45 + .9 * n) * 1.5, clamp(edge * (.5 + .5 * n) * 1.1, 0., .96));
}
void main() {
  vec2 uv = (gl_FragCoord.xy / uRes) * 2. - 1. - uOff;
  vec3 v = normalize(uFwd + uv.x * uTan * (uRes.x / uRes.y) * uRight + uv.y * uTan * uUp), p = uCam, hv = cross(p, v);
  float h2 = dot(hv, hv), tr = 1., far = length(uCam) + 8.; vec3 col = vec3(0.); bool fell = false;
  for (int i = 0; i < 320; i++) {
    float r2 = dot(p, p), r = sqrt(r2); if (r < 1.) { fell = true; break; } if (i >= uSteps) { fell = r < 3.; break; } if (r > far && dot(p, v) > 0.) break;
    float dt = max(.02, .1 * (r - .95)); vec3 a = -1.5 * h2 * p / (r2 * r2 * r), pm = p + v * dt * .5, vm = v + a * dt * .5; float m2 = dot(pm, pm); vec3 am = -1.5 * h2 * pm / (m2 * m2 * sqrt(m2)), pn = p + vm * dt;
    if (uDisk > .5 && p.y * pn.y < 0.) { vec3 c = mix(p, pn, p.y / (p.y - pn.y)); float rc = length(c.xz); if (rc > RIN && rc < ROUT) { vec4 e = glow(c, rc, normalize(vm)); col += tr * e.rgb * e.a; tr *= 1. - e.a; if (tr < .02) break; } }
    p = pn; v += am * dt;
  }
  if (!fell) col += tr * sky(normalize(v));
  col = 1. - exp(-col * 1.6); gl_FragColor = vec4(pow(col, vec3(.9)), 1.);
}`;
