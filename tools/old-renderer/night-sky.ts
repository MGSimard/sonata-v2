import {
  CubeCamera, GLSL3, HalfFloatType, LinearMipmapLinearFilter, Mesh, PlaneGeometry, RawShaderMaterial, Scene, type Texture,
  WebGLCubeRenderTarget, type WebGLRenderer,
} from "three"
import { AURORA_GLSL } from "./aurora"
import { NIGHT } from "../../src/graphics/winter-place"

const vertexShader = `
precision highp float;
uniform mat4 projectionMatrix, viewMatrix;
in vec3 position;
out vec3 ray;
void main() {
  gl_Position = vec4(position.xy, 1., 1.);
  ray = transpose(mat3(viewMatrix)) * (inverse(projectionMatrix) * gl_Position).xyz;
}`

// The treetops define the skyline. Keep the same open sky in the reflection capture.
const fragmentShader = `
precision highp float;
in vec3 ray;
out vec4 color;
${NIGHT} ${AURORA_GLSL}
uniform float uMoon;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 stars(vec3 d) {
  vec3 c = vec3(0.);
  vec2 uv = d.xz / (d.y + .35);
  for (int k = 0; k < 3; k++) {
    float size = 34. + float(k) * 38.; vec2 g = uv * size, id = floor(g); float h = hash(id + float(k) * 17.);
    vec2 o = vec2(hash(id + 3.1), hash(id + 7.7)) * .7 + .15; float l = length(fract(g) - o);
    float px = fwidth(g.x) + fwidth(g.y), w = max(.030 + .035 * h * h * h, px * .42);
    c += step(.94, h) * exp(-l * l / (w * w)) * mix(vec3(.65,.78,1.), vec3(1.,.90,.80), hash(id + 9.)) * (.12 + 2.2 * pow(hash(id + 5.), 6.)) * min(1., .16 / px);
  }
  return c;
}
float value(vec2 p) {
  vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
// The moon, and the pale ring it lights in the thin winter haze.
vec3 moonlit(vec3 d) {
  float off = acos(clamp(dot(d, KEY), -1., 1.)), size = .019;
  vec3 side = normalize(cross(KEY, vec3(0., 1., 0.))), up = cross(side, KEY);
  vec2 p = vec2(dot(d, side), dot(d, up)) / size;
  float seas = smoothstep(.38, .68, value(p * 1.7 + 4.) * .65 + value(p * 4.1) * .35);
  float edge = fwidth(off);
  vec3 disc = vec3(.92,.95,1.) * mix(1., .5, seas) * .95 * smoothstep(size + edge, size - edge, off);
  // A thin cloud drifts across as its light goes, glowing where the moon still shines through.
  float gone = 1. - uMoon;
  vec2 q = p * vec2(.16, .34) + vec2(gone * 2.6, 0.);
  float wisps = value(q) * .55 + value(q * 2.3 + 3.) * .28 + value(q * 5.1 + 8.) * .17;
  float cloud = smoothstep(1.02, .35, wisps + 1.25 * (1. - gone) - .45) * smoothstep(0., .12, gone);
  float through = exp(-cloud * 4.5), last = smoothstep(0., .3, uMoon);
  vec3 haze = vec3(.30,.42,.70) * (.16 * exp(-off * 16.) + .055 * exp(-off * 3.2)) * uMoon;
  return disc * through * last + haze + vec3(.34,.40,.54) * cloud * (1.15 - wisps) * .34 * exp(-off * 11.) * last;
}
void main() {
  vec3 d = normalize(ray);
  // The sheet's night: #1c2b41 at the horizon, deepening to #0e1724 overhead.
  vec3 c = mix(vec3(.0116,.0242,.0513), vec3(.0045,.0085,.0175), smoothstep(-.02, .45, d.y));
  c += stars(d) * smoothstep(.0, .2, d.y);
  if (uMoon > 0.) c += moonlit(d);
  c += aurora(d, 0.);
  // Alpha 0 tells the glare pass this is sky, not an object.
  color = vec4(toDisplay(c), 0.);
}`

/** The night sky over the clearing: stars above a soft blue horizon. `environment` holds it alone, for haze and reflections. */
export class NightSky {
  readonly mesh: Mesh
  readonly uniforms = { uMoon: { value: 0 }, uAuroraOn: { value: 0 }, uAurora: { value: null as Texture | null } }
  #camera?: CubeCamera
  #alone = new Scene()
  readonly #captured: WebGLCubeRenderTarget

  constructor() {
    const material = new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader, fragmentShader, depthWrite: false, uniforms: this.uniforms,
    })
    this.mesh = new Mesh(new PlaneGeometry(2, 2), material)
    this.mesh.frustumCulled = false
    // After everything solid, so it only fills what they leave open.
    this.mesh.renderOrder = 3
    this.#captured = new WebGLCubeRenderTarget(256, {
      type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
    })
  }

  get environment() {
    return this.#captured.texture
  }

  /** Draws the sky alone into `environment`. */
  capture(renderer: WebGLRenderer) {
    if (!this.#camera) {
      const sky = new Mesh(this.mesh.geometry, this.mesh.material)
      sky.frustumCulled = false
      this.#alone.add(sky)
      this.#camera = new CubeCamera(.1, 10, this.#captured)
    }
    this.#camera.update(renderer, this.#alone)
  }
}
