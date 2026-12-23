import {
  AddEquation, BufferGeometry, Camera, CustomBlending, DoubleSide, Float32BufferAttribute, GLSL3, HalfFloatType, LinearMipmapLinearFilter, Mesh, Sphere,
  OneFactor, RawShaderMaterial, Scene, WebGLRenderTarget, type WebGLRenderer,
} from "three"
import { VALLEY } from "../../src/graphics/winter-place"

// The aurora at its true size. Each band is a sheet hanging along the earth's magnetic field, its lower edge about 98 km up
// and its rays reaching past 300 km. The bands run down the valley, so perspective alone gathers them into its gap.
// Everything below is in kilometres. At that distance the whole sky can be drawn on one round map, which the sky then looks up.

/** How the sky stands: each from 0 to 1. `moon` is its light, `open` how far the aurora has appeared, `active` how far it has broken from quiet arcs into folds and rays. */
export interface SkyState { moon: number; open: number; active: number }
/** A wave of brightness that notes send through the aurora: when it set out, where on the piano from 0 to 1 they lie, and its strength. */
export interface Pulse { start: number; place: number; power: number }
/** How many waves can run through it at once. */
export const PULSES = 5

/** Each band: kilometres right of the valley's line, its brightness, how far it wanders, when it appears, and a number that makes it its own. */
const BANDS = [
  [-18, 1, 1, 0, 1.7],
  [-118, .72, .8, .25, 5.1],
  [88, .62, .9, .4, 9.4],
  [205, .42, .8, .55, 13.8],
  [-245, .36, .7, .6, 21.3],
] as const

const EDGE = 1.06
/** Where a direction lies on the map. Keeps angles true, with the horizon near the rim. */
export const AURORA_GLSL = `
uniform sampler2D uAurora;
uniform float uAuroraOn;
vec3 aurora(vec3 d, float blur) {
  if (uAuroraOn < .5) return vec3(0.);
  d = normalize(vec3(d.x, max(d.y, 0.), d.z));
  vec2 at = d.xz / (1. + d.y) / ${EDGE} * .5 + .5;
  // The sharp curtains, and the faint veil around them.
  vec3 c = textureLod(uAurora, at, blur).rgb + textureLod(uAurora, at, 6.).rgb * .16;
  // Its hottest folds keep their colour instead of burning white.
  return c * 1.15 / (1. + .75 * max(c.r, max(c.g, c.b)));
}`

