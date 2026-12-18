import {
  CubeCamera, GLSL3, HalfFloatType, LinearMipmapLinearFilter, Mesh, PlaneGeometry, RawShaderMaterial, Scene,
  WebGLCubeRenderTarget, type WebGLRenderer,
} from "three"
import { NIGHT } from "./winter-place"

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
${NIGHT}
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
void main() {
  vec3 d = normalize(ray);
  // The sheet's night: #1c2b41 at the horizon, deepening to #0e1724 overhead.
  vec3 c = mix(vec3(.0116,.0242,.0513), vec3(.0045,.0085,.0175), smoothstep(-.02, .45, d.y));
  c += stars(d) * smoothstep(.0, .2, d.y);
  // Alpha 0 tells the glare pass this is sky, not an object.
  color = vec4(toDisplay(c), 0.);
}`

/** The night sky over the clearing: stars above a soft blue horizon. `environment` holds it alone, for haze and reflections. */
export class NightSky {
  readonly mesh: Mesh
  readonly #captured: WebGLCubeRenderTarget

  constructor() {
    const material = new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader, fragmentShader, depthWrite: false,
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
    const alone = new Scene()
    const sky = new Mesh(this.mesh.geometry, this.mesh.material)
    sky.frustumCulled = false
    alone.add(sky)
    new CubeCamera(.1, 10, this.#captured).update(renderer, alone)
  }
}
