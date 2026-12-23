import KEEP from "./shaders/still-keep.wgsl?raw"
import SHOW from "./shaders/still-show.wgsl?raw"
import { type Film, fresh, onto } from "./film"
import { HDR, type Gpu } from "./gpu"
import { all, averaged, multisample, NEAREST, onHdr, type Workshop } from "./workshop"

/** Frames averaged into a parked picture. */
const FRAMES = 24

export async function stillPipes({ layout }: Gpu, { code, make }: Workshop) {
  const groups = { samples: layout("samples", "depths"), kept: layout("exact", "exact", "exact") }, keep = code(KEEP), show = code(SHOW)
  const pipes = await all({
    settle: make(keep, { group: groups.samples, fragment: "settle", targets: [averaged(HDR), averaged("r16float")] }),
    nearest: make(keep, { group: groups.samples, fragment: "nearest", targets: [{ format: "r32float" }] }),
    paint: make(show, { group: groups.kept, fragment: "paint", targets: onHdr, depthStencil: NEAREST.anywhere, multisample }),
    stand: make(show, { group: groups.kept, fragment: "stand", targets: [{ format: HDR, writeMask: 0 }], depthStencil: NEAREST.filled, multisample }),
  })
  return { groups, pipes }
}

/** What stands still while the camera rests: one picture averaged from many, with its depths. A surface that writes an alpha of 2 leaves it open, for what must be drawn in every frame. */
export class Still {
  /** Frames that are already averaged. */
  turns = 0
  readonly #gpu: Gpu
  readonly #made: Awaited<ReturnType<typeof stillPipes>>
  #textures: GPUTexture[] = []
  #views!: Record<"picture" | "share" | "depth", GPUTextureView>
  #samples!: GPUBindGroup
  #kept!: GPUBindGroup

  constructor(gpu: Gpu, made: Awaited<ReturnType<typeof stillPipes>>) {
    this.#gpu = gpu
    this.#made = made
  }

  get done() { return this.turns === FRAMES }

  /** `raw` and `depth` are the samples it averages. */
  resize(width: number, height: number, raw: GPUTextureView, depth: GPUTextureView) {
    const { target, bind } = this.#gpu, { groups } = this.#made
    this.#textures.forEach(texture => texture.destroy())
    this.#textures = ([HDR, "r16float", "r32float"] as const).map(format => target(width, height, format))
    const [picture, share, deep] = this.#textures.map(texture => texture.createView()) as [GPUTextureView, GPUTextureView, GPUTextureView]
    this.#views = { picture, share, depth: deep }
    this.#samples = bind(groups.samples, raw, depth)
    this.#kept = bind(groups.kept, picture, share, deep)
    this.turns = 0
  }

  /** Adds the samples that were just drawn to the average. */
  settle(film: Film) {
    const { pipes } = this.#made, { picture, share, depth } = this.#views, turn = this.turns++, to = turn ? onto : fresh
    let on = film.pass([to(picture), to(share)])
    on.setBlendConstant(Array<number>(4).fill(1 / (turn + 1)))
    film.fill(on, pipes.settle, this.#samples)
    on.end()
    if (turn) return
    on = film.pass([fresh(depth)])
    film.fill(on, pipes.nearest, this.#samples)
    on.end()
  }

  /** Puts the picture and its depths into a pass, for what moves to be drawn over. */
  show(film: Film, on: GPURenderPassEncoder) {
    film.fill(on, this.#made.pipes.paint, this.#kept)
    film.fill(on, this.#made.pipes.stand, this.#kept)
  }
}
