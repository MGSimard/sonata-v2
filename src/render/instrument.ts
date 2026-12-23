import { mechanism } from "../graphics/grand.mjs"
import { INDEX, STORAGE, VERTEX, type Gpu } from "./gpu"
import type { Group, Run } from "./groups"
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
  readonly still; readonly pianist; readonly action
  readonly #whole: Record<"together" | "alone", Group[]>
  readonly #gpu: Gpu
  readonly #mechanism: ReturnType<typeof mechanism>
  readonly #poses: GPUBuffer
  readonly #sent: Float32Array
  readonly #play: ReturnType<typeof seatPianist>
  readonly #joints: GPUBuffer
  readonly #corners: GPUBuffer[]
  readonly #index: GPUBuffer
  readonly #group: GPUBindGroup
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

    this.still = groups.still
    this.pianist = groups.pianist
    this.action = groups.action
    this.#whole = { together: [...this.still, ...this.pianist, ...this.action], alone: [...this.still, ...this.action] }
    this.#ends = [pianistFrom / 3, movingFrom / 3, index.length / 3]
    this.#corners = [position, normal, ids, tag].map(data => buffer(data, VERTEX))
    this.#index = buffer(index, INDEX)
    this.#group = bind(solidLayout(gpu), { buffer: this.#poses }, { buffer: buffer(palette, STORAGE) }, glaze(gpu, carving, gold), pixels(grain.data, grain.width),
      image(pinBank), image(plateRelief), { buffer: this.#joints }, { buffer: buffer(held, STORAGE) })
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

  /** All of it, with the Pianist or `alone`. */
  whole(alone: boolean) { return this.#whole[alone ? "alone" : "together"] }

  /** What the notes move, with the Pianist or `alone`. */
  moving(alone: boolean): Run[] { return [[this.#ends[alone ? 1 : 0], this.#ends[2]]] }

  get everything(): Run[] { return [[0, this.#ends[2]]] }
  /** The Pianist, and everything without the Pianist. */
  get figure(): Run[] { return [[this.#ends[0], this.#ends[1]]] }
  get alone(): Run[] { return [[0, this.#ends[0]], [this.#ends[1], this.#ends[2]]] }

  draw(on: GPURenderPassEncoder, pipe: GPURenderPipeline, runs: Run[]) {
    if (!runs.length) return
    on.setPipeline(pipe)
    on.setBindGroup(1, this.#group)
    this.#corners.forEach((data, i) => on.setVertexBuffer(i, data))
    on.setIndexBuffer(this.#index, "uint32")
    for (const [from, to] of runs) on.drawIndexed((to - from) * 3, 1, from * 3)
  }
}
