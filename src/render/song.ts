// What the music sets loose in the Infinite Horizon, on the graphics card.
import { Conductor } from "../graphics/conductor"
import { MUSIC } from "../graphics/music"
import { ROW } from "../graphics/routes"
import { MOST, RIDERS, SIZE } from "../graphics/sparks"
import type { Swarm } from "../graphics/swarm"
import { COPY_DST, INDEX, STORAGE, UNIFORM, VERTEX, type Gpu } from "./gpu"

/** One kind of cloth or creature: a shape that never changes, and a few numbers for each one alive. */
export class Kind {
  readonly shape: GPUBuffer
  readonly index: GPUBuffer
  readonly indices: number
  readonly each: GPUBuffer
  /** How long a body is behind its nose, and how far its fins reach, in lengths of its own. */
  readonly reach: readonly [number, number]
  readonly #swarm: Swarm

  /** `wide` is how many numbers a corner takes. */
  constructor({ buffer }: Gpu, swarm: Swarm, wide: number) {
    const { corners, index, numbers } = swarm
    let long = 0, across = 0
    for (let i = 0; i < corners.length; i += wide) {
      long = Math.max(long, Math.abs(corners[i]!))
      across = Math.max(across, Math.hypot(corners[i + 1]!, corners[i + 2]!))
    }
    this.#swarm = swarm
    this.reach = [long, across + .3]
    this.shape = buffer(corners, VERTEX)
    this.index = buffer(index, INDEX)
    this.indices = index.length
    this.each = buffer(numbers, VERTEX)
  }

  get alive() { return this.#swarm.alive }
  get numbers() { return this.#swarm.numbers }
  update(queue: GPUQueue) { if (this.alive) queue.writeBuffer(this.each, 0, this.numbers, 0, this.alive * 16) }
}

export class Song {
  readonly conductor = new Conductor()
  readonly kinds: Record<"notes" | "ribbons" | "koi" | "whale", Kind>
  readonly tuneBuffer: GPUBuffer
  readonly routesBuffer: GPUBuffer
  readonly sparksBuffer: GPUBuffer
  readonly #gpu: Gpu
  readonly #tune = new Float32Array(704)
  /** The latest eight wave fronts: where along the piano, and when. */
  readonly #waves = new Float32Array(32).fill(-100)
  #lastNote = -100
  #first = RIDERS

  constructor(gpu: Gpu) {
    const { silk, spirits, routes, sparks } = this.conductor, cloth = (of: Swarm) => new Kind(gpu, of, 3), being = (of: Swarm) => new Kind(gpu, of, 14)
    this.kinds = { notes: cloth(silk.notes), ribbons: cloth(silk.ribbons), koi: being(spirits.koi), whale: being(spirits.whale) }
    this.#gpu = gpu
    this.routesBuffer = gpu.buffer(routes.data, STORAGE)
    this.sparksBuffer = gpu.buffer(sparks.data, STORAGE)
    this.tuneBuffer = gpu.room(this.#tune.byteLength, UNIFORM | COPY_DST)
  }

  get routes() { return this.conductor.routes.data }

  /** Whether anything the music set loose can be seen, apart from sparks. */
  get #busy() {
    return Object.values(this.kinds).some(kind => kind.alive) || MUSIC.uLamps.value > 0 || MUSIC.uRings.value > 0 || MUSIC.uAwake.value > 0 || MUSIC.uNight.value > 0
  }

  press(id: number, place: number, time: number) {
    this.#lastNote = time
    this.#waves.copyWithin(4, 0, 28)
    this.#waves.set([(place - .5) * 1.3, time])
    this.conductor.press(id, place, time)
  }

  /** Moves the music on and sends what changed. Returns whether any of it can be seen. */
  update(time: number) {
    const { queue } = this.#gpu, { routes, sparks } = this.conductor
    if (time - this.#lastNote > 16 && !this.#busy && this.#first === sparks.next) return false
    const runs = this.conductor.update(time)
    for (const row of routes.written.splice(0)) queue.writeBuffer(this.routesBuffer, row * ROW * 4, routes.data, row * ROW, ROW)
    for (const kind of Object.values(this.kinds)) kind.update(queue)
    for (const [from, to] of runs) queue.writeBuffer(this.sparksBuffer, from * SIZE * 4, sparks.data, from * SIZE, (to - from) * SIZE)
    // Forget the oldest sparks once they have burnt out, so the graphics card never looks at them again.
    while (this.#first !== sparks.next && (this.#first >= MOST || sparks.data[this.#first * SIZE + 3]! + sparks.data[this.#first * SIZE + 7]! < time)) {
      this.#first = this.#first + 1 < MOST ? this.#first + 1 : sparks.next >= MOST ? sparks.next : RIDERS
    }
    this.#sendTune()
    return this.#busy || sparks.riders > 0 || this.#first !== sparks.next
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
    const { riders, next } = this.conductor.sparks, run = (from: number, to: number) => { if (to > from) on.draw(4, to - from, 0, from) }
    run(0, riders)
    if (this.#first <= next) return run(this.#first, next)
    run(this.#first, MOST)
    run(RIDERS, next)
  }
}
