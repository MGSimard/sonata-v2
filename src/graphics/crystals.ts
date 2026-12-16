import { ATMOSPHERE } from "./atmosphere"
import { ARC, FRAGMENT, MAX_STEMS, VERTEX, instanced, type MeshSpec } from "./mesh"
import type { Quality } from "./protocol"

// Infinite Horizon's Stems: crystals that grow out of the water while a key is held, then
// float up and come apart into sparks and petals. The sky is bright, so light added over it
// only turns white. The crystals cover it instead, and keep white for the point of the strike.

/** Seconds a crystal and its sparks stay after the key is released. */
const LIFE = 4.2
const SPARKS: Record<Quality, number> = { low: 60, medium: 132, high: 240 }

const SHARED = `${ARC}
const float LIFE = ${LIFE}, R = .135, TIP = .36, FOOT = .24;
// Pitch runs through the colours of the sunset. The keys in common use span most of it.
vec3 pitchTint(float p) {
  float x = clamp((p - .12) / .76, 0., 1.) * 4.;
  vec3 c = mix(vec3(.00,.66,.72), vec3(.22,.10,.98), clamp(x, 0., 1.));
  c = mix(c, vec3(.88,.03,.62), clamp(x - 1., 0., 1.));
  c = mix(c, vec3(1.,.10,.10), clamp(x - 2., 0., 1.));
  return mix(c, vec3(1.,.47,.02), clamp(x - 3., 0., 1.));
}
// Released crystals pop free of the water, then drift.
float rise(float r) { return .75 * (1. - exp(-r * 2.2)) + .30 * r; }
float grown(vec2 l) { return l.x * 1.4; }
// How far the crystal has come apart, from its foot to its tip.
float dissolved(float r) { return smoothstep(.5, ${(LIFE * .72).toFixed(2)}, r) * 1.5; }`

const BODY_VERTEX = `${VERTEX} ${SHARED}
in vec3 position; in vec2 aFacet; in vec4 aStem;
out vec3 vLocal, vWorld; out vec3 vFacet; out vec4 vLife;
flat out vec3 vTint; flat out vec2 vTurn;
void main() {
  vec2 l = life(aStem);
  if (l.y > LIFE || aStem.y < -9e3) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float len = grown(l), since = uTime - aStem.y;
  // Arrive at full width within a few frames, with a slight overshoot.
  float width = 1. - exp(-since * 22.) * cos(since * 26.);
  // Height bands: foot, lower girdle, upper girdle, tip.
  float y = position.y < -.5 ? -FOOT : position.y < .5 ? 0. : position.y < 1.5 ? len : len + TIP * min(width, 1.);
  // Like quartz: narrower at the foot, no two tips cut the same way, low notes heavier.
  float taper = position.y < .5 ? .74 : 1., heavy = mix(1.18, .84, aStem.x);
  vLocal = vec3(position.x * R * taper, y, position.z * R * taper);
  if (position.y > 1.5) vLocal.xz = vec2(cos(aStem.w * 40.), sin(aStem.w * 40.)) * R * .42;
  vFacet = vec3(aFacet, position.y);
  vLife = vec4(len, l.y, since, aStem.w);
  vTint = pitchTint(aStem.x);
  float turn = aStem.w * 6.283 + uTime * .16 + l.y * .5;
  vTurn = vec2(cos(turn), sin(turn));
  vec2 xz = vLocal.xz * width * heavy;
  vWorld = arc(aStem.x, aStem.w) + vec3(xz.x * vTurn.x - xz.y * vTurn.y, y + rise(l.y) * step(1e-4, l.y), xz.x * vTurn.y + xz.y * vTurn.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`