const vertexShader = `
precision highp float;
in vec2 position;
uniform float uTime, uActive;
uniform vec4 uBand;
uniform float uSeed;
out vec3 P;
out vec2 N;
uniform vec3 uPulse[${PULSES}];
out float along, above, bend, lift;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float noise(float x) { float i = floor(x), f = x - i; return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)) * 2. - 1.; }
// The band's line over the ground: x down the valley, y to the right. Large folds lean over themselves, as real ones do.
vec2 line(float u) {
  float t = uTime, w = uBand.z;
  vec2 p = vec2(u, uBand.x);
  p.y += w * (30. * noise(u / 190. + uSeed - t * .006) + 24. * noise(u / 420. + uSeed * 3.));
  // A river seen from its bank: each bend is as wide in the picture as the one before it.
  float far = sqrt(u * u + 90. * 90.);
  p.y += w * far * .20 * sin(4. * log(far / 100.) + uSeed * 4.1 + .15 * t * .1) * (.45 + .55 * uActive);
  float a = u / 25. + 1.6 * noise(u / 110. + uSeed * 2.) + uSeed - t * .05;
  float large = w * (4. + 11. * uActive) * (.55 + .45 * noise(u / 150. + uSeed * 5. - t * .012));
  p += vec2(.45 * sin(2. * a) * uActive, sin(a)) * large;
  float b = u / 9. + 2. * noise(u / 40. + uSeed * 7.) + t * .16;
  float small = uActive * 5.5 * smoothstep(-.5, .9, noise(u / 60. + uSeed * 9. + t * .02));
  p += vec2(.55 * sin(2. * b), sin(b)) * small;
  return p;
}
void main() {
  float k = position.x;
  float u = k > 0. ? 1250. * pow(k, 1.7) : -800. * pow(-k, 1.7);
  vec2 p = line(u), q = line(u + .25) - p, r = line(u - .25) - p;
  // How sharply the sheet turns here, per kilometre.
  bend = abs(q.x * r.y - q.y * r.x) / max(pow(length(q), 3.), 1e-4);
  // The field leans a little, so the rays meet just behind the zenith.
  above = 270. * position.y * position.y;
  p.x -= above * .10;
  const vec2 VALLEY = vec2(${VALLEY.join(",")}), RIGHT = vec2(${-VALLEY[1]}, ${VALLEY[0]});
  vec2 ground = VALLEY * p.x + RIGHT * p.y;
  vec2 run = normalize(VALLEY * q.x + RIGHT * q.y + 1e-6);
  N = vec2(-run.y, run.x);
  // The hem dips where the light is strongest. The earth curves away below it.
  float y = 98. + 5. * noise(u / 45. + uSeed) + above - dot(ground, ground) / 12742.;
  P = vec3(ground.x, y, ground.y);
  along = u;
  // Each wave comes out of the valley's far end and runs overhead. Low notes favour the bands on the left, high ones those on the right.
  lift = 0.;
  for (int i = 0; i < ${PULSES}; i++) {
    float age = uPulse[i].x, at = 1000. * exp(-.95 * age) - 90., wide = 30. + .42 * abs(at);
    float off = (u - at) / wide, beside = (uBand.x - mix(-170., 170., uPulse[i].y)) / 170.;
    lift += uPulse[i].z * exp(-off * off) * (.35 + .65 * exp(-beside * beside)) * smoothstep(0., .9, age) * smoothstep(5., 3., age);
  }
  vec3 d = normalize(P);
  gl_Position = vec4(d.xz / max(1. + d.y, .2) / ${EDGE}, 0., 1.);
}`

const fragmentShader = `
precision highp float;
in vec3 P;
in vec2 N;
in float along, above, bend, lift;
uniform float uTime, uOpen, uActive;
uniform vec4 uBand;
uniform float uSeed;
out vec4 o;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float noise(float x) { float i = floor(x), f = x - i; return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
// Oxygen's green and its slow red above it, nitrogen's pink along the hem and violet in the tallest rays.
const vec3 GREEN = vec3(.10,1.,.40), RED = vec3(1.,.07,.17), PINK = vec3(1.,.22,.58), VIOLET = vec3(.36,.18,1.);
void main() {
  vec3 d = normalize(P);
  float t = uTime, s = along + uSeed * 100.;
  // Bright patches travel along the band, and fine rays drift through them.
  float patch_ = mix(.75, .12 + 1.5 * pow(noise(s / 38. - t * .09), 1.6), .35 + .65 * uActive) * (.55 + .9 * noise(s / 170. + t * .02));
  // Rays too fine for this distance melt together.
  // Where the sheet doubles back, its normal passes through zero.
  float facing = abs(dot(N / max(length(N), 1e-4), d.xz)), width = length(P) * .0012 / max(facing, .1);
  float fine = noise(s * .95 - t * .55) * .6 + noise(s * 2.3 + t * .8) * .4;
  fine = mix(fine, .5, smoothstep(.35, 1.1, width));
  float broad = mix(noise(s * .27 - t * .22), .5, smoothstep(1.2, 4., width));
  float ray = mix(1., .40 + 2. * pow(fine * .5 + broad * .5, 2.), .2 + .7 * uActive);
  float energy = patch_ * ray * (1. + 1.2 * lift) + .18 * lift * ray;

  // How high each ray still glows.
  float reach = 10. + 20. * broad * (.3 + .7 * uActive) + 9. * patch_;
  float hem = smoothstep(0., mix(11., 5., uActive), above);
  float green = hem * exp(-above / reach);
  float violet = smoothstep(18., 85., above) * exp(-above / (reach * 2.2)) * uActive;
  // The red lasts almost two minutes, so it smears and shows no rays.
  float red = smoothstep(45., 150., above) * exp(-max(above - 120., 0.) / 70.) * (.3 + .7 * uActive);
  float pink = smoothstep(0., 2.5, above) * exp(-above * above / 60.) * uActive * uActive * smoothstep(.45, 1.5, energy);
  vec3 c = GREEN * green * energy + VIOLET * violet * energy * .15 + RED * red * .048 * (.4 + patch_) + PINK * pink * energy * 1.1;

  // A sheet seen along its length holds more light in the way, which is what draws the bright edge of every fold.
  // The sheet is under a kilometre thick, so a tight fold glows softly and only a broad one shines.
  float thick = .7 + length(P) * .0015;
  c *= .34 / sqrt(facing * facing + clamp(2. * thick * bend, .012, .5));

  // It enters from the valley's far end, and dims through the thick air near the horizon.
  float front = smoothstep(0., .35, uOpen * 1.5 - uBand.w - (1. - smoothstep(-300., 900., along)) * .45);
  float air = exp(-.11 / max(d.y, .012)) * smoothstep(0., .05, d.y);
  // The ends of the sheet and its top fade out of sight.
  c *= front * air * uBand.y * mix(vec3(1.), vec3(1.15, .9, .72), exp(-d.y * 9.)) * smoothstep(270., 200., above) * smoothstep(-780., -560., along);
  // One bad point would spread into a black square through the map's smaller copies.
  o = dot(c, c) < 1e6 ? vec4(max(c, vec3(0.)), 0.) : vec4(0.);
}`

