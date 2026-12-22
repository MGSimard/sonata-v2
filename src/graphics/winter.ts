import {
  CubeCamera, DirectionalLight, Group, HalfFloatType, HemisphereLight, LinearMipmapLinearFilter, Mesh, type Object3D, PerspectiveCamera,
  PointLight, Scene, type Texture, Vector3, WebGLCubeRenderTarget, WebGLRenderTarget, WebGLRenderer,
} from "three"
import type { Moment } from "../audio/ambience"
import { AURORA_GLSL, Aurora, type Pulse, type SkyState } from "./aurora"
import { addAtmosphere, type FigureLook } from "./atmosphere"
import type { GlareLook } from "./glare"
import { Glare } from "./glare"
import { loadIce } from "./ice"
import { handLantern } from "./hand-lantern"
import { seatedMannequin } from "./mannequin"
import { NightSky } from "./night-sky"
import { seatedPianist } from "./pianist"
import { loadPiano, type PianoLook } from "./piano"
import { initial } from "./groves"
import { rocks } from "./rocks"
import type { Quality } from "./protocol"
import { PLACE } from "./reflection"
import type { SceneSpec } from "./scene"
import { Shadows } from "./shadows"
import { snowfall } from "./snowfall"
import { snowfield } from "./snowfield"
import { spruceForest } from "./spruces"
import { fitLens, noiseTexture, type Point, type SceneView } from "./view"
import { WinterMusic } from "./winter-music"
import { WinterBackdrop } from "./winter-backdrop"
import { AIR, KEY, LAMP, NIGHT } from "./winter-place"

type Uniforms = Record<string, { value: any }>
const uniformsOf = (mesh: Mesh) => (mesh.material as unknown as { uniforms: Uniforms }).uniforms

// What a polished surface sees: the clearing, photographed once from just above the strings. Returns linear light.
const SURROUNDINGS = `${AURORA_GLSL}
uniform highp samplerCube clearing;
vec3 surroundings(vec3 from, vec3 ray, float blur) {
  float spread = log2(length(fwidth(ray)) * .5 + 1e-6);
  float soft = max(blur * 7., spread + log2(float(textureSize(clearing, 0).x)));
  vec4 seen = textureLod(clearing, ray, soft);
  // Open sky has no alpha. The aurora moves, so it is added to the photograph there.
  vec3 c = toLight(seen.rgb) + 1.7 * aurora(ray, soft + 1.) * (1. - clamp(seen.a, 0., 1.)) * smoothstep(-.02, .06, ray.y);
  // The keys hide the ice from the fallboard above them.
  if (abs(from.x) < .73 && from.y > .70 && from.z > -.06 && from.z < .05 && ray.y < 0.) c *= smoothstep(.15, .20, from.z + ray.z * (.717 - from.y) / ray.y);
  // The hand lantern's flame is close, so it is mirrored from where it stands.
  vec3 to = LANTERN.xyz - from;
  float along = max(dot(to, ray), 0.), miss = length(to - ray * along), size = .016 + blur * .5 * along;
  c += mix(EMBER, CREAM, .5) * (3.5 * exp(-miss * miss / (size * size)) * .00026 / (size * size) + .10 * exp(-miss / .05)) * step(1e-4, along) * pastCase(from);
  return c;
}`

/** Moonlight from above, and the lantern on the ice lighting its side and its underside warm. */
const piano = (uniforms: PianoLook["uniforms"]): PianoLook => ({
  uniforms,
  glsl: `${NIGHT} ${AIR} ${SURROUNDINGS}
// As they stand under the moon. The aurora turns them with the rest of the clearing.
#define OPENSKY (NIGHTSKY / vec3(.0204,.0326,.0650))
#define MOONLIT (SKYGLOW / vec3(.1127,.1530,.2492))
#define SKYLIGHT (vec3(.05,.07,.13) * OPENSKY)
#define KEYTOP (vec3(.05,.06,.09) * OPENSKY)
#define KEYLIGHT (vec3(.34,.42,.70) * MOONLIT)
#define EDGELIGHT (vec3(.25,.32,.60) * MOONLIT)
const vec3 LIVELY = vec3(.05,.20,.20), HELD = vec3(1.,.70,.32);
// The gilded frame under the lid, under the open sky.
vec3 gilt(vec3 p) { return (NIGHTSKY + SKYGLOW * .5) * 1.6; }
vec3 plateLamp(vec3 p, vec3 ray) { return vec3(0.); }
vec3 lamps(vec3 p, vec3 n) { return lanternLight(p, n) * pastCase(p); }`,
})

const figure = (uniforms: FigureLook["uniforms"]): FigureLook => ({
  uniforms,
  glsl: `${NIGHT} ${AIR} ${SURROUNDINGS}`,
  varnish: `
{
  vec3 facing = transpose(mat3(viewMatrix)) * normal;
  float turned = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
  gl_FragColor.rgb += surroundings(cameraPosition + vFromEye, reflect(normalize(vFromEye), facing), .22) * mix(vec3(.032 + .45 * pow(turned, 5.)), diffuseColor.rgb, metalnessFactor);
}`,
})

