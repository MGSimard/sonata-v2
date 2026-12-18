import {
  AddEquation, CubeCamera, CustomBlending, DirectionalLight, GLSL3, OneFactor, PlaneGeometry, RawShaderMaterial, Group, HalfFloatType, HemisphereLight, LinearMipmapLinearFilter, Mesh, type Object3D, PerspectiveCamera,
  PointLight, Scene, Vector3, WebGLCubeRenderTarget, WebGLRenderTarget, WebGLRenderer,
} from "three"
import type { Moment } from "../audio/ambience"
import { addAtmosphere, type FigureLook } from "./atmosphere"
import type { GlareLook } from "./glare"
import { Glare } from "./glare"
import { loadIce } from "./ice"
import { lanterns } from "./lanterns"
import { seatedMannequin } from "./mannequin"
import { NightSky } from "./night-sky"
import { loadPiano, type PianoLook } from "./piano"
import { useBlender } from "../../tools/blender/selection"
import { pines } from "./pines"
import { rocks } from "./rocks"
import type { Quality } from "./protocol"
import { PLACE } from "./reflection"
import type { SceneSpec } from "./scene"
import { Shadows } from "./shadows"
import { snowfall } from "./snowfall"
import { snowfield } from "./snowfield"
import { fitLens, noiseTexture, type Point, type SceneView } from "./view"
import { AIR, KEY, LANTERNS, NIGHT, PIANO_GLOW } from "./winter-place"

type Uniforms = Record<string, { value: any }>
const uniformsOf = (mesh: Mesh) => (mesh.material as unknown as { uniforms: Uniforms }).uniforms

// What a polished surface sees: the clearing, photographed once from just above the strings. Returns linear light.
const SURROUNDINGS = `
uniform highp samplerCube clearing;
vec3 surroundings(vec3 from, vec3 ray, float blur) {
  float spread = log2(length(fwidth(ray)) * .5 + 1e-6);
  return toLight(textureLod(clearing, ray, max(blur * 7., spread + log2(float(textureSize(clearing, 0).x)))).rgb);
}`

/** Moonlight from above, and the lanterns and its own strings lighting it warm from close by. */
const piano = (uniforms: PianoLook["uniforms"]): PianoLook => ({
  uniforms,
  glsl: `${NIGHT} ${AIR} ${SURROUNDINGS}
const vec3 SKYLIGHT = vec3(.05,.07,.13), KEYTOP = vec3(.05,.06,.09), KEYLIGHT = vec3(.34,.42,.70);
const vec3 EDGELIGHT = vec3(.25,.32,.60), LIVELY = vec3(.05,.20,.20), HELD = vec3(1.,.70,.32);
vec3 lamps(vec3 p, vec3 n) { return lanternLight(p, n); }`,
})

const figure = (uniforms: FigureLook["uniforms"]): FigureLook => ({
  uniforms,
  glsl: `${NIGHT} ${AIR} ${SURROUNDINGS}`,
  varnish: `
{
  vec3 facing = transpose(mat3(viewMatrix)) * normal;
  float turned = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
  gl_FragColor.rgb += surroundings(cameraPosition + vFromEye, reflect(normalize(vFromEye), facing), .22) * (.032 + .45 * pow(turned, 5.));
}`,
})

// Gold around the lanterns and the moon, fading to a cold blue veil.
const GLARE: GlareLook = {
  // No single light in the sky to look into: only the lanterns and the piano glow.
  direction: KEY,
  tints: [
    [.100, .090, .078], [.130, .100, .068], [.115, .078, .045], [.075, .052, .032],
    [.040, .036, .040], [.024, .030, .046], [.016, .024, .042],
  ],
  squint: 1,
  rays: 0,
  streak: 0,
}