/** Every band's sheet, drawn onto a round map of the whole sky. */
export class Aurora {
  readonly #map: WebGLRenderTarget
  readonly #scene = new Scene()
  readonly #camera = new Camera()
  readonly #shared = { uTime: { value: 0 }, uOpen: { value: 0 }, uActive: { value: 0 }, uPulse: { value: new Float32Array(PULSES * 3) } }

  constructor(size = 2048) {
    this.#map = new WebGLRenderTarget(size, size, { type: HalfFloatType, depthBuffer: false, samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
    const columns = 3200, rows = 22, position: number[] = [], index: number[] = []
    for (let i = 0; i <= columns; i++) for (let j = 0; j <= rows; j++) position.push(i / columns * 2 - 1, j / rows)
    for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
      const a = i * (rows + 1) + j, b = a + rows + 1
      index.push(a, b, a + 1, b, b + 1, a + 1)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute("position", new Float32BufferAttribute(position, 2))
    geometry.setIndex(index)
    geometry.boundingSphere = new Sphere()
    for (const [right, bright, wander, late, seed] of BANDS) {
      const mesh = new Mesh(geometry, new RawShaderMaterial({
        glslVersion: GLSL3, vertexShader, fragmentShader, side: DoubleSide, depthTest: false, depthWrite: false, transparent: true,
        blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
        uniforms: { ...this.#shared, uBand: { value: [right, bright, wander, late] }, uSeed: { value: seed } },
      }))
      mesh.frustumCulled = false
      this.#scene.add(mesh)
    }
  }

  get texture() {
    return this.#map.texture
  }

  draw(renderer: WebGLRenderer, time: number, { open, active }: SkyState, pulses: Pulse[] = []) {
    this.#shared.uTime.value = time
    this.#shared.uOpen.value = open
    this.#shared.uActive.value = active
    this.#shared.uPulse.value.fill(0)
    pulses.forEach(({ start, place, power }, i) => this.#shared.uPulse.value.set([time - start, place, power], i * 3))
    const before = renderer.getRenderTarget()
    renderer.setRenderTarget(this.#map)
    renderer.setClearColor(0, 0)
    renderer.clear()
    renderer.render(this.#scene, this.#camera)
    renderer.setRenderTarget(before)
  }
}
