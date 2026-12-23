import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, DirectionalLight, DoubleSide, GLSL3, Group, HemisphereLight,
  InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending,
  HalfFloatType, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, RawShaderMaterial, RepeatWrapping, Scene, WebGLRenderer, WebGLRenderTarget,
} from "three"
import type { Moment } from "../../src/audio/ambience"
import { addAtmosphere, horizonFigure, SUN } from "./atmosphere"
import { cherryTree } from "./cherry-tree"
import { Conductor } from "./conductor"
import { Glare } from "./glare"
import { Horizon } from "./horizon"
import { seatedPianist } from "./pianist"
import type { MeshSpec } from "./mesh"
import { horizonPiano, loadPiano } from "./piano"
import type { Quality } from "../../src/graphics/protocol"
import { Reflections } from "./reflection"
import type { SceneSpec } from "./scene"

export type Point = [number, number, number]

/** What the worker needs from any Scene it draws. */
export interface SceneView {
  readonly gl: WebGL2RenderingContext
  readonly ready: Promise<void>
  /** Something the ambient sound should answer. */
  onMoment: (moment: Moment) => void
  /** A key went down. `place` runs from 0 at the lowest note to 1 at the highest. */
  press(id: number, place: number, time: number): void
  release(id: number, time: number): void
  resize(width: number, height: number): void
  frame(covered: number): void
  draw(time: number, energy: number, eye: Point, target: Point, playing: number | null): void
}

/** The Scene's seamless noise, ready for shaders. */
export function noiseTexture(spec: SceneSpec) {
  const noise = new DataTexture(spec.noise.data, spec.noise.size, spec.noise.size)
  noise.wrapS = noise.wrapT = RepeatWrapping
  noise.magFilter = LinearFilter
  noise.minFilter = LinearMipmapLinearFilter
  noise.generateMipmaps = true
  noise.needsUpdate = true
  return noise
}

/** Fits the lens to the part of the picture the overlay piano leaves visible. */
export function fitLens(camera: PerspectiveCamera, aspect: number, visible: number, firstPerson: boolean) {
  // First person spans 65° over the whole canvas, so hiding the overlay piano uncovers more without zooming in.
  // A narrow screen widens further, toward the end keys.
  camera.fov = firstPerson ? Math.max(50, 360 / Math.PI * Math.atan(visible * Math.max(.637, .73 / aspect))) : 50
  // The camera fills the visible part; the rest continues the same picture below it.
  camera.setViewOffset(aspect, visible, 0, 0, aspect, 1)
}

/** Draws Infinite Horizon with Three.js. Keeps rendering inside the graphics worker. */
export class View implements SceneView {
  readonly gl: WebGL2RenderingContext
  readonly ready: Promise<void>
  /** What the music does to Infinite Horizon. */
  readonly conductor: Conductor
  #horizon: Horizon
  #glare: Glare
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(50, 1, 0.05, 120)
  #shared = { uTime: { value: 0 }, uEnergy: { value: 0 } }
  #aspect = 1
  #visible = 1
  #firstPerson = false
  #character = new Group()
  #animate?: (time: number, playing: number) => void

