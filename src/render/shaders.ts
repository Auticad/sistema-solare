import * as THREE from 'three';

const GROUND = /* glsl */`
#ifdef RELIEF
  uniform sampler2D hNear, hFar; uniform vec4 rNear, rFar; uniform float onNear, onFar, lift, radius, peak, pit;
  vec4 sheet(sampler2D t, vec4 r, vec2 uv, float on, out float k) { vec2 q = uv - r.xy; q.x -= floor(q.x + .5); q /= r.zw; vec2 e = abs(q); if (r.z > .49) e.x = 0.; k = on * (1. - smoothstep(.86, .97, max(e.x, e.y))); return textureLod(t, q * .5 + .5, 0.); }
  /** pendenza verso est, pendenza verso nord, altezza in km */
  vec3 ground(vec2 uv) { float a, b; vec3 n = sheet(hNear, rNear, uv, onNear, a).xyz; if (a > .999) return n * lift; vec3 f = sheet(hFar, rFar, uv, onFar, b).xyz * b; return mix(f, n, a) * lift; }
#endif
`;
/** I colori delle texture passano senza conversioni: lo shader lavora direttamente sui valori dello schermo. */
const VERT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vN, vV, vO;
${GROUND}
#ifdef RELIEF
  attribute float skirt; varying vec3 vE, vP;
#endif
void main() {
  vUv = uv; vO = position; vN = normalize(normalMatrix * normal); vec3 at = position;
  #ifdef RELIEF
    float lo = uv.x * 6.2831853; at *= 1. + (ground(uv).z - skirt * lift) / radius; // gli orli scendono e coprono le fessure fra riquadri di livello diverso
    vE = normalMatrix * vec3(sin(lo), 0., cos(lo)); vP = normalMatrix * vec3(0., 1., 0.);
  #endif
  vec4 mv = modelViewMatrix * vec4(at, 1.0); vV = mv.xyz;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const NOISE = /* glsl */`
float h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int k=0;k<5;k++){ s+=a*n3(p); p=p*2.03+7.1; a*=.5; } return s; }
// crateri: per ogni cella un centro, con bordo chiaro e fondo scuro
float crater(vec3 p){ vec3 i=floor(p), f=fract(p); float r=0.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z); vec3 c=g+vec3(h3(i+g),h3(i+g+17.),h3(i+g+41.)); float d=length(f-c)/(.18+.3*h3(i+g+71.)); r+= d<1. ? -.55*(1.-d*d)+.9*smoothstep(.72,.95,d)*(1.-smoothstep(.95,1.,d)) : 0.; } return r; }
`;
const FRAG = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE}
varying vec2 vUv; varying vec3 vN, vV, vO;
uniform sampler2D map, night, clouds, ring;
uniform vec3 sun, c1, c2, rim, center, ringN; uniform vec4 look; uniform vec2 ringR; uniform float cloudShift, seed;
uniform float full, cloudK, expo;
#ifdef TILED
  uniform sampler2D fine; uniform vec4 box; uniform float fade; uniform vec3 gain; uniform float contrast;
#endif
${GROUND}
#ifdef RELIEF
  varying vec3 vE, vP;
