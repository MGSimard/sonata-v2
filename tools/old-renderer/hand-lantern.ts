import { AddEquation, CircleGeometry, CustomBlending, GLSL3, Group, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RawShaderMaterial, type BufferGeometry, type Texture } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { BENCH, benchCentre } from "./bench"
import { AIR, HAND_LANTERN, NIGHT } from "../../src/graphics/winter-place"

const [X, FOOT, Z, FLAME] = HAND_LANTERN
/** How far it is turned, so its tubes frame the flame both from the opening view and from the player's seat. */
const TURN = -1.31

const vertexShader = `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix, modelMatrix;
in vec3 position, normal;
out vec3 world, N;
void main() {
  world = (modelMatrix * vec4(position, 1.)).xyz;
  N = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}`

const shared = `
precision highp float;
uniform vec3 cameraPosition;
uniform float uTime;
uniform sampler2D uNoise;
in vec3 world, N;
out vec4 o;
${NIGHT} ${AIR}
const vec3 FLAME = vec3(${[X, FOOT + FLAME, Z].map(v => v.toFixed(4)).join(",")});
float flicker() { return .94 + .06 * sin(uTime * 7.1) * sin(uTime * 2.9 + 1.); }`

// Old tin under worn dark paint, and tarnished brass.
const metalShader = (brass: boolean) => `${shared}
void main() {
  vec3 n = normalize(N), v = normalize(cameraPosition - world);
  vec3 p = world - FLAME;
  float worn = texture(uNoise, vec2(atan(p.x, p.z) * .8, p.y * 6.)).r * .6 + texture(uNoise, vec2(atan(p.x, p.z) * 3., p.y * 31.)).g * .4;
  vec3 paint = ${brass ? "vec3(.40,.22,.075) * (.5 + .7 * worn)" : "mix(vec3(.030,.032,.036), vec3(.17,.15,.13), smoothstep(.56, .70, worn))"};
  vec3 night = NIGHTSKY * (.55 + .45 * n.y) + SKYGLOW * max(dot(n, KEY), 0.);
  // Its own flame, close by, then the piano's glow.
  vec3 d = FLAME - world, l = normalize(d);
  float near = max(dot(n, l), 0.) * .010 / (dot(d, d) + .0012) * flicker();
  vec3 warm = mix(EMBER, CREAM, .35);
  vec3 c = paint * (night * 1.6 + lanternLight(world, n) * .5 + warm * near * 1.5);
  c += warm * near * pow(max(dot(n, normalize(l + v)), 0.), 30.) * ${brass ? "1.1" : ".45"};
  float edge = pow(1. - max(dot(n, v), 0.), 4.);
  c += toLight(textureLod(environment, reflect(-v, n), 3.).rgb) * ${brass ? "paint * 2." : "(.06 + .5 * edge)"};
  o = vec4(atmosphere(toDisplay(c), world - cameraPosition), 1.);
}`

// Clear glass: the flame shows where the eye's line passes it.
const glassShader = `${shared}
void main() {
  vec3 ray = normalize(world - cameraPosition), n = normalize(N);
  vec3 past = world + ray * dot(FLAME - world, ray) - FLAME;
  vec2 p = vec2(dot(past, normalize(vec3(ray.z, 0., -ray.x) + 1e-5)), past.y);
  float breath = flicker(), sway = texture(uNoise, vec2(uTime * .11, .3)).r - .5;
  // A flat wick's flame: round below, drawn out to a soft tip that leans with the draught.
  float up = (p.y + .012) / (.040 * breath);
  p.x -= sway * .010 * max(up, 0.) * max(up, 0.);
  float wide = .0092 * sqrt(max(up, 0.)) * pow(max(1. - up, 0.), .62) * 1.75;
  float px = fwidth(p.x) + .0008;
  float flame = smoothstep(-px, px * 1.5, wide - abs(p.x)) * step(0., up) * step(up, 1.);
  float heart = flame * smoothstep(.0, .3, up);
  vec3 c = mix(EMBER, CREAM, .55) * flame * 3. + CREAM * heart * 7.;
  c += mix(EMBER, CREAM, .2) * (exp(-length(p) / .012) * 1.5 + exp(-length(p) / .034) * .34) * breath;
  // A little soot above, and the rounded sides catch the light.
  float facing = abs(dot(n, ray)), rim = pow(1. - facing, 3.);
  c += mix(EMBER, CREAM, .3) * rim * .55 * breath;
  c += toLight(textureLod(environment, reflect(ray, n), 1.).rgb) * (.04 + .6 * rim);
  o = vec4(toDisplay(c), clamp(.05 + rim * .35 + flame, 0., 1.));
}`