/** Gold light hanging in the air around the piano, drawn just behind it from wherever the eye is. */
function aura() {
  const mesh = new Mesh(new PlaneGeometry(2, 2), new RawShaderMaterial({
    glslVersion: GLSL3, transparent: true, depthWrite: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
    vertexShader: `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 cameraPosition;
in vec3 position;
out vec2 P;
out float height;
void main() {
  vec3 centre = vec3(${PIANO_GLOW[0]}, .9, ${PIANO_GLOW[2]});
  vec3 away = normalize(centre - cameraPosition);
  vec4 q = viewMatrix * vec4(centre + away * 1.4, 1.);
  q.xy += position.xy * vec2(4.6, 3.6);
  P = position.xy;
  height = (transpose(mat3(viewMatrix)) * (q.xyz - viewMatrix[3].xyz)).y;
  gl_Position = projectionMatrix * q;
}`,
    fragmentShader: `
precision highp float;
in vec2 P;
in float height;
out vec4 o;
void main() {
  vec2 p = P * vec2(1., 1.25) - vec2(0., -.15);
  float r2 = dot(p, p);
  float glow = exp(-r2 * 5.) * 1.1 + exp(-r2 * 1.4) * .26;
  // Fades out above the ground, which would otherwise cut it off in a straight line.
  glow *= smoothstep(0., .9, height);
  o = vec4(vec3(1.,.58,.30) * glow * (1. - smoothstep(.8, 1., max(abs(P.x), abs(P.y)))), 0.);
}`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 9
  return mesh
}

/** Draws the winter clearing at night. */
export class WinterView implements SceneView {
  readonly gl: WebGL2RenderingContext
  readonly ready: Promise<void>
  onMoment: (moment: Moment) => void = () => {}
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(50, 1, 0.05, 140)
  #shared = { uTime: { value: 0 }, uEnergy: { value: 0 } }
  #aspect = 1
  #visible = 1
  #firstPerson = false
  #character = new Group()
  #animate?: (time: number, playing: number) => void
  #glare: Glare
  #ground: Mesh
  #snow: Mesh
  #mirror: WebGLRenderTarget
  #mirrorCamera = new PerspectiveCamera()
  #ahead = new Vector3()

  constructor(canvas: OffscreenCanvas | HTMLCanvasElement, spec: SceneSpec, quality: Quality,
    grove?: (sky: import("three").Texture, reflect: () => void, renderer: WebGLRenderer) => Promise<Group>,
  ) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" })
    this.#renderer.setClearColor(0x050912, 1)
    this.gl = this.#renderer.getContext() as WebGL2RenderingContext
    const noise = noiseTexture(spec)
    const samples = quality === "low" ? 0 : 4

    const sky = new NightSky()
    sky.capture(this.#renderer)
    const environment = { value: sky.environment }
    this.#mirror = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType, samples, resolveDepthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
    })
    const shadows = new Shadows(quality), shadow = shadows.target.texture
    const ground = this.#ground = snowfield(noise, this.#mirror.texture, shadow, quality)
    this.#snow = snowfall(quality, this.#shared.uTime)
    const compare = import.meta.env.DEV && useBlender
    const parts = [this.#ground]
    const original = grove || compare ? null : pines(noise, quality)
    if (original) parts.splice(1, 0, original)
    for (const part of parts) uniformsOf(part).environment = environment
    this.#scene.add(sky.mesh, ...parts, this.#snow, aura(), this.#character)
    this.#glare = new Glare(samples, GLARE)

    // Only the player: the cold night sky, and warm light from the lanterns and the strings.
    const cold = new DirectionalLight(0x7d8fc0, .5)
    cold.position.set(...KEY)
    this.#scene.add(cold, new HemisphereLight(0x1c2b41, 0x384766, .45))
    for (const [x, y, z, flame] of LANTERNS) {
      const light = new PointLight(0xda8445, 3)
      light.position.set(x, y + flame, z)
      this.#scene.add(light)
    }
    const strings = new PointLight(0xf3ccab, 9)
    strings.position.set(...PIANO_GLOW)
    this.#scene.add(strings)

    // The piano and the player mirror the clearing as it stands without them.
    const clearing = new WebGLCubeRenderTarget(512, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
    const uniforms = { environment, clearing: { value: clearing.texture } }
    const capture = new CubeCamera(.1, 140, clearing)
    capture.position.set(...PLACE)
    const reflect = () => {
      const visible = this.#character.visible
      this.#character.visible = this.#snow.visible = false
      try {
        capture.update(this.#renderer, this.#scene)
      } finally {
        this.#character.visible = visible
        this.#snow.visible = true
      }
    }
    const renderer = this.#renderer
    const casting = { low: [this.#character] as Object3D[], piano: [] as Object3D[], trees: [] as Object3D[] }
    const shade = () => shadows.trace(renderer, this.#scene, ground, casting)
    this.ready = (async () => {
      const [ice, boulders, lamps] = await Promise.all([loadIce(), rocks(noise, environment, shadow), lanterns(this.#shared.uTime, noise, environment, shadow)])
      this.#scene.add(boulders, lamps)
      casting.low.push(boulders, lamps)
      if (original) casting.trees = [original]
      uniformsOf(ground).uIceRelief!.value = ice.relief
      uniformsOf(ground).uIceLayers!.value = ice.layers
      let instrument: Awaited<ReturnType<typeof loadPiano>> | undefined
      if (grove) {
        const planted = await grove(environment.value, () => {
          if (!instrument) return
          // Keep the piano out of its own environment when repainting.
          instrument.visible = false
          try { reflect() } finally { instrument.visible = true }
          shade()
        }, renderer)
        this.#scene.add(planted)
        casting.trees = [planted]
      } else if (compare) {
        const { clearing: blenderForest } = await import("../../tools/blender/clearing")
        this.#scene.add(await blenderForest(environment.value, quality))
      } else if (import.meta.env.DEV && original) {
        try {
          const { previewPlan } = await import("../../tools/blender/preview-plan")
          const plan = await previewPlan()
          let stand: Group
          if (plan?.mode === "current") {
            const { placedForest } = await import("../../tools/blender/clearing")
            stand = await placedForest(environment.value,plan.trees)
          } else {
            const { experimentalForest } = await import("../../tools/blender/lod")
            const trees = plan?.trees ?? (await import("../../tools/blender/groves")).initial().trees
            stand = (await experimentalForest(renderer,environment.value,trees,plan?.mode==="candidate")).root
          }
          this.#scene.remove(original)
          this.#scene.add(stand)
          casting.trees = [stand]
        } catch (error) {
          console.warn("Winter planting unavailable. Using the default forest.", error)
        }
      }
      reflect()
      instrument = await loadPiano(quality, spec.presses, this.#shared.uTime, this.#shared.uEnergy, piano(uniforms))
      this.#scene.add(instrument)
      casting.piano = [instrument]
      shade()
    })()
    seatedMannequin().then(({ figure: player, animate }) => {
      player.traverse(part => {
        if (part instanceof Mesh) addAtmosphere(part.material, figure(uniforms))
      })
      this.#character.add(player)
      this.#animate = animate
      // The piano may already have been traced without its player.
      if (casting.piano.length) shade()
    }).catch(error => {
      console.error("Could not load the mannequin", error)
    })
  }

  press() {}
  release() {}

  resize(width: number, height: number) {
    this.#renderer.setSize(width, height, false)
    this.#glare.resize(width, height)
    this.#mirror.setSize(width, height)
    uniformsOf(this.#ground).uScreen!.value.set(width, height)
    this.#aspect = width / height
  }

  frame(covered: number) {
    this.#visible = 1 - Math.min(covered, 0.8)
    fitLens(this.#camera, this.#aspect, this.#visible, this.#firstPerson)
  }

  draw(time: number, energy: number, eye: Point, target: Point, playing: number | null) {
    if (this.#firstPerson !== (playing === null)) {
      this.#firstPerson = playing === null
      fitLens(this.#camera, this.#aspect, this.#visible, this.#firstPerson)
    }
    this.#shared.uTime.value = time
    this.#shared.uEnergy.value = energy
    this.#character.visible = playing !== null
    if (playing !== null) this.#animate?.(time, playing)
    this.#camera.position.set(...eye)
    this.#camera.lookAt(...target)
    // The lens spans only the visible share of the canvas.
    uniformsOf(this.#snow).uPixels!.value = this.#renderer.domElement.height * this.#visible / (2 * Math.tan(this.#camera.fov * Math.PI / 360))
    this.#reflect()
    this.#glare.render(this.#renderer, this.#scene, this.#camera)
  }

  /** How high the horizon lies in the picture, from -1 to 1. The view never rolls, so it is level. */
  #horizonAt() {
    const ahead = this.#camera.getWorldDirection(this.#ahead)
    ahead.y = 0
    if (ahead.lengthSq() < 1e-6) return 1
    const { y } = ahead.normalize().multiplyScalar(100).add(this.#camera.position).project(this.#camera)
    return Math.min(1, Math.max(-1, y))
  }

  /** Draws the clearing upside down, for the ice to mirror. */
  #reflect() {
    const mirror = this.#mirrorCamera
    mirror.copy(this.#camera)
    mirror.userData.iceReflection = true
    mirror.position.y *= -1
    mirror.quaternion.x *= -1
    mirror.quaternion.z *= -1
    // Mirror the off-centre projection used when the overlay covers the bottom.
    mirror.projectionMatrix.elements[9] *= -1
    this.#ground.visible = false
    const { width, height } = this.#mirror
    const below = Math.max(0, Math.floor((.5 - this.#horizonAt() * .5 - .04) * height))
    this.#mirror.scissor.set(0, below, width, height - below)
    this.#mirror.scissorTest = true
    this.#renderer.setRenderTarget(this.#mirror)
    this.#renderer.setClearColor(0, 0)
    this.#renderer.render(this.#scene, mirror)
    this.#renderer.setRenderTarget(null)
    this.#ground.visible = true
    uniformsOf(this.#ground).uMirrorOn!.value = 1
  }
}