const BODY_FRAGMENT = `${FRAGMENT} ${SHARED} ${ATMOSPHERE}
uniform sampler2D uNoise;
in vec3 vLocal, vWorld; in vec3 vFacet; in vec4 vLife;
flat in vec3 vTint; flat in vec2 vTurn;
vec3 toWorld(vec3 v) { return vec3(v.x * vTurn.x - v.z * vTurn.y, v.y, v.x * vTurn.y + v.z * vTurn.x); }
vec3 toLocal(vec3 v) { return vec3(v.x * vTurn.x + v.z * vTurn.y, v.y, v.z * vTurn.x - v.x * vTurn.y); }
vec3 sky(vec3 d, float blur) { return toLight(textureLod(environment, vec3(d.x, abs(d.y), d.z), blur).rgb); }
void main() {
  // The water hides whatever has not surfaced yet.
  if (vWorld.y < 0.) discard;
  float len = vLife.x, released = vLife.y;

  // Come apart from the foot up.
  float along = (vLocal.y + FOOT) / (len + FOOT + TIP);
  vec2 q = vec2(atan(vLocal.z, vLocal.x) * .32, vLocal.y * .9) + vLife.w;
  float left = along + texture(uNoise, q).r * .5 - dissolved(released);
  if (left < 0.) discard;

  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 eye = normalize(vWorld - cameraPosition);
  if (dot(n, eye) > 0.) n = -n;
  float facing = -dot(n, eye);

  // Follow the bent ray to the facet it leaves through. That facet decides what shows inside.
  vec3 d = toLocal(refract(eye, n, .66));
  float A = R * .866 * mix(.74, 1., clamp(vLocal.y / len, 0., 1.));
  float near = 1e3, next = 1e3; vec3 back = vec3(0., 1., 0.);
  for (int i = 0; i < 6; i++) {
    float a = (float(i) + .5) * 1.0472; vec2 side = vec2(cos(a), sin(a));
    float at = dot(side, vLocal.xz) / A, go = dot(side, d.xz) / A;
    vec3 t = vec3(1. - at, 1. - at - (vLocal.y - len) / TIP, 1. - at + vLocal.y / FOOT)
           / vec3(go, go + d.y / TIP, go - d.y / FOOT);
    for (int k = 0; k < 3; k++) if (t[k] > 1e-3) {
      if (t[k] < near) {
        next = near; near = t[k];
        back = vec3(side, k == 0 ? 0. : k == 1 ? A / TIP : -A / FOOT).xzy;
      } else next = min(next, t[k]);
    }
  }
  back = normalize(back);
  vec3 leave = refract(d, -back, 1.5);
  if (dot(leave, leave) < .01) leave = reflect(d, -back);
  float depth = min(near / R, 2.5);

  // Old fractures run through the stone at a slant. Each piece bends the light its own way.
  vec3 inside = vLocal + d * near * .6;
  float layer = dot(inside, vec3(1.9, 1. + .5 * sin(vLife.w * 31.), 1.3)) * 2.3 + vLife.w * 9.;
  layer += .8 * sin(layer * 1.7 + vLife.w * 5.);
  vec3 piece = fract(sin((floor(layer) + vLife.w * 13.) * vec3(12.99, 78.23, 37.72)) * 4375.85);
  float seam = 1. - smoothstep(0., max(.035, 1.2 * fwidth(layer)), abs(fract(layer) - .5) * -2. + 1.);
  leave = normalize(leave + (piece - .5) * .7);

  // Thick glass keeps only its own colour.
  vec3 clear = sky(toWorld(leave), 1.);
  float bright = dot(clear, vec3(.25,.55,.20));
  vec3 c = vTint * (.20 + 1.6 * bright) + clear * exp(-(1.15 - vTint) * depth * 2.4) * .28;
  // Each rear facet catches a different share of the light.
  c *= .22 + 1.5 * pow(.5 + .5 * sin(dot(back, vec3(7.1, 3.3, 5.7)) + piece.x * 4. + vLife.w * 20.), 2.);
  c += (vTint * .8 + .12) * seam * (.15 + .5 * piece.y);
  c += vTint * .35 * (1. - smoothstep(.0, .10, (next - near) / R));

  // Lit from inside, strongest where the note is struck and while it sounds.
  float held = exp(-released * 1.6);
  float strike = exp(-vLife.z * 5.);
  c += vTint * (.07 + .40 * held * exp(-max(vLocal.y, 0.) * 1.1) + .7 * strike);
  c += (vTint * .6 + .4) * held * exp(-max(vLocal.y, 0.) * 9.) * .9;

  // The face toward the eye mirrors the sky.
  vec3 mirrored = reflect(eye, n);
  float fresnel = .015 + .62 * pow(1. - clamp(facing, 0., 1.), 4.);
  c = mix(c, sky(mirrored, 1.), fresnel);
  c += vec3(1.,.72,.60) * 2.2 * pow(max(dot(mirrored, SUN), 0.), 60.);

  // Haze and mirrored sky are pale. Give back some of the stone's own colour.
  c = max(mix(vec3(dot(c, vec3(.25,.55,.20))), c, 1.3), 0.);

  // Polished edges: thin, bright and never below a pixel wide.
  float side = vFacet.y - abs(vFacet.x);
  float edge = 1. - smoothstep(.0, max(.10, 1.3 * fwidth(side)), side);
  float girdle = min(abs(vLocal.y), abs(vLocal.y - len));
  edge = max(edge, 1. - smoothstep(0., max(.010, 1.3 * fwidth(vLocal.y)), girdle));
  c = mix(c, vTint * .55 + .42, edge * .62);

  // Embers where it comes apart.
  float burn = step(.001, dissolved(released)) * (1. - smoothstep(0., .07, left));
  c = mix(c, vTint * 1.3 + .35, burn);

  // The reflection needs full coverage. In the main picture a low value lets the glare
  // pass treat the crystal as a light, not as a silhouette to wash out.
  o = vec4(atmosphere(toDisplay(c), vWorld - cameraPosition), cameraPosition.y < 0. ? 1. : .25);
}`

