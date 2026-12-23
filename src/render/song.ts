// What the music sets loose. The app's own conductor decides it, so both engines get the same from the same notes.
import { CubeTexture, Texture, type BufferAttribute, type DataTexture, type InstancedBufferGeometry, type InterleavedBufferAttribute, type Mesh, type ShaderMaterial } from "three"
import { Conductor } from "../graphics/conductor"
import { MUSIC } from "../graphics/music"
import { COPY_DST, INDEX, STORAGE, UNIFORM, VERTEX, type Gpu } from "./gpu"

type Shape = Mesh<InstancedBufferGeometry, ShaderMaterial>
/** Numbers per spark, and how many places at the front belong to sparks that ride along with something. */
const SPARK = 20, RIDERS = 200

/** One kind of cloth or creature: a shape that never changes, and a few numbers for each one alive. */
export class Kind {
  alive = 0
  readonly numbers: Float32Array<ArrayBuffer>
  readonly shape: GPUBuffer
  readonly index: GPUBuffer
  readonly indices: number
  readonly each: GPUBuffer
  /** How long a body is behind its nose, and how far its fins reach, in lengths of its own. */
  readonly reach: readonly [number, number]
  readonly #mesh: Shape
  readonly #streams: BufferAttribute[]

  constructor({ buffer }: Gpu, mesh: Shape, corners: Record<string, number>, streams: string[]) {
    const { geometry } = mesh, wide = Object.values(corners).reduce((a, b) => a + b), position = geometry.getAttribute("position")
    const all = new Float32Array(position.count * wide)
    let offset = 0, long = 0, across = 0
    for (const [name, size] of Object.entries(corners)) {
      const attribute = geometry.getAttribute(name)
      for (let i = 0; i < position.count; i++) for (let k = 0; k < size; k++) all[i * wide + offset + k] = attribute.array[i * attribute.itemSize + k]!
      offset += size
    }
    for (let i = 0; i < position.count; i++) {
      long = Math.max(long, Math.abs(position.getX(i)))
      across = Math.max(across, Math.hypot(position.getY(i), position.getZ(i)))
    }
    this.#mesh = mesh
    this.#streams = streams.map(name => geometry.getAttribute(name) as BufferAttribute)
    this.numbers = new Float32Array(this.#streams[0]!.count * 16)
    this.reach = [long, across + .3]
    this.shape = buffer(all, VERTEX)
    this.index = buffer(new Uint32Array(geometry.index!.array), INDEX)
    this.indices = geometry.index!.count
    this.each = buffer(this.numbers, VERTEX)
  }

  update(queue: GPUQueue) {
    this.alive = this.#mesh.visible ? this.#mesh.geometry.instanceCount : 0
    if (!this.alive) return
    for (let i = 0; i < this.alive; i++) this.#streams.forEach(({ array, itemSize }, k) => {
      for (let n = 0; n < itemSize; n++) this.numbers[i * 16 + k * 4 + n] = array[i * itemSize + n]!
    })
    queue.writeBuffer(this.each, 0, this.numbers, 0, this.alive * 16)
  }
}

export class Song {
  readonly conductor = new Conductor({ environment: new CubeTexture(), clock: { value: 0 }, noise: new Texture() })
  readonly kinds: Record<"notes" | "ribbons" | "koi" | "whale", Kind>
  readonly tuneBuffer: GPUBuffer
  readonly routesBuffer: GPUBuffer
  readonly sparksBuffer: GPUBuffer
  readonly routes: Float32Array<ArrayBuffer>
  readonly #gpu: Gpu
  readonly #paths: DataTexture
  readonly #points: InterleavedBufferAttribute["data"]
  readonly #tune = new Float32Array(704)
  /** The latest eight wave fronts: where along the piano, and when. */
  readonly #waves = new Float32Array(32).fill(-100)
  readonly #shapes: Shape[]
  #lastNote = -100
  #riders = 0
  #first = RIDERS
  #next = RIDERS