// On the ice around it: contact at the foot, then a pool of light past the tank's own shadow.
const poolShader = `${shared}
void main() {
  vec2 p = world.xz - FLAME.xz;
  float r = length(p);
  float dark = exp(-max(r - .054, 0.) / .013) * .85 + exp(-max(r - .054, 0.) / .05) * .3;
  float shaded = smoothstep(.066, .15, r);
  float pool = shaded * ${FLAME.toFixed(3)} / pow(r * r + ${(FLAME * FLAME).toFixed(5)}, 1.5) * .0021;
  // The ice is polished, so it gleams most toward the eye.
  vec3 v = normalize(cameraPosition - world), l = normalize(FLAME - world);
  pool *= .7 + 2.2 * pow(max(normalize(l + v).y, 0.), 12.);
  float on = smoothstep(.40, .25, r);
  o = vec4(toDisplay(mix(EMBER, CREAM, .25) * pool * flicker()), min(dark, .95)) * on;
}`

// The cold air glows softly around the flame. It is drawn over everything, or the ice would cut a line through it.
// So the piano's case and the bench hide it here, by how much of the space around the flame the eye can see past it.
const haloVertex = `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 cameraPosition;
in vec3 position;
out vec2 P;
flat out float seen;
${NIGHT}
void main() {
  vec3 side = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x);
  seen = 0.;
  for (int i = 0; i < 9; i++) {
    vec3 from = cameraPosition + (float(i % 3) - 1.) * .12 * side + vec3(0., float(i / 3) * .12, 0.);
    seen += pastBox(from, vec3(-.77, .58, -2.4), vec3(.77, .94, .19)) * pastBox(from, vec3(${[-BENCH.width / 2, BENCH.height - .1, benchCentre() - BENCH.depth / 2]}), vec3(${[BENCH.width / 2, BENCH.height, benchCentre() + BENCH.depth / 2]})) / 9.;
  }
  vec4 q = viewMatrix * vec4(LANTERN.xyz, 1.);
  P = position.xy * 1.5;
  q.xy += P;
  gl_Position = projectionMatrix * q;
}`
const haloShader = `
precision highp float;
uniform float uTime;
in vec2 P;
flat in float seen;
out vec4 o;
void main() {
  float r = length(P);
  float glow = .30 * exp(-r / .07) + .13 * exp(-r / .30);
  o = vec4(vec3(1., .60, .30) * glow * smoothstep(1.5, .9, r) * (.95 + .05 * sin(uTime * 7.1) * sin(uTime * 2.9 + 1.)) * seen, 0.);
}`

/** The old oil lantern the player carried out, standing on the ice by the front caster. tools/blender/hand_lantern.py models it. */
export async function handLantern(clock: { value: number }, noise: Texture, environment: { value: Texture | null }) {
  const { scene } = await new GLTFLoader().loadAsync("/winter/hand-lantern.glb")
  const shaders: Record<string, string> = { Metal: metalShader(false), Brass: metalShader(true), Glass: glassShader }
  const group = new Group()
  const add = (geometry: BufferGeometry, fragmentShader: string, clear: boolean, vertex = vertexShader) => {
    const mesh = new Mesh(geometry, new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: vertex, fragmentShader,
      uniforms: { environment, uTime: clock, uNoise: { value: noise } },
      ...clear && { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor },
    }))
    // After the glow that hangs behind the piano.
    if (clear) mesh.renderOrder = 10
    if (vertex === haloVertex) {
      mesh.frustumCulled = false
      mesh.material.depthTest = false
    }
    group.add(mesh)
  }
  add(new CircleGeometry(.4, 32).rotateX(-Math.PI / 2).translate(0, .0025, 0), poolShader, true)
  add(new PlaneGeometry(2, 2), haloShader, true, haloVertex)
  scene.traverse(part => {
    if (part instanceof Mesh) add(part.geometry, shaders[part.name]!, part.name === "Glass")
  })
  group.position.set(X, FOOT, Z)
  group.rotation.y = TURN
  return group
}
