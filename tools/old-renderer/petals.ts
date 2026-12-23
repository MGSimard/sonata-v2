import { ATMOSPHERE } from "./atmosphere"
import { FRAGMENT, VERTEX, instanced, type MeshSpec } from "./mesh"
import type { Quality } from "../../src/graphics/protocol"
import { SAKURA, SAKURA_SCALE } from "./stage"

const S = SAKURA_SCALE.toFixed(3)

// Petals fall while the motes rise. Most leave the crown, ride the wind past the piano and
// settle on the water. Others cross the far distance, and a few pass right by the eye.

const COUNT: Record<Quality, number> = { low: 260, medium: 620, high: 1100 }

export function petals(quality: Quality): MeshSpec {
  const count = COUNT[quality]
  const data = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) data.set([Math.random(), Math.random(), Math.random(), i / count], i * 4)
  const position = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])
  return {
    name: "petals",
    ...instanced({ attributes: { position: { size: 3, data: position } }, index: [0, 1, 2, 0, 2, 3] }, { aPetal: { size: 4, data } }),
    instances: count,
    blend: "cover",
    vertex: `${VERTEX}
in vec3 position; in vec4 aPetal;
out vec2 P; out vec3 vWorld; flat out vec3 vTint; flat out vec2 vSoft;
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); P = vec2(0.); vWorld = vec3(0.); vTint = vec3(0.); vSoft = vec2(0.);
  float s = aPetal.w * 977. + aPetal.x * 31., show = 1., flat_ = 0.;
  float size = mix(.036, .072, hash(s + 1.));
  vec3 wind = vec3(.34, 0., .50), at;
  vec3 sway = vec3(sin(uTime * .9 + s * 3.) , .35 * sin(uTime * 1.7 + s * 5.), cos(uTime * .7 + s * 4.)) * mix(.12, .34, aPetal.y);
  if (aPetal.w < .62) {
    // From the crown to the water, where a petal floats for a while.
    float life = mix(15., 25., hash(s + 2.)), age = fract(uTime / life + hash(s + 3.)) * life;
    float angle = aPetal.x * 6.2832, reach = sqrt(aPetal.y) * 6.6 * ${S}, speed = mix(.42, .72, hash(s + 4.));
    float height = mix(2.9, 6.4 - reach * .35 / ${S}, aPetal.z) * ${S}, landed = height / speed;
    float air = min(age, landed), afloat = max(age - landed, 0.);
    at = vec3(${SAKURA[0]}, height - air * speed, ${SAKURA[1].toFixed(1)}) + vec3(cos(angle) * reach, 0., sin(angle) * reach);
    at += wind * air * mix(.5, 1.5, hash(s + 5.)) + wind * .12 * afloat;
    flat_ = smoothstep(0., .5, afloat);
    at += sway * smoothstep(0., 1.5, air) * (1. - flat_);
    at.y = max(at.y, .012);
    show = smoothstep(0., .7, age) * (1. - smoothstep(life - 2.5, life, age));
  } else if (aPetal.w < .92) {
    // A fine drift across the whole distance.
    vec3 box = vec3(44., 9., 44.);
    at = aPetal.xyz * box + wind * uTime * mix(.6, 1.3, hash(s + 5.)) - vec3(0., uTime * mix(.25, .5, hash(s + 6.)), 0.);
    at = mod(at, box) - vec3(22., 0., 30.);
    show = smoothstep(0., .6, at.y) * smoothstep(9., 7.5, at.y) * smoothstep(22., 18., abs(at.x)) * smoothstep(22., 18., abs(at.z + 8.));
    at += sway;
    size *= 1.15;
  } else {
    // Close to the eye. The mirror does not need them.
    if (cameraPosition.y < 0.) return;
    vec3 box = vec3(4.6, 3.4, 4.6);
    at = aPetal.xyz * box + wind * uTime * .8 - vec3(0., uTime * .34, 0.) + sway * .6;
    at = cameraPosition + mod(at - cameraPosition, box) - box * .5;
    if (at.y < .05) return;
    vec3 off = abs(at - cameraPosition) / box * 2.;
    show = smoothstep(1., .8, max(off.x, max(off.y, off.z))) * smoothstep(.35, .6, distance(at, cameraPosition));
    size = mix(.026, .046, hash(s + 1.));
  }
  if (show <= 0.) return;

  // Tumble in three dimensions, and lie flat once on the water.
  float a = uTime * mix(.7, 1.9, hash(s + 7.)) + s, b = uTime * mix(.4, 1.1, hash(s + 8.)) + s * 2.;
  vec3 u = vec3(cos(a), sin(a) * cos(b), sin(a) * sin(b));
  vec3 v = normalize(cross(u, vec3(sin(b), .4, cos(b))));
  vec3 fu = vec3(cos(s), 0., sin(s)), fv = vec3(-sin(s), 0., cos(s));
  u = normalize(mix(u, fu, flat_)); v = normalize(mix(v, fv, flat_));
  float far = distance(at, cameraPosition);
  // Out of focus when close. Never smaller than a pixel: dim instead.
  float blur = clamp(.020 * (1.15 / max(far, .3) - .42), 0., .05) * far;
  float least = far * .0013, drawn = max(size, least);
  vSoft = vec2(blur / drawn, show * min(1., .35 + size / least * .65) / (1. + 1.6 * blur / drawn));
  P = position.xy * (1. + vSoft.x * 1.2);
  vWorld = at + (u * P.x + v * P.y) * drawn;
  vec3 ray = normalize(at - vec3(cameraPosition.x, abs(cameraPosition.y), cameraPosition.z));
  float through = pow(max(dot(ray, vec3(-.8697, .042, -.4919)), 0.), 6.);
  float lit = .45 + .55 * abs(dot(cross(u, v), normalize(vec3(-.8, .5, -.4))));
  vTint = mix(vec3(.50,.045,.15), vec3(1.,.24,.36), lit * mix(.55, 1., hash(s + 9.))) * (1. + .9 * through);
  // Gold near the roots.
  vTint += vec3(.9,.34,.12) * exp(-length(at - vec3(${SAKURA[0]}, 0., ${SAKURA[1].toFixed(1)})) * .55 / ${S});
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`,
    fragment: `${FRAGMENT} ${ATMOSPHERE}
in vec2 P; in vec3 vWorld; flat in vec3 vTint; flat in vec2 vSoft;
void main() {
  // A cherry petal: narrow at the base, notched at the tip.
  float shape = length(vec2(P.x * (1.55 - .5 * P.y), P.y)) + .34 * smoothstep(.2, 0., abs(P.x)) * smoothstep(.45, .95, P.y);
  float soft = max(fwidth(shape), vSoft.x);
  float a = (1. - smoothstep(.86 - soft, .86 + soft * .6, shape)) * vSoft.y;
  if (a < .004) discard;
  vec3 c = vTint * (.72 + .34 * P.y + .12 * abs(P.x));
  vec3 shown = atmosphere(toDisplay(c), vWorld - cameraPosition);
  // Petals shine a little rather than stand as silhouettes against the glare.
  o = vec4(shown * a, a * (cameraPosition.y < 0. ? 1. : .9));
}`,
  }
}