  constructor(gpu: Gpu) {
    const [silk, spirits, sparks] = this.conductor.group.children as [Shape, Shape, Shape]
    const [notes, ribbons] = silk.children as [Shape, Shape], [koi, whale] = spirits.children as [Shape, Shape]
    const cloth = [{ position: 2, aPart: 1 }, ["aSpan", "aFrom", "aTo", "aLook"]] as const
    const being = [{ position: 3, normal: 3, uv: 2, aPart: 3, aSheet: 3 }, ["aRoute", "aFrom", "aTo", "aSwim"]] as const
    const kind = (shape: Shape, [corners, streams]: typeof cloth | typeof being) => new Kind(gpu, shape, corners, [...streams])
    this.kinds = { notes: kind(notes, cloth), ribbons: kind(ribbons, cloth), koi: kind(koi, being), whale: kind(whale, being) }
    this.#shapes = [notes, ribbons, koi, whale]
    this.#gpu = gpu
    this.#paths = notes.material.uniforms.uRoutes!.value
    this.routes = this.#paths.image.data as Float32Array<ArrayBuffer>
    this.#points = (sparks.geometry.getAttribute("aFrom") as InterleavedBufferAttribute).data
    this.routesBuffer = gpu.buffer(this.routes, STORAGE)
    this.sparksBuffer = gpu.buffer(this.#points.array, STORAGE)
    this.tuneBuffer = gpu.room(this.#tune.byteLength, UNIFORM | COPY_DST)
  }

  /** Whether anything the music set loose can be seen, apart from sparks. */
  get #busy() {
    return this.#shapes.some(shape => shape.visible) || MUSIC.uLamps.value > 0 || MUSIC.uRings.value > 0 || MUSIC.uAwake.value > 0 || MUSIC.uNight.value > 0
  }

  press(id: number, place: number, time: number) {
    this.#lastNote = time
    this.#waves.copyWithin(4, 0, 28)
    this.#waves.set([(place - .5) * 1.3, time])
    this.conductor.press(id, place, time)
  }

  /** Moves the music on and sends what changed. Returns whether any of it can be seen. */
  update(time: number) {
    if (time - this.#lastNote > 16 && !this.#busy && this.#first === this.#next) return false
    this.conductor.update(time)
    const { queue } = this.#gpu
    for (const { start, count } of this.#paths.updateRanges) queue.writeBuffer(this.routesBuffer, start * 4, this.routes, start, count)
    this.#paths.clearUpdateRanges()
    for (const kind of Object.values(this.kinds)) kind.update(queue)
    this.#sendSparks(time)
    this.#sendTune()
    return this.#busy || this.#riders > 0 || this.#first !== this.#next
  }

  #sendSparks(time: number) {
    const points = this.#points.array as Float32Array<ArrayBuffer>, most = points.length / SPARK
    this.#riders = 0
    for (const { start, count } of this.#points.updateRanges) {
      this.#gpu.queue.writeBuffer(this.sparksBuffer, start * 4, points, start, count)
      if (start === 0) this.#riders = count / SPARK
      else this.#next = (start + count) / SPARK
    }
    this.#points.clearUpdateRanges()
    // Forget the oldest sparks once they have burnt out, so the graphics card never looks at them again.
    while (this.#first !== this.#next && (this.#first >= most || points[this.#first * SPARK + 3]! + points[this.#first * SPARK + 7]! < time)) {
      this.#first = this.#first + 1 < most ? this.#first + 1 : this.#next >= most ? this.#next : RIDERS
    }
  }

  #sendTune() {
    const tune = this.#tune, tints = (from: Float32Array, count: number, to: number) => {
      for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) tune[to + i * 4 + k] = from[i * 3 + k]!
    }
    tune.set(MUSIC.uLamp.value, 0)
    tune.set(MUSIC.uLampTint.value, 256)
    tune.set(MUSIC.uRing.value, 512)
    tints(MUSIC.uRingTint.value, 12, 560)
    tune.set(MUSIC.uSap.value, 608)
    tints(MUSIC.uSapTint.value, 7, 636)
    tune.set(this.#waves, 664)
    tune.set([MUSIC.uFront.value, MUSIC.uAwake.value, MUSIC.uNight.value, MUSIC.uDawn.value, MUSIC.uLamps.value, MUSIC.uRings.value, MUSIC.uSaps.value], 696)
    this.#gpu.queue.writeBuffer(this.tuneBuffer, 0, tune)
  }

  drawSparks(on: GPURenderPassEncoder) {
    const most = this.#points.array.length / SPARK, run = (from: number, to: number) => { if (to > from) on.draw(4, to - from, 0, from) }
    run(0, this.#riders)
    if (this.#first <= this.#next) return run(this.#first, this.#next)
    run(this.#first, most)
    run(RIDERS, this.#next)
  }
}
