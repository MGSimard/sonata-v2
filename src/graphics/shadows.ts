import {
  AddEquation, type Camera, CustomBlending, DepthTexture, DoubleSide, FloatType, GLSL3, HalfFloatType, LinearMipmapLinearFilter, Matrix4, Mesh, type Object3D,
  OneFactor, OrthographicCamera, PerspectiveCamera, RawShaderMaterial, Scene, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from "three"
import type { Quality } from "./protocol"
import { KEY, LIGHTS } from "./winter-place"

// Nothing that casts a shadow in the clearing moves, so its shadows are traced once from the real models onto a map
// of the ground. Red holds the warm light each spot loses, green the warm light it would have, blue the moonlight it loses,
// alpha the open sky it loses.

/** Metres of ground the map covers, centred on the piano. */
const SPAN = 36
const FACES: [Vector3, Vector3][] = [
  [new Vector3(1, 0, 0), new Vector3(0, 1, 0)], [new Vector3(-1, 0, 0), new Vector3(0, 1, 0)],
  [new Vector3(0, 0, 1), new Vector3(0, 1, 0)], [new Vector3(0, 0, -1), new Vector3(0, 1, 0)],
  [new Vector3(0, -1, 0), new Vector3(0, 0, 1)],
]
/** Starts outside a lantern's own glass and tray, so only its post and what stands around it cast shadows. */
const NEAR = .24, FAR = 30

export const SHADOW_GLSL = `
uniform sampler2D uShadow;
// How much of the light reaches the ground here: the lamps', the moon's and the open sky's.
vec3 unshaded(vec2 p) {
  vec4 s = texture(uShadow, p / ${SPAN.toFixed(1)} + .5);
  float inside = smoothstep(.5, .46, max(abs(p.x), abs(p.y)) / ${SPAN.toFixed(1)});
  float sky = 1. - .95 * inside * s.a;
  return vec3((1. - .92 * inside * clamp(s.r / max(s.g, 1e-4), 0., 1.)) * mix(.6, 1., sky), 1. - .9 * inside * s.b, sky);
}`

const vertexShader = `
precision highp float;
in vec3 position;
out vec3 world;
void main() {
  world = position;
  gl_Position = vec4(position.xz / ${SPAN.toFixed(1)} * 2., 0., 1.);
}`

const taps = `
vec2 tap(int i, int count) {
  float a = float(i) * 2.39996;
  return vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / float(count));
}`

const lampShader = `
precision highp float;
uniform highp sampler2D uDepth;
uniform mat4 uFaces[5];
uniform vec4 uLamp;
in vec3 world;
out vec4 o;
${taps}
// Distance along the face's axis, to this point and to whatever stands before it.
vec2 look(vec3 d) {
  vec3 a = abs(d);
  int f = a.x >= a.z ? (d.x > 0. ? 0 : 1) : (d.z > 0. ? 2 : 3);
  if (-d.y > max(a.x, a.z)) f = 4;
  vec4 q = uFaces[f] * vec4(uLamp.xyz + d, 1.);
  vec2 uv = clamp(q.xy / q.w * .5 + .5, .001, .999);
  float depth = texture(uDepth, (uv + vec2(f % 3, f / 3)) / vec2(3., 2.)).r * 2. - 1.;
  return vec2(q.w, 2. * ${NEAR} * ${FAR.toFixed(1)} / (${(FAR + NEAR).toFixed(2)} - depth * ${(FAR - NEAR).toFixed(2)}));
}
void main() {
  vec3 d = world - uLamp.xyz;
  float r = length(d);
  float light = uLamp.w * max(-d.y, 0.) / r / (r * r + .25);
  if (r > 14. || light < 1e-5) discard;
  vec3 side = normalize(cross(d, vec3(0., 1., 0.)) + 1e-5), up = normalize(cross(side, d));
  // Find what stands between, then blur by how far behind it this spot lies.
  float reach = min(.05 + r * .07, .5), before = 0., found = 0.;
  for (int i = 0; i < 24; i++) {
    vec2 t = tap(i, 24) * reach, z = look(d + side * t.x + up * t.y);
    if (z.y < z.x - .02) { before += z.y / z.x; found++; }
  }
  float lost = 0.;
  if (found > 0.) {
    float near = before / found, soft = clamp(.085 * (1. - near) / near, .012, reach);
    for (int i = 0; i < 48; i++) {
      vec2 t = tap(i, 48) * soft, z = look(d + side * t.x + up * t.y);
      lost += step(z.y, z.x - .02) / 48.;
    }
  }
  // Far shadows dissolve, and a post leaves none at its own foot.
  lost *= smoothstep(14., 8., r) * smoothstep(.08, .45, length(d.xz));
  o = vec4(light * lost, light, 0., 0.);
}`

const farShader = `
precision highp float;
uniform highp sampler2D uDepth;
uniform mat4 uFaces[1];
uniform float uLong, uHaze;
uniform vec4 uInto;
in vec3 world;
out vec4 o;
${taps}
void main() {
  vec3 p = (uFaces[0] * vec4(world, 1.)).xyz * .5 + .5;
  float before = 0., found = 0., lost = 0.;
  for (int i = 0; i < 32; i++) {
    float z = texture(uDepth, p.xy + tap(i, 32) * min(.022, uHaze * .05)).r;
    if (z < p.z - .0006) { before += z; found++; }
  }
  if (found > 0.) {
    // Crisp at a stone's foot, dissolving under the tall trees.
    float soft = clamp((p.z - before / found) * uLong * uHaze, .02, .8) / ${SPAN.toFixed(1)};
    for (int i = 0; i < 64; i++) lost += step(texture(uDepth, p.xy + tap(i, 64) * soft).r, p.z - .0006) / 64.;
  }
  o = uInto * lost;
}`

export class Shadows {
  readonly target: WebGLRenderTarget
  #size: number

  constructor(quality: Quality) {
    this.#size = { low: 1024, medium: 1536, high: 2048 }[quality]
    this.target = new WebGLRenderTarget(this.#size, this.#size, {
      type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
    })
    this.target.texture.anisotropy = 4
  }

  /** Traces everything again. `low` stands on the ground, `piano` glows from inside and so never shades its own light, `trees` only stop the moon. */
  trace(renderer: WebGLRenderer, scene: Scene, ground: Mesh, { low, piano, trees }: Record<"low" | "piano" | "trees", Object3D[]>) {
    const shown = scene.children.map(child => [child, child.visible] as const)
    const only = (parts: Object3D[]) => { for (const [child] of shown) child.visible = parts.includes(child) || "isLight" in child }
    const { autoClear } = renderer
    const depthMap = (width: number, height: number) => {
      const depthTexture = new DepthTexture(width, height, FloatType)
      return new WebGLRenderTarget(width, height, { depthTexture })
    }
    const stamp = (fragmentShader: string, uniforms: Record<string, { value: unknown }>) => {
      const material = new RawShaderMaterial({
        glslVersion: GLSL3, vertexShader, fragmentShader, uniforms, side: DoubleSide, depthTest: false, depthWrite: false,
        transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
      })
      const mesh = new Mesh(ground.geometry, material)
      mesh.frustumCulled = false
      const plan = new Scene()
      plan.add(mesh)
      renderer.autoClear = false
      renderer.setRenderTarget(this.target)
      renderer.render(plan, eye)
      material.dispose()
    }
    const eye: Camera = new PerspectiveCamera()
    const matrix = (camera: Camera) => new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const tile = 1024, lampDepth = depthMap(tile * 3, tile * 2), farDepth = depthMap(this.#size, this.#size)
    try {
      renderer.setRenderTarget(this.target)
      renderer.setClearColor(0, 0)
      renderer.clear()
      for (const [x, y, z, strength] of LIGHTS) {
        only(strength === LIGHTS.at(-1)![3] ? low : [...low, ...piano])
        const at = new Vector3(x, y, z)
        renderer.autoClear = true
        const faces = FACES.map(([ahead, up], f) => {
          const camera = new PerspectiveCamera(90, 1, NEAR, FAR)
          camera.position.copy(at)
          camera.up.copy(up)
          camera.lookAt(at.clone().add(ahead))
          camera.updateMatrixWorld()
          lampDepth.viewport.set(f % 3 * tile, Math.floor(f / 3) * tile, tile, tile)
          lampDepth.scissor.copy(lampDepth.viewport)
          lampDepth.scissorTest = true
          renderer.setRenderTarget(lampDepth)
          renderer.render(scene, camera)
          return matrix(camera)
        })
        stamp(lampShader, { uDepth: { value: lampDepth.depthTexture }, uFaces: { value: faces }, uLamp: { value: [x, y, z, strength] } })
      }
      const long = 110, half = SPAN / 2 * 1.05
      const far = (from: Vector3, uHaze: number, into: number[]) => {
        const sun = new OrthographicCamera(-half, half, half, -half, 1, long + 1)
        sun.position.copy(from).setLength(60)
        sun.lookAt(0, 0, 0)
        sun.updateMatrixWorld()
        renderer.autoClear = true
        renderer.setRenderTarget(farDepth)
        renderer.render(scene, sun)
        stamp(farShader, {
          uDepth: { value: farDepth.depthTexture }, uFaces: { value: [matrix(sun)] }, uLong: { value: long }, uHaze: { value: uHaze }, uInto: { value: into },
        })
      }
      only([...low, ...piano, ...trees])
      // A hazy moon.
      far(new Vector3(...KEY), .07, [0, 0, 1, 0])
      // The open sky, from all around. The forest shades the whole clearing alike, so it is left out.
      only([...low, ...piano])
      for (let k = 0; k < 8; k++) {
        const around = (k * 45 + 20) * Math.PI / 180, high = (k % 2 ? 62 : 32) * Math.PI / 180
        far(new Vector3(Math.cos(around) * Math.cos(high), Math.sin(high), Math.sin(around) * Math.cos(high)), .4, [0, 0, 0, 1 / 8])
      }
    } finally {
      for (const [child, visible] of shown) child.visible = visible
      renderer.autoClear = autoClear
      renderer.setRenderTarget(null)
      lampDepth.dispose()
      farDepth.dispose()
    }
  }
}
