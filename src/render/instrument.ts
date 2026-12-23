import { mechanism } from "../graphics/grand.mjs"
import { coarser, levelAt, type Level } from "./detail"
import { INDEX, STORAGE, VERTEX, type Gpu } from "./gpu"
import { inView, nearest, type Group, type Run } from "./groups"
import type { Seen } from "./picture"
import { triangles, type Batch, type Surface } from "./surfaces"
import { seatPianist } from "./pianist"
import GLAZE from "./shaders/glaze.wgsl?raw"
import type { World } from "./world"

export const solidIn: GPUVertexBufferLayout[] = [[12, "float32x3"], [8, "snorm16x4"], [4, "uint16x2"], [4, "float32"]]
  .map(([arrayStride, format], shaderLocation) => ({ arrayStride: arrayStride as number, attributes: [{ shaderLocation, offset: 0, format: format as GPUVertexFormat }] }))
export const solidLayout = ({ layout }: Gpu) => layout("storage", "storage", "picture", "picture", "picture", "picture", "storage", "storage")

/** The Pianist's glaze in one picture: the carving's slopes, the distance to the gold, and where the gold is worn off. */
function glaze({ device, queue, target, layout, bind, picture, drop }: Gpu, ...sources: [carving: ImageBitmap, gold: ImageBitmap]) {
  const { width } = sources[1], halves = sources.map(source => {
    const texture = target(source.width, source.height, "rgba8unorm", 1, { copied: true })
    queue.copyExternalImageToTexture({ source }, { texture }, [source.width, source.height])
    return texture
  })
  const reads = layout("picture", "picture"), module = device.createShaderModule({ code: GLAZE })
  const pipe = device.createRenderPipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [reads] }), vertex: { module }, fragment: { module, targets: [{ format: "rgba8unorm" }] } })
  const whole = picture([width, width], 1, texture => {
    const encoder = device.createCommandEncoder(), on = encoder.beginRenderPass({ colorAttachments: [{ view: texture.createView({ baseMipLevel: 0, mipLevelCount: 1 }), loadOp: "clear", storeOp: "store" }] })
    on.setPipeline(pipe)
    on.setBindGroup(0, bind(reads, halves[0]!, halves[1]!))
    on.draw(3)
    on.end()
    queue.submit([encoder.finish()])
  })
  halves.forEach(drop)
  return whole
}

/** The grand, its bench and the Pianist on the graphics card, moved by the notes in `presses`. */
export class Instrument {
  /** What never moves, the Pianist, and the parts that a note moves. */
  readonly #pieces: readonly [still: Group[], pianist: Group[], action: Group[]]
  readonly #levels: Level[]
  readonly #gpu: Gpu
  readonly #mechanism: ReturnType<typeof mechanism>
  readonly #poses: GPUBuffer
  readonly #sent: Float32Array
  readonly #play: ReturnType<typeof seatPianist>
  readonly #joints: GPUBuffer
  readonly #corners: GPUBuffer[]
  readonly #index: GPUBuffer
  readonly #groups: GPUBindGroup[]
  readonly #ends: [pianist: number, action: number, end: number]
  /** Whether the graphics card has the poses as they are. */
  #posed = false

  constructor(gpu: Gpu, world: World, presses: Float32Array) {
    const { buffer, bind, pixels, image } = gpu, { position, normal, ids, tag, index, palette, carving, gold, grain, groups, pinBank, plateRelief, pianistFrom, movingFrom, held } = world
    this.#gpu = gpu
    this.#mechanism = mechanism(world.parts, presses)
    const { pose } = this.#mechanism
    this.#poses = buffer(pose, STORAGE)
    this.#sent = pose.slice()
    this.#play = seatPianist(world.skeleton, presses)
    this.#joints = buffer(this.#play(0, 0), STORAGE)

    const ends = this.#ends = [pianistFrom / 3, movingFrom / 3, index.length / 3]
    this.#pieces = [groups.still, groups.pianist, groups.action]
    this.#levels = coarser(gpu, { position, normal, apart: [ids, tag], index, parts: [[0, ends[0]], [ends[0], ends[1]], [ends[1], ends[2]]] })
    this.#corners = [position, normal, ids, tag].map(data => buffer(data, VERTEX))
    this.#index = buffer(index, INDEX)
    this.#groups = [bind(solidLayout(gpu), { buffer: this.#poses }, { buffer: buffer(palette, STORAGE) }, glaze(gpu, carving, gold), pixels(grain.data, grain.width),
      image(pinBank), image(plateRelief), { buffer: this.#joints }, { buffer: buffer(held, STORAGE) })]
  }

  /** Moves the keys and hammers. Returns whether any of them turned since the last `send`. */
  update(time: number) {
    if (this.#mechanism.update(time)) this.#posed = false
    return !this.#posed
  }

  /** Sends the poses that changed since the last time, in runs of parts. */
  send() {
    if (this.#posed) return
    const { pose } = this.#mechanism, sent = this.#sent, parts = pose.length / 16
    let from = -1
    for (let part = 0; part <= parts; part++) {
      let changed = false
      if (part < parts) for (let k = part * 16; k < part * 16 + 16; k++) if (pose[k] !== sent[k]) { changed = true; sent[k] = pose[k]! }
      if (changed) { if (from < 0) from = part }
      else if (from >= 0) { this.#gpu.queue.writeBuffer(this.#poses, from * 64, pose, from * 16, (part - from) * 16); from = -1 }
    }
    this.#posed = true
  }

  /** Moves the Pianist. `lively` is how much the body sways, from 0 to 1. */
  play(time: number, lively: number) { this.#gpu.queue.writeBuffer(this.#joints, 0, this.#play(time, lively)) }

  /** What a view sees of it: all of it, only what never moves, or only what the notes move. */
  look(surface: Surface, { part, alone, eye, planes, fine }: Seen): Batch[] {
    return this.#pieces.flatMap((groups, i) => {
      if (i ? part === "kept" || alone && i === 1 : part === "live") return []
      const runs = inView(groups, planes), level = runs.length ? levelAt(this.#levels, nearest(groups, eye) * fine) : undefined
      return { ...this.batch(surface, level ? [level.runs[i]!] : runs), index: level?.index ?? this.#index }
    })
  }

  get everything(): Run[] { return [[0, this.#ends[2]]] }
  /** The Pianist, and everything without the Pianist. */
  get figure(): Run[] { return [[this.#ends[0], this.#ends[1]]] }
  get alone(): Run[] { return [[0, this.#ends[0]], [this.#ends[1], this.#ends[2]]] }

  batch(surface: Surface, runs: Run[]): Batch { return { surface, groups: this.#groups, corners: this.#corners, index: this.#index, draws: triangles(runs) } }
}
