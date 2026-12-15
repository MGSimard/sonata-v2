// PROTOTYPE - throwaway. One library-neutral scene; three-view.js and ogl-view.js draw exactly this.
export const MAX = 256, LIFE = 3; // stem slots, seconds a released stem stays visible
const HEAD = `#version 300 es
precision highp float; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform float uTime, uEnergy;`;
const FR = `#version 300 es
precision highp float; uniform float uTime, uEnergy; uniform vec3 cameraPosition; out vec4 o;`;
const ARC = `
vec3 arc(float p, float s){ float a = mix(-1.95, 1.95, p), r = 5.4 + (fract(s * 7.13) - .5) * 1.3; return vec3(sin(a) * r, 0., -cos(a) * r * .82); }
// x: seconds held (never below the 100 ms minimum), y: seconds since release
vec2 life(vec4 a){ return a.z < 0. ? vec2(max(uTime - a.y, .1), 0.) : vec2(max(a.z - a.y, .1), uTime - a.z); }`;
const BG = `const vec3 BG = vec3(.052, .036, .098);`;
const quad = () => ({ position: { size: 3, data: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]) }, index: [0, 1, 2, 0, 2, 3] });
const flat = s => ({ position: { size: 3, data: new Float32Array([-s, 0, -s, -s, 0, s, s, 0, s, s, 0, -s]) }, index: [0, 1, 2, 0, 2, 3] });
function box(w, h, d) {
  const p = [], n = [], ix = [];
  for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const s of [1, -1]) {
    const k = p.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0], m = [0, 0, 0]; q[a] = u * s; q[b] = v; q[c] = s; m[c] = s; p.push(q[0] * w / 2, q[1] * h / 2, q[2] * d / 2); n.push(...m); }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  return { position: { size: 3, data: new Float32Array(p) }, normal: { size: 3, data: new Float32Array(n) }, index: ix };
}
function pill(r, h) {
  const p = [], n = [], ix = [], S = 28, R = 16;
  for (let i = 0; i <= R; i++) { const f = i / R * Math.PI, up = i <= R / 2 ? h / 2 : -h / 2; for (let j = 0; j <= S; j++) { const a = j / S * 2 * Math.PI, m = [Math.sin(f) * Math.cos(a), Math.cos(f), Math.sin(f) * Math.sin(a)]; n.push(...m); p.push(m[0] * r, m[1] * r + up, m[2] * r); } }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  return { position: { size: 3, data: new Float32Array(p) }, normal: { size: 3, data: new Float32Array(n) }, index: ix };
}
const isBlack = n => [1, 3, 6, 8, 10].includes(n % 12);
const LIT_V = `${HEAD}
in vec3 position, normal; out vec3 N, W;
void main(){ vec4 w = modelMatrix * vec4(position, 1.); W = w.xyz; N = normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
const LIT_F = `${FR}
uniform vec3 uColor; uniform float uGloss; in vec3 N, W;
void main(){
  vec3 n = normalize(N), v = normalize(cameraPosition - W), l = normalize(vec3(.35, 1., .45));
  float dif = max(dot(n, l), 0.), rim = pow(1. - max(dot(n, v), 0.), 3.), spec = pow(max(dot(n, normalize(l + v)), 0.), 60.) * uGloss;
  vec3 ring = vec3(.34, .40, 1.) * (.25 + uEnergy) * max(.25 - n.z * .5 + .35 * abs(n.x), 0.);
  o = vec4(uColor * (.16 + dif * 1.1 + ring) + rim * vec3(.30, .28, .75) * (.35 + uEnergy * .6) * (.3 + uGloss) + spec, 1.);
}`;
export function build({ objects = 0 } = {}) {
  const inst = new Float32Array(MAX * 4).fill(-1e4), press = new Float32Array(88), keys = new Float32Array(88 * 3), motes = new Float32Array(170 * 4);
  let w = 0, r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 88; i++) { const b = isBlack(21 + i); keys[i * 3] = ((b ? w : w + .5) / 52 - .5) * 1.5; keys[i * 3 + 1] = b ? 1 : 0; keys[i * 3 + 2] = i; if (!b) w++; }
  for (let i = 0; i < motes.length; i++) motes[i] = rnd();
  const m = [];
  m.push({ name: 'floor', geo: flat(40),
    vert: `${HEAD}