// One set of sparks per Stem. The first pieces are the strike, its light on the water and two wisps.
const SPARK_VERTEX = `${VERTEX} ${SHARED}
uniform sampler2D uNoise; uniform float uCount, uPixel;
in vec3 position; in float aPiece; in vec4 aStem;
out vec2 P; out vec4 C; flat out float kind; flat out vec2 vWisp;
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); P = position.xy; C = vec4(0.); kind = 0.; vWisp = vec2(0.);
  vec2 l = life(aStem);
  if (l.y > LIFE || aStem.y < -9e3) return;
  vec3 base = arc(aStem.x, aStem.w), tint = pitchTint(aStem.x);
  float since = uTime - aStem.y, len = grown(l), held = exp(-l.y * 5.);

  if (aPiece < 1.5) {
    float flash = exp(-since * 7.), power = (flash * 1.5 + .32 + .05 * sin(uTime * 9. + aStem.w * 50.)) * held;
    if (power < .01) return;
    if (aPiece < .5) {
      kind = 1.; C = vec4(tint, power);
      vec4 v = viewMatrix * vec4(base + vec3(0., .03, 0.), 1.);
      v.xy += position.xy * (.34 + .5 * flash); v.z += .16;
      gl_Position = projectionMatrix * v;
    } else if (cameraPosition.y > 0.) {
      kind = 2.; C = vec4(tint, power);
      gl_Position = projectionMatrix * viewMatrix * vec4(base + vec3(position.x, .004, position.y) * (.6 + .6 * (1. - flash)), 1.);
    }
    return;
  }

  if (aPiece < 3.5) {
    // Thin smoke: one from the strike, one from the release.
    float age = aPiece < 2.5 ? since : l.y, seed = fract(aStem.w * 7.7 + aPiece * .37), t = age / 2.1;
    if (age <= 0. || t > 1.) return;
    kind = 4.; C = vec4(tint, smoothstep(0., .12, t) * (1. - t) * (1. - t)); vWisp = vec2(seed * 40., age);
    vec4 v = viewMatrix * vec4(base + vec3((seed - .5) * .3, .35 + (aPiece < 2.5 ? 0. : rise(l.y) * .8) + age * .35, 0.), 1.);
    v.xy += position.xy * vec2(.30, .42 + .30 * t); v.z += .14;
    gl_Position = projectionMatrix * v;
    return;
  }

  float i = aPiece - 4., part = mod(i, 3.), seed = aStem.w * 37. + i, span = floor(i / 3.) / (uCount / 3.);
  float life, age; vec3 from = base;
  if (part < .5) {            // Thrown up by the strike.
    life = .7 + .8 * hash(seed); age = since - span * .05;
  } else if (part < 1.5) {    // Streaming from the foot for as long as the key is held.
    life = 1.5; float turns = min(floor(since / life - span), floor((since - l.y) / life - span));
    if (turns < 0.) return;
    age = since - (turns + span) * life;
  } else {                    // Set free as the crystal comes apart.
    life = 1.5 + .7 * hash(seed + 3.); age = l.y - .5 - span * ${(LIFE * .36).toFixed(2)};
    from.y += rise(max(l.y - max(age, 0.), 0.)) + span * (len + TIP);
  }
  if (age <= 0. || age > life) return;
  float t = age / life;

  // Neighbours share a path, so they curl together like ink in water instead of spraying evenly.
  float group = floor(span * 3.) + part * 3. + floor(aStem.w * 97.);
  float spin = hash(group) > .5 ? 1. : -1., along = fract(span * 3.);
  float curl = hash(group + 7.) * 6.283 + spin * (along * 3.6 + age * (1.1 + along));
  float reach = R * .9 + (.09 + .27 * along) * (1. - exp(-age * 2.2)) + .07 * age;
  vec3 loose = vec3(hash(seed + 11.), hash(seed + 12.), hash(seed + 13.)) - .5;
  vec3 at = from + vec3(cos(curl) * reach, 0., sin(curl) * reach);
  at.y += (.30 + .50 * along) * (1. - exp(-age * 2.)) + .16 * age + .09 * sin(curl * 1.7);
  at += loose * (.035 + .085 * age);
  at.y = max(at.y, .02);

  bool petal = part > 1.5 && mod(i, 21.) < 3.;
  vec4 v = viewMatrix * vec4(at, 1.);
  float show = smoothstep(0., .06, t) * (1. - smoothstep(.55, 1., t));
  if (petal) {
    kind = 3.;
    float roll = hash(seed + 5.) * 6.28 + age * 2.4, flip = cos(age * 3.1 + seed);
    vec2 s = vec2(position.x * (.25 + .75 * abs(flip)), position.y) * .045 * show;
    v.xy += mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * s;
    C = vec4(mix(vec3(.93,.52,.72), vec3(1.,.83,.90), .5 + .5 * flip), 1.);
  } else {
    // Sharp points. Below a pixel they dim instead of flickering.
    float size = .0062 + .0088 * hash(seed + 9.) * hash(seed + 10.), least = uPixel * -v.z;
    float twinkle = .65 + .35 * sin(uTime * 11. + seed * 5.);
    float drawn = max(size, least);
    v.xy += position.xy * drawn * 2.;
    C = vec4(tint, show * twinkle * min(1., .25 + size / least));
  }
  gl_Position = projectionMatrix * v;
}`

