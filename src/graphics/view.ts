import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, DirectionalLight, DoubleSide, GLSL3, Group, HemisphereLight,
  InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending,
  OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, RawShaderMaterial, RepeatWrapping, Scene, WebGLRenderer,
} from "three"
import { addAtmosphere, SUN } from "./atmosphere"
import { cherryTree } from "./cherry-tree"
import { Conductor } from "./conductor"
import { Glare } from "./glare"
import { Horizon } from "./horizon"
import { seatedMannequin } from "./mannequin"
import type { MeshSpec } from "./mesh"
import { loadPiano } from "./piano"
import type { Quality } from "./protocol"
import { Reflections } from "./reflection"
import type { SceneSpec } from "./scene"

export type Point = [number, number, number]

/** Draws a scene with Three.js. Keeps rendering inside the graphics worker. */
export class View {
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

    const noise = new DataTexture(spec.noise.data, spec.noise.size, spec.noise.size)
    noise.wrapS = noise.wrapT = RepeatWrapping
    noise.magFilter = LinearFilter
    noise.minFilter = LinearMipmapLinearFilter
    noise.generateMipmaps = true
    noise.needsUpdate = true

    // Only the player. They stand against the light: dim toward the eye, warm along the sunlit edge,
    // with the blossom above and the glowing water below.
    const key = new DirectionalLight(0xffd9d2, .6), rim = new DirectionalLight(0xff9f78, 9)
    key.position.set(0.35, 1, 0.45)
    rim.position.set(...SUN)
    this.#scene.add(key, rim, new HemisphereLight(0xc99ab8, 0xa8584e, 1.05), this.#character)

    const samples = quality === "low" ? 0 : 4
    this.#horizon = new Horizon(this.#scene, this.#shared.uTime, this.#shared.uEnergy, samples, noise)
    this.#glare = new Glare(samples)
    const { environment } = this.#horizon
    const around = { environment, clock: this.#shared.uTime, noise }
    this.conductor = new Conductor(around)
    const reflections = new Reflections(environment)
    this.#scene.add(cherryTree(around, quality), this.conductor.group)
    const instrument = loadPiano(quality, spec.presses, this.#shared.uTime, this.#shared.uEnergy, reflections).then(piano => {
      this.#scene.add(piano)
    })
    this.ready = Promise.all([instrument, this.#horizon.load(), reflections.load()]).then(() => {})
    seatedMannequin().then(({ figure, animate }) => {
      figure.traverse(part => {
        if (part instanceof Mesh) addAtmosphere(part.material, reflections)
      })
      this.#character.add(figure)
      this.#animate = animate
    }).catch(error => {
      console.error("Could not load the mannequin", error)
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
    // Keep both end keys inside the horizontal field even on a narrow screen.
    const visible = this.#visible
    this.#camera.fov = this.#firstPerson ? Math.max(50, 360 / Math.PI * Math.atan(.73 * visible / this.#aspect)) : 50
    // The camera fills the visible part; the rest continues the same picture below it.
    this.#camera.setViewOffset(this.#aspect, visible, 0, 0, this.#aspect, 1)
  }

  /** Sends a ring across the water from a note's place along the piano. */
  ripple(place: number, time: number) {
    this.#horizon.ripple(place, time)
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