  constructor(canvas: OffscreenCanvas, spec: SceneSpec, quality: Quality) {
    // Edges are smoothed in the glare's own targets.
    this.#renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" })
    this.#renderer.setClearColor(0x17142d, 1)
    this.gl = this.#renderer.getContext() as WebGL2RenderingContext

    const noise = noiseTexture(spec)

    // Only the player. They stand against the light: dim toward the eye, warm along the sunlit edge,
    // with the blossom above and the glowing water below.
    const key = new DirectionalLight(0xdfe0ff, .55), rim = new DirectionalLight(0xffa684, 4)
    key.position.set(0.35, 1, 0.45)
    rim.position.set(...SUN)
    this.#scene.add(key, rim, new HemisphereLight(0xb3b2e6, 0xa06a86, .85), this.#character)

    const samples = quality === "low" ? 0 : 4
    this.#horizon = new Horizon(this.#scene, this.#shared.uTime, this.#shared.uEnergy, samples, noise)
    this.#glare = new Glare(samples)
    const { environment } = this.#horizon
    const around = { environment, clock: this.#shared.uTime, noise }
    this.conductor = new Conductor(around)
    const reflections = new Reflections(environment)
    this.#scene.add(cherryTree(around, quality), this.conductor.group)
    const instrument = loadPiano(quality, spec.presses, this.#shared.uTime, this.#shared.uEnergy, horizonPiano(reflections)).then(piano => {
      this.#scene.add(piano)
    })
    this.ready = Promise.all([instrument, this.#horizon.load(), reflections.load()]).then(() => {
      // Firefox defers work until the first draw even after compileAsync. Draw one
      // instance of each effect offscreen before the first update sets the real counts.
      const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples })
      this.conductor.group.traverse(part => {
        if (part instanceof Mesh && part.geometry.instanceCount === 0) part.geometry.instanceCount = 1
      })
      this.#renderer.setRenderTarget(target)
      this.#renderer.render(this.conductor.group, this.#camera)
      this.#renderer.setRenderTarget(null)
      target.dispose()
    })
    seatedPianist(spec.presses).then(({ figure, animate }) => {
      figure.traverse(part => {
        if (part instanceof Mesh) addAtmosphere(part.material, horizonFigure(reflections))
      })
      this.#character.add(figure)
      this.#animate = animate
    }).catch(error => {
      console.error("Could not load the pianist", error)
    })

    // After the tree and the water.
    spec.meshes.forEach((mesh, i) => this.#add(mesh, 5 + i))
  }

  resize(width: number, height: number) {
    this.#renderer.setSize(width, height, false)
    this.#horizon.resize(width, height)
    this.#glare.resize(width, height)
    this.#aspect = width / height
  }

  /** Composes the picture for the part that is visible when the bottom share of it is covered. */
  frame(covered: number) {
    this.#visible = 1 - Math.min(covered, 0.8)
    this.#frameCamera()
  }

  #frameCamera() {
    fitLens(this.#camera, this.#aspect, this.#visible, this.#firstPerson)
  }

  set onMoment(listener: (moment: Moment) => void) {
    this.conductor.onMoment = listener
  }

  /** Sends a ring across the water from a note's place along the piano, and hands the note to the conductor. */
  press(id: number, place: number, time: number) {
    this.#horizon.ripple(place, time)
    this.conductor.press(id, place, time)
  }

  release(id: number, time: number) {
    this.conductor.release(id, time)
  }

  draw(time: number, energy: number, eye: Point, target: Point, playing: number | null) {
    if (this.#firstPerson !== (playing === null)) {
      this.#firstPerson = playing === null
      this.#frameCamera()
    }
    this.#shared.uTime.value = time
    this.#shared.uEnergy.value = energy
    this.conductor.update(time)
    this.#character.visible = playing !== null
    if (playing !== null) this.#animate?.(time, playing)
    this.#camera.position.set(...eye)
    this.#camera.lookAt(...target)
    this.#horizon.reflect(this.#renderer, this.#scene, this.#camera)
    this.#glare.render(this.#renderer, this.#scene, this.#camera)
  }

  #add(spec: MeshSpec, order: number) {
    const geometry = spec.instances ? new InstancedBufferGeometry() : new BufferGeometry()
    if (geometry instanceof InstancedBufferGeometry) geometry.instanceCount = spec.instances!
    geometry.setIndex(spec.index)
    for (const [name, { size, data, instanced }] of Object.entries(spec.attributes)) {
      geometry.setAttribute(name, new (instanced ? InstancedBufferAttribute : BufferAttribute)(data, size))
    }

    const blended = Boolean(spec.glow || spec.blend)
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: spec.vertex,
      fragmentShader: spec.fragment,
      uniforms: { ...this.#shared, environment: { value: this.#horizon.environment } },
      side: DoubleSide,
      blending: blended ? CustomBlending : NoBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: spec.blend ? OneMinusSrcAlphaFactor : OneFactor,
      transparent: blended,
      depthWrite: !blended,
    })

    const mesh = new Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = order
    this.#scene.add(mesh)
  }
}