#endif
uniform vec4 occ[6]; uniform int nOcc; uniform float sunR, blush;
/* Quota di disco solare visibile dal punto P: la sfera che lo copre e' vista con raggio ro, il Sole con raggio sunR. */
float sunlight(vec3 P) {
  float vis = 1.;
  for (int k = 0; k < 6; k++) { if (k >= nOcc) break;
    vec3 v = occ[k].xyz - P; float along = dot(v, sun); if (along <= 0.) continue;
    float d = length(v - sun * along) / along, ro = occ[k].w / along; if (d >= ro + sunR) continue;
    float c; if (d <= abs(ro - sunR)) c = ro >= sunR ? 1. : (ro * ro) / (sunR * sunR);
    else { float a = acos(clamp((d*d + sunR*sunR - ro*ro) / (2.*d*sunR), -1., 1.)), b = acos(clamp((d*d + ro*ro - sunR*sunR) / (2.*d*ro), -1., 1.)); c = (sunR*sunR*(a - sin(2.*a)*.5) + ro*ro*(b - sin(2.*b)*.5)) / (3.14159265*sunR*sunR); }
    vis *= 1. - c;
  }
  return vis;
}
#ifdef RELIEF
/* Ombra portata: si segue il raggio verso il Sole sopra il suolo. e, n: componenti del Sole verso est e nord; u: verso l'alto. */
float fallen(vec2 uv, float h, float e, float n, float u, float jitter) {
  float flat_ = max(length(vec2(e, n)), 1e-4), climb = u / flat_, top = peak * lift - h; if (h - .5 * climb * climb * radius * step(climb, 0.) < pit * lift) return 0.;
  // oltre questa distanza il raggio e' piu' alto di ogni cima
  float reach = radius * (sqrt(climb * climb + 2. * max(top, 0.) / radius) - climb), c = max(.03, cos((uv.y - .5) * 3.14159265)); vec2 way = vec2(e / (flat_ * c * 6.2831853), n / (flat_ * 3.14159265)) / radius; float shade = 1.;
  float first = max(rNear.w * 3.14159265 * radius / 320., .3), grow = pow(max(reach / first, 1.01), 1. / 26.), t = first * mix(1., grow, jitter);
  for (int k = 0; k < 27; k++) { if (t > reach) break; float over = h + t * climb + t * t / (2. * radius) - ground(uv + way * t).z; shade = min(shade, .5 + over / (t * .018 + .02 * lift)); if (shade <= 0.) return 0.; t *= grow; }
  return smoothstep(0., 1., clamp(shade, 0., 1.));
}
#endif
void main() {
  #include <logdepthbuf_fragment>
  vec3 N = normalize(vN), V = normalize(-vV), base; float d = dot(N, sun), spec = 0.;
  #ifdef TEXTURED
    base = texture2D(map, vUv).rgb;
    #ifdef TILED
      vec3 f = texture2D(fine, (vUv - box.xy) / box.zw).rgb; float seen = smoothstep(.012, .05, f.g) * fade; f = mix(vec3(.56), f, contrast) * gain; f = mix(f, 1. - .3 * exp(-(f - .7) / .3), step(.7, f)); // le zone chiare si comprimono, senza bruciarsi
      #ifdef MONO
        vec3 tone = texture2D(map, vUv, 4.).rgb; f *= tone / max(dot(tone, vec3(.333)), .02); // il colore viene dalla mappa di base, sfocata
      #endif
      base = mix(base, min(f, vec3(1.)), seen); // dove la sonda non ha visto nulla resta la mappa di base
    #endif
  #else
    vec3 q = normalize(vO) * look.x + seed; float f = fbm(q + fbm(q * 1.7) * look.w);
    base = mix(c1, c2, smoothstep(.3, .68, f)); base *= 1. + look.y * (crater(normalize(vO) * 5. + seed) + .6 * crater(normalize(vO) * 13. + seed));
    base += look.z * (1. - smoothstep(0., .035, abs(fbm(q * 1.4 + 3.) - .5))) * (c2 - c1);
  #endif
  float light = mix(max(d, 0.), .8, full);
  #ifdef RELIEF
    if (lift > 0.) {
      vec3 g = ground(vUv), E = normalize(vE), Q = normalize(cross(N, E)), T = normalize(N - g.x * E - g.y * Q); // normale vera del terreno
      float lit = max(dot(T, sun), 0.); if (full < .5 && lit > 0.) lit *= fallen(vUv, g.z, dot(sun, E), dot(sun, Q), d, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))));
      vec3 lamp = normalize(N * .8 - E * .55 + Q * .55); light = mix(lit, .8 * clamp(pow(max(dot(T, lamp), 0.) / dot(N, lamp), 1.6), 0., 1.5), full); // luce uniforme: da nord-ovest, come sulle carte
    }
  #endif
  #ifdef STAR
    float mu = max(dot(N, V), 0.); gl_FragColor = vec4(mix(base, vec3(1., .93, .72), .35) * (.62 + .6 * mu), 1.); return;
  #endif
  #ifdef EARTH
    float cl = texture2D(clouds, vec2(vUv.x + cloudShift, vUv.y)).r * cloudK; float sea = smoothstep(.06, .2, base.b - base.r);
    spec = sea * (1. - cl) * pow(max(dot(reflect(-sun, N), V), 0.), 28.) * .55; base = mix(base * 1.12, vec3(1.), cl * .82);
  #endif
  #ifdef RINGED
    // ombra degli anelli sul pianeta: si segue il raggio verso il Sole fino al piano degli anelli
    vec3 P = vV - center; float dn = dot(sun, ringN), t = -dot(P, ringN) / dn;
    if (t > 0.) { float r = (length(P + sun * t) - ringR.x) / (ringR.y - ringR.x); if (r > 0. && r < 1.) light *= 1. - .8 * texture2D(ring, vec2(r, .5)).a; }
  #endif
  float vis = nOcc > 0 ? mix(sunlight(vV), 1., full) : 1.; float lit = pow(light, .85);
  vec3 col = base * (lit * vis * 1.08 * expo + .035) + vis * spec * vec3(1., .95, .85);
  // Luna nell'ombra della Terra: resta la luce rossa rifratta dall'atmosfera
  col += blush * (1. - vis) * lit * base * vec3(.34, .085, .035);
  #ifdef EARTH
    col += texture2D(night, vUv).rgb * vec3(1.5, 1.35, 1.) * (1. - smoothstep(-.18, .06, d)) * (1. - .7 * cl) * (1. - full);
  #endif
  col += rim * pow(1. - max(dot(N, V), 0.), 3.) * smoothstep(-.25, .5, d) * vis;
  gl_FragColor = vec4(col, 1.);
}`;
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
export interface Look { map?: THREE.Texture; night?: THREE.Texture; clouds?: THREE.Texture; ring?: THREE.Texture; ringR?: [number, number]; c1?: string; c2?: string; look?: [number, number, number, number]; rim?: string; star?: boolean; seed?: number }
export function bodyMaterial(o: Look): THREE.ShaderMaterial {
  const defines: Record<string, string> = {};
  if (o.map) defines.TEXTURED = ''; if (o.star) defines.STAR = ''; if (o.night) defines.EARTH = ''; if (o.ring) defines.RINGED = '';
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, defines, uniforms: {
    map: { value: o.map ?? blank }, night: { value: o.night ?? blank }, clouds: { value: o.clouds ?? blank }, ring: { value: o.ring ?? blank },
    sun: { value: new THREE.Vector3(1, 0, 0) }, center: { value: new THREE.Vector3() }, ringN: { value: new THREE.Vector3(0, 1, 0) }, ringR: { value: new THREE.Vector2(...(o.ringR ?? [1, 2])) },
    c1: { value: new THREE.Color(o.c1 ?? '#8a8580') }, c2: { value: new THREE.Color(o.c2 ?? '#c4beb6') }, rim: { value: new THREE.Color(o.rim ?? '#000000') },
    look: { value: new THREE.Vector4(...(o.look ?? [2.4, 0.35, 0, 0.6])) }, occ: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, nOcc: { value: 0 }, sunR: { value: 0.0047 }, blush: { value: 0 }, cloudShift: { value: 0 }, cloudK: { value: 1 }, full: { value: 0 }, expo: { value: 1 }, seed: { value: o.seed ?? 0 }
  } });
}
/** Alone dell'atmosfera, visto dall'esterno. */
export function haloMaterial(color: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: VERT, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { sun: { value: new THREE.Vector3() }, rim: { value: new THREE.Color(color) } }, fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vN, vV; uniform vec3 sun, rim;
void main() { 
  #include <logdepthbuf_fragment>
  vec3 N = normalize(vN); float f = pow(clamp(dot(N, normalize(vV)) * 3.4, 0., 1.), 2.2); gl_FragColor = vec4(rim * f * smoothstep(-.3, .4, dot(N, sun)), 1.); }` });
}
export function ringMaterial(tex: THREE.Texture, r: [number, number], planetR: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: VERT, side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { map: { value: tex }, sun: { value: new THREE.Vector3() }, center: { value: new THREE.Vector3() }, ringR: { value: new THREE.Vector2(...r) }, R: { value: planetR }, ringN: { value: new THREE.Vector3(0, 1, 0) } }, fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vV; uniform sampler2D map; uniform vec3 sun, center, ringN; uniform vec2 ringR; uniform float R;
void main() { 
  #include <logdepthbuf_fragment>
  vec3 P = vV - center; float r = (length(P) - ringR.x) / (ringR.y - ringR.x); if (r < 0. || r > 1.) discard;
  vec4 t = texture2D(map, vec2(r, .5)); float along = dot(P, sun), off = length(P - sun * along);
  float lit = along < 0. ? smoothstep(R * .985, R * 1.015, off) : 1.; // ombra del pianeta sugli anelli
  float same = step(0., dot(sun, ringN) * dot(-vV, ringN)); // faccia illuminata o in controluce
  gl_FragColor = vec4(t.rgb * (.06 + lit * mix(.42, 1.15, same)), t.a); }` });
}
/** Pezzi dei veicoli spaziali: colore piatto e luce del Sole. */
export function craftMaterial(color: string, glow = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: VERT, side: THREE.DoubleSide, uniforms: { sun: { value: new THREE.Vector3() }, c1: { value: new THREE.Color(color) }, glow: { value: glow } }, fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vN, vV; uniform vec3 sun, c1; uniform float glow;
void main() { 
  #include <logdepthbuf_fragment>
  vec3 N = normalize(vN); float d = dot(N, sun); if (glow > 0.) d = abs(d); gl_FragColor = vec4(c1 * (.28 + .85 * max(d, 0.)) + glow * pow(max(dot(reflect(-sun, N), normalize(-vV)), 0.), 12.), 1.); }` });
}
export function dotsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { dpr: { value: 1 } }, vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 tint; attribute float size; varying vec4 vT; uniform float dpr;
void main() { vT = tint; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition; gl_PointSize = (size + 2.) * dpr;
  #include <logdepthbuf_vertex>
}`, fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vT;
void main() { float d = length(gl_PointCoord - .5) * 2.; float a = (1. - smoothstep(.62, .95, d)) * vT.a; if (a < .01) discard;
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(mix(vT.rgb, vec3(1.), .35 * (1. - smoothstep(0., .5, d))), a); }` });
}
export function starsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { dpr: { value: 1 } }, vertexShader: /* glsl */`
attribute vec3 tint; attribute float size; varying vec3 vT; uniform float dpr;
void main() { vT = tint; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_PointSize = size * dpr; }`, fragmentShader: /* glsl */`
varying vec3 vT; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vT * (1. - smoothstep(.1, 1., d)), 1.); }` });
}