const SPARK_FRAGMENT = `${FRAGMENT}
in vec2 P; in vec4 C; flat in float kind; flat in vec2 vWisp;
void main() {
  float d = length(P);
  if (kind > 3.5) {
    float bend = .42 * sin(P.y * 2.1 + vWisp.x + vWisp.y * 1.1) + .16 * sin(P.y * 5.3 - vWisp.y * 1.7 + vWisp.x);
    float twist = .5 + .5 * sin(P.y * 3.4 + vWisp.x * 1.3 + vWisp.y), off = abs(P.x - bend);
    float ends = 1. - P.y * P.y, a = (exp(-off * mix(70., 22., twist)) * .8 + exp(-off * 9.) * .14) * ends * ends * C.a * step(abs(P.x), .98);
    o = vec4((C.rgb * .8 + .16) * a, a * .55);
  } else if (kind > 2.5) {
    // A cherry petal, notched at the tip.
    float shape = length(vec2(P.x * (1.75 - .6 * P.y), P.y)) + .45 * smoothstep(.22, 0., abs(P.x)) * smoothstep(.35, .9, P.y);
    float a = 1. - smoothstep(.88 - fwidth(shape), .88, shape);
    o = vec4(C.rgb * (.82 + .18 * P.y) * a, a);
  } else if (d >= 1.) discard;
  else if (kind > 1.5) {
    float f = 1. - d; o = vec4(C.rgb * f * f * .55 * C.a, 0.);
  } else if (kind > .5) {
    // White only at the very centre.
    float f = 1. - d, core = exp(-d * d * 150.), ray = exp(-abs(P.y) * 60.) * f * f * .5;
    o = vec4((C.rgb * f * f * f * .7 + (C.rgb * .4 + .6) * (core * 3. + ray)) * C.a, 0.);
  } else {
    float core = 1. - smoothstep(.22, .5, d), halo = (1. - d) * (1. - d);
    // Cover the sky a little, so a spark keeps its colour in front of it.
    o = vec4(mix(C.rgb * halo, C.rgb * .5 + .95, core), max(core, halo * .6)) * C.a;
  }
}`