// Gold around the lantern and the moon, fading to a cold blue veil.
const GLARE: GlareLook = {
  // No single light in the sky to look into: only the lantern glows.
  direction: KEY,
  tints: [
    [.100, .090, .078], [.130, .100, .068], [.115, .078, .045], [.075, .052, .032],
    [.040, .036, .040], [.024, .030, .046], [.016, .024, .042],
  ],
  squint: 1,
  rays: 0,
  streak: 0,
}

/** The forest of the Scene. In development, a planting applied from the Forest studio takes its place. */
async function plant(renderer: WebGLRenderer, sky: Texture): Promise<Group> {
  const plan = import.meta.env.DEV ? await (await import("../../tools/blender/preview-plan")).previewPlan() : null
  if (import.meta.env.DEV && plan?.mode === "current") {
    return (await import("../../tools/blender/clearing")).placedForest(sky, plan.trees)
  }
  if (import.meta.env.DEV && plan?.mode === "candidate") {
    const { treeline } = await import("../../tools/blender/treeline")
    return (await spruceForest(sky, plan.trees, plan.trees.length, cards => treeline(renderer, sky, cards))).root
  }
  return (await spruceForest(sky, plan?.trees ?? initial().trees)).root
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
  #backdrop?: WinterBackdrop
  #ground: Mesh
  #snow: Mesh
  #mirror: WebGLRenderTarget
  #mirrorCamera = new PerspectiveCamera()
  #ahead = new Vector3()
  #sky = new NightSky()
  #aurora?: Aurora
  #fall = { value: 0 }
  /** What the playing does to the night. */
  music = new WinterMusic()
  #calm?: boolean
  /** Holds the moon and the aurora as given, whatever is played. For the test pages. */
  night?: SkyState
  #lit = ""
  #lantern = new Group()

  constructor(canvas: OffscreenCanvas | HTMLCanvasElement, spec: SceneSpec, quality: Quality,
    grove?: (sky: Texture, reflect: () => void, renderer: WebGLRenderer) => Promise<Group>,
  ) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" })
    this.#renderer.setClearColor(0x050912, 1)
    this.gl = this.#renderer.getContext() as WebGL2RenderingContext
    const noise = noiseTexture(spec)
    const samples = quality === "low" ? 0 : 4

    const sky = this.#sky
    sky.capture(this.#renderer)
    const environment = { value: sky.environment }
    this.#mirror = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType, samples, resolveDepthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
    })
    const shadows = new Shadows(quality), shadow = shadows.target.texture
    const ground = this.#ground = snowfield(noise, this.#mirror.texture, shadow, quality)
    // The ice looks the aurora up as the sky does.
    Object.assign(uniformsOf(ground), { uAurora: sky.uniforms.uAurora, uAuroraOn: sky.uniforms.uAuroraOn })
    this.#snow = snowfall(quality, this.#fall)
    uniformsOf(ground).environment = environment
    this.#scene.add(sky.mesh, ground, this.#snow, this.#character)
    this.#glare = new Glare(samples, GLARE)

    // Only the player: the cold night sky, and warm light from the lantern.
    const cold = new DirectionalLight(0x7d8fc0, .5)
    cold.position.set(...KEY)
    const open = new HemisphereLight(0x1c2b41, 0x384766, .45)
    this.#scene.add(cold, open)
    const flame = new PointLight(0xefb27c, 2.6)
    flame.position.set(LAMP[0], LAMP[1], LAMP[2])
    this.#scene.add(flame)

    // The piano and the player mirror the clearing as it stands without them.
    const clearing = new WebGLCubeRenderTarget(512, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
    const uniforms = { environment, clearing: { value: clearing.texture }, uAurora: sky.uniforms.uAurora, uAuroraOn: sky.uniforms.uAuroraOn }
    const capture = new CubeCamera(.1, 140, clearing)
    capture.position.set(...PLACE)
    const reflect = () => {
      const visible = this.#character.visible, { uMoon, uAuroraOn } = this.#sky.uniforms
      // The moon and the aurora come and go, so the photograph holds neither.
      const now = [uMoon.value, uAuroraOn.value]
      uMoon.value = uAuroraOn.value = 0
      this.#character.visible = this.#snow.visible = this.#lantern.visible = false
      try {
        capture.update(this.#renderer, this.#scene)
      } finally {
        ;[uMoon.value, uAuroraOn.value] = now as [number, number]
        this.#character.visible = visible
        this.#snow.visible = this.#lantern.visible = true
      }
    }
    const renderer = this.#renderer
    const casting = { low: [this.#character] as Object3D[], piano: [] as Object3D[], trees: [] as Object3D[] }
    const shade = () => shadows.trace(renderer, this.#scene, ground, casting)
    this.ready = (async () => {
      let instrument: Awaited<ReturnType<typeof loadPiano>> | undefined
      const planting = grove ? grove(environment.value, () => {
        if (!instrument) return
        // Keep the piano out of its own environment when repainting.
        instrument.visible = false
        try { reflect() } finally { instrument.visible = true }
        shade()
      }, renderer) : plant(renderer, environment.value)
      const [ice, boulders, lantern, forest] = await Promise.all([
        loadIce(), rocks(noise, environment, shadow), handLantern(this.#shared.uTime, noise, environment), planting,
      ])
      this.#scene.add(boulders, lantern, forest)
      if (!grove) this.#backdrop = new WinterBackdrop(samples, [sky.mesh, boulders, forest], ground)
      casting.low.push(boulders)
      // The lantern stands too close to the piano to be in its photograph. The flame is mirrored from where it burns instead.
      this.#lantern = lantern
      casting.trees = [forest]
      uniformsOf(ground).uIceRelief!.value = ice.relief
      uniformsOf(ground).uIceLayers!.value = ice.layers
      reflect()
      instrument = await loadPiano(quality, spec.presses, this.#shared.uTime, this.#shared.uEnergy, piano(uniforms))
      this.#scene.add(instrument)
      casting.piano = [instrument]
      shade()
      // Built and drawn once now, so its first appearance doesn't stall the picture.
      this.#aurora = new Aurora(quality === "low" ? 1024 : 2048)
      this.#aurora.draw(renderer, 0, { moon: 0, open: 1, active: 1 })
    })()
    const porcelain = import.meta.env.DEV && self.name !== ""
    if (porcelain) {
      // Porcelain returns far more light than the wood did.
      cold.intensity = 1.6
      open.intensity = 1.5
      flame.intensity = 1.1
      flame.color.set(0xf3c296)
    }
    const pianist = porcelain ? seatedPianist(self.name, spec.presses) : seatedMannequin()
    pianist.then(({ figure: player, animate }) => {
      player.traverse(part => {
        if (part instanceof Mesh) addAtmosphere(part.material, figure(uniforms))
      })
      this.#character.add(player)
      this.#animate = animate
      // The piano may already have been traced without its player.
      if (casting.piano.length) {
        shade()
        this.#backdrop?.invalidate()
      }
    }).catch(error => {
      console.error("Could not load the mannequin", error)
    })
  }

  press(id: number, place: number, time: number) {
    this.music.press(id, place, time)
  }

  release(id: number, time: number) {
    this.music.release(id, time)
  }

  resize(width: number, height: number) {
    this.#backdrop?.invalidate()
    this.#renderer.setSize(width, height, false)
    this.#glare.resize(width, height)
    // Ice always samples below the first mip. Start one level smaller and
    // compensate in the ice shader to keep the same blur in screen pixels.
    this.#mirror.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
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
    this.#camera.updateMatrixWorld()
    // The lens spans only the visible share of the canvas.
    uniformsOf(this.#snow).uPixels!.value = this.#renderer.domElement.height * this.#visible / (2 * Math.tan(this.#camera.fov * Math.PI / 360))
    const night = this.music.update(time)
    const calm = !this.music.hushed && night.moon > .95
    if (calm !== this.#calm) {
      this.#calm = calm
      this.onMoment({ kind: "winter", calm })
    }
    this.#fall.value = night.fall
    const sky = this.night ?? night
    this.#lightSky(time, sky, this.night ? [] : night.pulses)
    this.#reflect()
    const drawScene = () => this.#glare.render(this.#renderer, this.#scene, this.#camera)
    if (!this.#backdrop || sky.open > 0) return drawScene()
    this.#backdrop.draw(this.#renderer, this.#scene, this.#camera, drawScene)
  }

  #lightSky(time: number, night: SkyState, pulses: Pulse[]) {
    const sky = this.#sky.uniforms, { moon, open, active } = night
    const programs = this.#renderer.info.programs as unknown as { program: WebGLProgram }[]
    // Moonlight holds still, so it only needs setting again for a new material.
    const lit = open > 0 ? "" : `${moon} ${programs.length}`
    if (lit && lit === this.#lit) return
    this.#backdrop?.invalidate()
    this.#lit = lit
    if (open > 0) this.#aurora!.draw(this.#renderer, time, night, pulses)
    sky.uMoon.value = moon
    sky.uAuroraOn.value = open > 0 ? 1 : 0
    uniformsOf(this.#ground).uAwake!.value = open
    sky.uAurora.value = this.#aurora?.texture ?? null
    this.#sky.capture(this.#renderer)
    // Everything in the clearing shares two cold lights. Moonlight gives way to the aurora's, which comes from the whole sky.
    const glow = open * (.25 + .75 * active) * (.92 + .08 * Math.sin(time * .7) * Math.sin(time * .31))
    const shift = (base: number[], lit: number[], aurora: number[]) => base.map((v, i) => lit[i]! * moon + v * .22 + aurora[i]! * glow - v)
    const key = shift([.035, .050, .110], [.105, .142, .225], [.010, .046, .034]), all = shift([.020, .030, .068], [.016, .026, .050], [.010, .046, .034])
    const gl = this.gl
    for (const { program } of programs) {
      for (const [name, value] of [["uMoonShift", key], ["uSkyShift", all]] as const) {
        const at = gl.getUniformLocation(program, name)
        if (!at) continue
        gl.useProgram(program)
        gl.uniform3fv(at, value)
      }
    }
    this.#renderer.resetState()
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
