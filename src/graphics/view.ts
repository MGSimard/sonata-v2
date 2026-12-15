import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, DirectionalLight, DoubleSide, GLSL3, Group, HemisphereLight,
  InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending,
  OneFactor, PerspectiveCamera, RawShaderMaterial, RepeatWrapping, Scene, WebGLRenderer,
} from "three"
import { seatedMannequin } from "./mannequin"
import type { MeshSpec, SceneSpec } from "./scene"

export type Point = [number, number, number]

/** Draws a scene with Three.js. Keeps rendering inside the graphics worker. */
export class View {
  readonly gl: WebGL2RenderingContext
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(50, 1, 0.05, 120)
  #shared = { uTime: { value: 0 }, uEnergy: { value: 0 }, uNoise: { value: null as DataTexture | null } }
  #aspect = 1
  #character = new Group()
  #animate?: (time: number, playing: number) => void
  #rim = new DirectionalLight(0x8895ff)
  #live = new Map<Float32Array, InstancedBufferAttribute>()

  constructor(canvas: OffscreenCanvas, spec: SceneSpec, { antialias }: { antialias: boolean }) {
    this.#renderer = new WebGLRenderer({ canvas, antialias, powerPreference: "high-performance" })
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
    this.#scene.add(key, this.#rim, new HemisphereLight(0xe5deff, 0x997776, 1.25))
    this.#scene.add(this.#character)
    seatedMannequin().then(({ figure, animate }) => {
      this.#character.add(figure)
      this.#animate = animate
    }).catch(error => {
      console.error("Could not load the mannequin", error)
    })

    spec.meshes.forEach((mesh, order) => this.#add(mesh, order))
  }

  resize(width: number, height: number) {
    this.#renderer.setSize(width, height, false)
    this.#aspect = width / height
  }

  /** Composes the picture for the part that is visible when the bottom share of it is covered. */
  frame(covered: number) {
    const visible = 1 - Math.min(covered, 0.8)
    // The camera fills the visible part; the rest continues the same picture below it.
    this.#camera.setViewOffset(this.#aspect, visible, 0, 0, this.#aspect, 1)
  }

  /** Sends changed instance data to the GPU with the next frame. */
  changed(data: Float32Array) {
    this.#live.get(data)!.needsUpdate = true
  }

  draw(time: number, energy: number, eye: Point, target: Point, playing: number | null) {
    this.#shared.uTime.value = time
    this.#shared.uEnergy.value = energy
    this.#character.visible = playing !== null
    if (playing !== null) this.#animate?.(time, playing)
    this.#rim.intensity = 1.1 + energy * 2.5
    this.#camera.position.set(...eye)
    this.#camera.lookAt(...target)
    this.#renderer.render(this.#scene, this.#camera)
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
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: spec.vertex,
      fragmentShader: spec.fragment,
      uniforms: { ...this.#shared, ...own },
      side: DoubleSide,
      blending: spec.glow ? CustomBlending : NoBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
      transparent: Boolean(spec.glow),
      depthWrite: !spec.glow,
    })

    const mesh = new Mesh(geometry, material)
    if (spec.position) mesh.position.set(...spec.position)
    mesh.frustumCulled = false
    mesh.renderOrder = order
    this.#scene.add(mesh)
  }
}
