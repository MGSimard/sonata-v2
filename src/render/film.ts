import { FrameTimer, type Gpu } from "./gpu"
import { VIEW } from "./lens"

export const fresh = (view: GPUTextureView, resolveTarget?: GPUTextureView, storeOp: GPUStoreOp = resolveTarget ? "discard" : "store"): GPURenderPassColorAttachment =>
  ({ view, resolveTarget, loadOp: "clear", storeOp, clearValue: [0, 0, 0, 0] })
export const onto = (view: GPUTextureView): GPURenderPassColorAttachment => ({ view, loadOp: "load", storeOp: "store" })
/** Depth runs from 1 at the lens to 0 at infinity. */
export const depthOf = (view: GPUTextureView, depthLoadOp: GPULoadOp = "clear"): GPURenderPassDepthStencilAttachment => ({ view, depthLoadOp, depthClearValue: 0, depthStoreOp: "store" })
/** One side of a cube, or a flat picture, at its full size. */
export const side = (texture: GPUTexture, baseArrayLayer = 0) => texture.createView({ dimension: "2d", baseArrayLayer, arrayLayerCount: 1, baseMipLevel: 0, mipLevelCount: 1 })

/** Records the passes of one frame after another, and times them. */
export class Film {
  readonly timer: FrameTimer | undefined
  encoder!: GPUCommandEncoder
  readonly #gpu: Gpu
  readonly #common: GPUBindGroup
  #waiting = 0
  #firstPass = true

  constructor(gpu: Gpu, common: GPUBindGroup) {
    this.#gpu = gpu
    this.#common = common
    this.timer = gpu.timed ? new FrameTimer(gpu) : undefined
  }

  /** The graphics card is still busy with the last frames. */
  get busy() { return this.#waiting > 2 }

  begin() {
    this.encoder = this.#gpu.device.createCommandEncoder()
    this.#firstPass = true
  }

  pass(colorAttachments: GPURenderPassColorAttachment[], depthStencilAttachment?: GPURenderPassDepthStencilAttachment, last = false) {
    const timestampWrites = { ...(this.#firstPass ? this.timer?.begin() : undefined), ...(last ? this.timer?.end() : undefined) }
    this.#firstPass = false
    return this.encoder.beginRenderPass({
      colorAttachments, depthStencilAttachment, timestampWrites: "querySet" in timestampWrites ? timestampWrites as GPURenderPassTimestampWrites : undefined,
    })
  }

  /** Draws from one of the lens's cameras, in the light as it is or in the light of another group. */
  from(on: GPURenderPassEncoder, view: number, light = this.#common) { on.setBindGroup(0, light, [view]) }

  /** Runs a shader over the whole target. */
  fill(on: GPURenderPassEncoder, pipe: GPURenderPipeline, group: GPUBindGroup) {
    on.setPipeline(pipe)
    this.from(on, VIEW.straight)
    on.setBindGroup(1, group)
    on.draw(3)
  }

  submit() {
    const { queue } = this.#gpu
    if (this.timer) this.timer.submit(queue, this.encoder)
    else queue.submit([this.encoder.finish()])
    this.#waiting++
    queue.onSubmittedWorkDone().then(() => { this.#waiting-- })
  }
}
