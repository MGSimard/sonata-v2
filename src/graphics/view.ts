import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, DoubleSide, GLSL3,
  InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending,
  OneFactor, PerspectiveCamera, RawShaderMaterial, RepeatWrapping, Scene, WebGLRenderer,
} from "three"
import type { MeshSpec, SceneSpec } from "./scene"

export type Point = [number, number, number]

/** Draws a scene with Three.js. Nothing outside this file knows which library is used. */
export class View {
  readonly gl: WebGL2RenderingContext
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(50, 1, 0.05, 120)
  #shared = { uTime: { value: 0 }, uEnergy: { value: 0 }, uNoise: { value: null as DataTexture | null } }
  #aspect = 1
  #character: Mesh | undefined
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

  draw(time: number, energy: number, eye: Point, target: Point, showCharacter: boolean) {
    this.#shared.uTime.value = time
    this.#shared.uEnergy.value = energy
    this.#character!.visible = showCharacter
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
    if (spec.name === "character") this.#character = mesh
  }
}