in vec3 position; out vec3 W; void main(){ W = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    frag: `${FR} ${BG}
uniform sampler2D uNoise; in vec3 W;
void main(){
  vec2 p = W.xz; float row = floor(p.x / .42), z = p.y + row * 1.37, b = floor(z / 2.6);
  vec2 f = vec2(fract(p.x / .42), fract(z / 2.6)), fw = fwidth(vec2(p.x / .42, z / 2.6));
  float tone = fract(sin(row * 12.98 + b * 78.2) * 43758.5), grain = texture(uNoise, vec2(p.x * 1.1, p.y * .07) + tone).r;
  float gap = smoothstep(0., .02 + fw.x, f.x) * smoothstep(1., .98 - fw.x, f.x) * smoothstep(0., .004 + fw.y, f.y);
  vec3 wood = mix(vec3(.11, .062, .05), vec3(.25, .15, .105), tone * .55 + grain * .45) * mix(.45, 1., gap);
  float d = length(p), pool = exp(-d * d / 22.), e = (length(p / vec2(1., .82)) - 5.4) / 2.2, ring = exp(-e * e) * smoothstep(3., -3., p.y);
  vec3 v = normalize(cameraPosition - W); float fr = pow(1. - max(v.y, 0.), 4.);
  vec3 c = wood * (pool * 1.25 + .16) + vec3(.16, .20, .62) * ring * (.10 + uEnergy * .5) * (.4 + grain) + fr * vec3(.07, .06, .17);
  vec2 s = p * vec2(1., .7); c *= 1. - .75 * exp(-dot(s, s) * 1.6);
  o = vec4(mix(BG, c, exp(-d * d / 210.)), 1.);
}` });
  const lit = (name, geo, pos, color, gloss) => m.push({ name, geo, pos, vert: LIT_V, frag: LIT_F, uniforms: { uColor: color, uGloss: gloss } });
  const ink = [.022, .02, .03];
  lit('piano', box(1.62, .34, 1.9), [0, .86, -1.0], ink, 1); lit('lip', box(1.62, .12, .3), [0, .68, .02], ink, 1);
  for (const [x, z] of [[-.68, -.1], [.68, -.1], [0, -1.75]]) lit('leg', box(.12, .7, .12), [x, .35, z], ink, 1);
  lit('bench', box(.7, .1, .35), [0, .5, .72], [.04, .03, .035], .5); lit('pill', pill(.21, .62), [0, 1.03, .7], [.62, .55, .5], .25);
  m.push({ name: 'keys', geo: { ...box(1, 1, 1), aKey: { size: 3, data: keys, inst: 1 }, aPress: { size: 1, data: press, inst: 1 } }, count: 88,
    vert: `${HEAD}
in vec3 position, normal, aKey; in float aPress; out vec3 N; out vec2 K;
void main(){ vec3 s = aKey.y > .5 ? vec3(.015, .03, .10) : vec3(.0265, .025, .17), p = position * s + vec3(aKey.x, .755 + aKey.y * .02 - aPress * .012, .085 - aKey.y * .035); N = normal; K = vec2(aKey.y, aPress); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    frag: `${FR}
in vec3 N; in vec2 K; void main(){ vec3 c = mix(vec3(.86, .85, .9), vec3(.03), K.x) * (.35 + .65 * max(N.y, 0.)); o = vec4(mix(c, vec3(.55, .68, 1.), K.y * .85), 1.); }` });
  for (let i = 0; i < objects; i++) { const a = i / objects * 6.283; lit('extra', box(.3, 1 + i % 3, .3), [Math.sin(a) * (11 + i % 5), .6, -Math.cos(a) * (11 + i % 5)], [.09, .07, .13], .2); }
  m.push({ name: 'ripples', geo: { ...flat(1), aStem: { size: 4, data: inst, inst: 1 } }, count: MAX, blend: 1,
    vert: `${HEAD} ${ARC}
in vec3 position; in vec4 aStem; out vec2 P; out vec3 L;
void main(){ vec2 l = life(aStem); float R = 2.2; if (l.y > ${LIFE}. || aStem.y < -9e3) { gl_Position = vec4(2., 2., 2., 1.); return; } P = position.xz * R; L = vec3(uTime - aStem.y, l.y, R); gl_Position = projectionMatrix * viewMatrix * vec4(arc(aStem.x, aStem.w) + vec3(P.x, .02, P.y), 1.); }`,
    frag: `${FR}
in vec2 P; in vec3 L;
void main(){ float d = length(P), e = 1. - d / L.z; if (e <= 0.) discard; float f = L.x * 1.9 - d, w = .5 + .5 * cos(6.2832 * f / .3); w *= w; w *= w; w *= w;
  float i = (w * .62 + .085) * smoothstep(0., .06, f) * exp(-max(f - .9, 0.) * 1.1) * e * exp(-L.y * 1.7); o = vec4(vec3(.46, .52, 1.) * i, 0.); }` });
  for (const [y, s, a] of [[.06, .16, .62], [.34, .11, .34], [.7, .075, .18]]) m.push({ name: 'mist', geo: flat(11), blend: 1, pos: [0, y, 0], uniforms: { uS: s, uA: a },
    vert: `${HEAD}
in vec3 position; out vec2 P; void main(){ P = position.xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`,
    frag: `${FR}
uniform sampler2D uNoise; uniform float uS, uA; in vec2 P;
void main(){ float d = length(P / vec2(1., .9)), m = smoothstep(10.5, 6., d) * smoothstep(1.6, 4.6, d); if (m <= 0.) discard;
  vec2 q = P * uS; float a = texture(uNoise, q * .6 + uTime * vec2(.011, .006)).g, n = smoothstep(.47, .86, texture(uNoise, q + vec2(a, -a) * .45 + uTime * vec2(-.016, .009)).r);
  o = vec4(mix(vec3(.30, .20, .72), vec3(.62, .74, 1.), n) * n * m * uA * (.35 + uEnergy), 0.); }` });
  m.push({ name: 'stems', geo: { ...quad(), aStem: { size: 4, data: inst, inst: 1 } }, count: MAX, blend: 1,
    vert: `${HEAD} ${ARC}
in vec3 position; in vec4 aStem; out vec2 P; out vec2 L;
void main(){ vec2 l = life(aStem); if (l.y > ${LIFE}. || aStem.y < -9e3) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float len = l.x * 1.4, H = .26; vec3 c = arc(aStem.x, aStem.w); c.y = .5 + l.y * .55; vec2 t = normalize(cameraPosition.xz - c.xz);
  P = vec2(position.x * H, mix(-H, len + H, position.y * .5 + .5)); L = vec2(len, exp(-l.y * 1.5) * smoothstep(${LIFE}., 2.2, l.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(c + vec3(t.y, 0., -t.x) * P.x + vec3(0., P.y, 0.), 1.); }`,
    frag: `${FR}
in vec2 P; in vec2 L;
void main(){ float v = clamp(P.y / L.x, 0., 1.), w = .016 + .050 * pow(max(sin(3.1416 * v), 0.), .75) * min(1., .45 + L.x), d = length(vec2(P.x, P.y - clamp(P.y, 0., L.x)));
  float core = smoothstep(w, w * .35, d), h = max(1. - d / .26, 0.); o = vec4((vec3(.86, .93, 1.) * core + vec3(.20, .30, 1.) * h * h * h * .75) * L.y, 0.); }` });
  m.push({ name: 'motes', geo: { ...quad(), aMote: { size: 4, data: motes, inst: 1 } }, count: 170, blend: 1,
    vert: `${HEAD}
in vec3 position; in vec4 aMote; out vec2 P; out vec3 C;
void main(){ float s = aMote.w, h = fract(aMote.y + uTime * (.02 + s * .03)); vec3 c = vec3((aMote.x - .5) * 17. + sin(uTime * .3 + s * 40.) * .4, h * 5.5 + .1, (aMote.z - .55) * 15.); P = position.xy;
  C = mix(vec3(.45, .5, 1.), vec3(1., .5, .72), step(.6, fract(s * 13.))) * sin(h * 3.1416) * (.35 + .45 * sin(uTime * (1. + s) + s * 60.)); vec4 q = viewMatrix * vec4(c, 1.); q.xy += position.xy * (.03 + .05 * s * s); gl_Position = projectionMatrix * q; }`,
    frag: `${FR}
in vec2 P; in vec3 C; void main(){ float h = max(1. - length(P), 0.); o = vec4(max(C, 0.) * (h * h + smoothstep(.65, .9, h)), 0.); }` });
  return { meshes: m, inst, press, noise: noise() };
}
function noise(N = 256) { // tiling layered noise in R and G
  const d = new Uint8Array(N * N * 4), s = t => t * t * (3 - 2 * t);
  const h = (x, y, k) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 982451653) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967295; };
  const f = (x, y, seed) => { let v = 0, a = .5, t = 0; for (let o = 0, g = 4; o < 5; o++, g *= 2, a *= .5) { const u = x * g / N, w = y * g / N, i = Math.floor(u), j = Math.floor(w), p = s(u - i), q = s(w - j), k = (a, b) => h(a % g, b % g, seed + o); v += a * ((k(i, j) * (1 - p) + k(i + 1, j) * p) * (1 - q) + (k(i, j + 1) * (1 - p) + k(i + 1, j + 1) * p) * q); t += a; } return v / t; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = f(x, y, 1) * 255; d[i + 1] = f(x, y, 9) * 255; d[i + 3] = 255; }
  return { data: d, size: N };
}