/** Crystals and their sparks, both placed on the GPU from the same press and release times. */
export function crystals(quality: Quality, stems: Float32Array): MeshSpec[] {
  const aStem = { size: 4, data: stems }
  return [
    { name: "stems", ...instanced(gem(), { aStem }), instances: MAX_STEMS, vertex: BODY_VERTEX, fragment: BODY_FRAGMENT },
    {
      name: "sparks", ...instanced(pieces(SPARKS[quality] + 4), { aStem }), instances: MAX_STEMS, blend: "cover",
      uniforms: { uCount: SPARKS[quality], uPixel: .0011 }, vertex: SPARK_VERTEX, fragment: SPARK_FRAGMENT,
    },
  ]
}

/** A six-sided crystal. Height is a band number; the vertex shader gives each band its real height. */
function gem() {
  const position: number[] = []
  const facet: number[] = []
  const index: number[] = []
  const corner = (side: number, band: number, across: number, reach: number) => {
    const angle = side * Math.PI / 3
    position.push(Math.cos(angle) * reach, band, Math.sin(angle) * reach)
    facet.push(across * reach, reach)
    return position.length / 3 - 1
  }
  for (let side = 0; side < 6; side++) {
    const [a, b] = [corner(side, 0, -1, 1), corner(side + 1, 0, 1, 1)]
    const [c, d] = [corner(side, 1, -1, 1), corner(side + 1, 1, 1, 1)]
    index.push(a, b, d, a, d, c, a, b, corner(side, -1, 0, 0), c, d, corner(side, 2, 0, 0))
  }
  return {
    attributes: {
      position: { size: 3, data: new Float32Array(position) },
      aFacet: { size: 2, data: new Float32Array(facet) },
    },
    index,
  }
}

/** Numbered squares drawn as one mesh. */
function pieces(count: number) {
  const position: number[] = []
  const piece: number[] = []
  const index: number[] = []
  for (let i = 0; i < count; i++) {
    position.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0)
    piece.push(i, i, i, i)
    index.push(...[0, 1, 2, 0, 2, 3].map(corner => i * 4 + corner))
  }
  return {
    attributes: {
      position: { size: 3, data: new Float32Array(position) },
      aPiece: { size: 1, data: new Float32Array(piece) },
    },
    index,
  }
}
