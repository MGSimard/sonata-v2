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
import type { SceneSpec } from "./scene"

export type Point = [number, number, number]

/** Draws a scene with Three.js. Keeps rendering inside the graphics worker. */
export class View {
  readonly gl: WebGL2RenderingContext
  readonly ready: Promise<void>
  /** What the music does to Infinite Horizon. */
  readonly conductor?: Conductor
  #horizon?: Horizon
  #glare?: Glare
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(50, 1, 0.05, 120)
  #shared = { uTime: { value: 0 }, uEnergy: { value: 0 }, uNoise: { value: null as DataTexture | null } }
  #aspect = 1
  #visible = 1
  #firstPerson = false
  #character = new Group()
  #animate?: (time: number, playing: number) => void
  #sunlight = 0
  #rim = new DirectionalLight(0x8895ff)
  #live = new Map<Float32Array, InstancedBufferAttribute>()

  constructor(canvas: OffscreenCanvas, spec: SceneSpec, quality: Quality, horizon = false) {
    // Infinite Horizon draws into smoothed targets of its own.
    this.#renderer = new WebGLRenderer({ canvas, antialias: quality !== "low" && !horizon, powerPreference: "high-performance" })
    this.#renderer.setClearColor(0x0d0919, 1)
    this.gl = this.#renderer.getContext() as WebGL2RenderingContext

    const noise = new DataTexture(spec.noise.data, spec.noise.size, spec.noise.size)
    noise.wrapS = noise.wrapT = RepeatWrapping
    noise.magFilter = LinearFilter
    noise.minFilter = LinearMipmapLinearFilter
    noise.generateMipmaps = true
    noise.needsUpdate = true
    this.#shared.uNoise.value = noise

    const key = new DirectionalLight(0xfff1de, 2.4)
    key.position.set(0.35, 1, 0.45)
    this.#rim.position.set(-0.5, 0.3, -1)
    const ambient = new HemisphereLight(0xe5deff, 0x997776, 1.25)
    this.#scene.add(key, this.#rim, ambient)
    this.#scene.add(this.#character)
    if (horizon) {
      const samples = quality === "low" ? 0 : 4
      this.#horizon = new Horizon(this.#scene, this.#shared.uTime, this.#shared.uEnergy, samples, noise)
      this.#glare = new Glare(samples)
      const around = { environment: this.#horizon.environment, clock: this.#shared.uTime, noise }
      this.conductor = new Conductor(around)
      this.#scene.add(cherryTree(around, quality), this.conductor.group)
      // The figure stands against the light: cool and dim toward the eye, warm along the sunlit edge.
      this.#sunlight = 9
      this.#rim.color.set(0xff9f78)
      this.#rim.position.set(...SUN)
      key.color.set(0xd4dcff)
      key.intensity = .55
      ambient.color.set(0x8f9fe8)
      ambient.groundColor.set(0x5a4f96)
      ambient.intensity = .95
    }
    const instrument = loadPiano(quality, spec.presses, this.#shared.uTime, this.#shared.uEnergy, this.#horizon?.environment).then(piano => {
      this.#scene.add(piano)
    })
    this.ready = Promise.all([instrument, this.#horizon?.load()]).then(() => {})
    seatedMannequin().then(({ figure, animate }) => {
      const environment = this.#horizon?.environment
      if (environment) figure.traverse(part => {
        if (part instanceof Mesh) addAtmosphere(part.material, environment)
      })
      this.#character.add(figure)
      this.#animate = animate
    }).catch(error => {
      console.error("Could not load the mannequin", error)
    })

    spec.meshes.forEach((mesh, order) => {
      // Infinite Horizon brings its own ground and air.
      if (!horizon || ["motes", "petals"].includes(mesh.name)) this.#add(mesh, order)
    })
  }

  resize(width: number, height: number) {
    this.#renderer.setSize(width, height, false)
    this.#horizon?.resize(width, height)
    this.#glare?.resize(width, height)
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
    this.#horizon?.ripple(place, time)
  }

  /** Sends changed instance data to the GPU with the next frame. */
  changed(data: Float32Array) {
    const attribute = this.#live.get(data)
    if (attribute) attribute.needsUpdate = true
  }

  draw(time: number, energy: number, eye: Point, target: Point, playing: number | null) {
    if (this.#firstPerson !== (playing === null)) {
      this.#firstPerson = playing === null
      this.#frameCamera()
    }
    this.#shared.uTime.value = time
    this.#shared.uEnergy.value = energy
    this.conductor?.update(time)
    this.#character.visible = playing !== null
    if (playing !== null) this.#animate?.(time, playing)
    this.#rim.intensity = this.#sunlight || 1.1 + energy * 2.5
    this.#camera.position.set(...eye)
    this.#camera.lookAt(...target)
    this.#horizon?.reflect(this.#renderer, this.#scene, this.#camera)
    if (this.#glare) this.#glare.render(this.#renderer, this.#scene, this.#camera)
    else this.#renderer.render(this.#scene, this.#camera)
  }

  #add(spec: MeshSpec, order: number) {
    const geometry = spec.instances ? new InstancedBufferGeometry() : new BufferGeometry()
    if (geometry instanceof InstancedBufferGeometry) geometry.instanceCount = spec.instances!
    geometry.setIndex(spec.index)
    for (const [name, { size, data, instanced }] of Object.entries(spec.attributes)) {
      if (instanced) {
        const attribute = this.#live.get(data) ?? new InstancedBufferAttribute(data, size)
        this.#live.set(data, attribute)
        geometry.setAttribute(name, attribute)
      } else geometry.setAttribute(name, new BufferAttribute(data, size))
    }

    const own = Object.fromEntries(Object.entries(spec.uniforms ?? {}).map(([name, value]) => [name, { value }]))
    const blended = Boolean(spec.glow || spec.blend)
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: spec.vertex,
      fragmentShader: spec.fragment,
      uniforms: { ...this.#shared, ...own, environment: { value: this.#horizon?.environment ?? null } },
      side: DoubleSide,
      blending: blended ? CustomBlending : NoBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: spec.blend ? OneMinusSrcAlphaFactor : OneFactor,
      transparent: blended,
      depthWrite: !blended,
    })

    const mesh = new Mesh(geometry, material)
    if (spec.position) mesh.position.set(...spec.position)
    mesh.frustumCulled = false
    mesh.renderOrder = order
    this.#scene.add(mesh)
  }
}
