import KEEP from "./shaders/still-keep.wgsl?raw"
import SHOW from "./shaders/still-show.wgsl?raw"
import { depthOf, type Film, fresh, onto } from "./film"
import type { Scene } from "./frame"
import { DEPTH, HDR, type Gpu } from "./gpu"
import { inView, sides, type Group, type Plane, type Run } from "./groups"
import { VIEW } from "./lens"
import { all, averaged, multisample, NEAREST, onHdr, type Workshop } from "./workshop"

/** Frames averaged into a picture that is kept. */
const FRAMES = 24

/** What a Scene is asked to draw. */
export interface Seen {
  /** Which of the lens's cameras sees it, and whether that one looks from under the ground. */
  view: number
  mirrored: boolean
  eye: readonly [number, number, number]
  planes: Plane[]
  /** Leaves out what must be drawn in every frame, because this picture is kept. */
  kept: boolean
  /** The part of the piano and the Pianist to draw. */
  solids: Run[]
  /** Only what sways, or only what doesn't. */
  swaying?: boolean
}

/** What stands still. `cut` draws its depth alone, for things that cover each other so much that this costs less than shading what is hidden. */
export interface Standing { cut?: (on: GPURenderPassEncoder) => void; draw: (on: GPURenderPassEncoder) => void }

/** An average of many frames, each a fraction of a pixel aside from the others, with the depths of the first. */
export class Average {
  turns = 0
  readonly #views: GPUTextureView[]
  readonly #depth: GPUTextureView
  readonly #pipes: Record<"settle" | "nearest", GPURenderPipeline>
  readonly #samples: GPUBindGroup

  constructor(views: GPUTextureView[], depth: GPUTextureView, pipes: Record<"settle" | "nearest", GPURenderPipeline>, samples: GPUBindGroup) {
    this.#views = views
    this.#depth = depth
    this.#pipes = pipes
    this.#samples = samples
  }

  get done() { return this.turns === FRAMES }

  /** Adds the samples that were just drawn. The first of them replace what was there. */
  add(film: Film) {
    const turn = this.turns++
    let on = film.pass(this.#views.map(turn ? onto : view => fresh(view)))
    on.setBlendConstant(Array<number>(4).fill(1 / (turn + 1)))
    film.fill(on, this.#pipes.settle, this.#samples)
    on.end()
    if (turn) return
    on = film.pass([fresh(this.#depth)])
    film.fill(on, this.#pipes.nearest, this.#samples)
    on.end()
  }
}

/** One view of a Scene, straight or mirrored in its ground. A moving camera and a change of light draw all of it. Otherwise what stands still is kept, and only what moves is drawn over it. */
export abstract class Picture {
  readonly mirrored: boolean
  protected readonly gpu: Gpu
  protected readonly scene: Scene
  protected size: readonly [number, number] = [1, 1]
  #textures: GPUTexture[] = []

  constructor(gpu: Gpu, scene: Scene, mirrored: boolean) {
    this.gpu = gpu
    this.scene = scene
    this.mirrored = mirrored
  }

  /** The finished picture. */
  abstract readonly view: GPUTextureView
  /** Which frame of the average comes next. */
  abstract readonly turn: number
  abstract readonly done: boolean
  /** Starts the average again. */
  abstract forget(): void
  protected abstract make(width: number, height: number): void
  /** What a whole new picture is drawn into. */
  protected abstract samples(): [colours: GPURenderPassColorAttachment[], depth: GPUTextureView]
  /** One more frame for what is kept. */
  protected abstract settle(): void
  /** Starts the pass that draws what moves over what is kept, unless none of it is in sight. */
  protected abstract resume(): GPURenderPassEncoder | undefined
  /** Turns the samples into the finished picture, and returns a pass that can still draw over it. */
  protected abstract finish(on: GPURenderPassEncoder | undefined, anew: boolean): GPURenderPassEncoder

  resize(width: number, height: number) {
    this.#textures.forEach(this.gpu.drop)
    this.#textures = []
    this.size = [width, height]
    this.make(width, height)
  }

  protected target(format: GPUTextureFormat, samples = 1, levels = 1) {
    const made = this.gpu.target(...this.size, format, samples, { levels })
    this.#textures.push(made)
    return made
  }

  draw(anew: boolean, alone: boolean) {
    const { film, piano } = this.scene, view = this.mirrored ? VIEW.water : VIEW.straight
    if (!anew && !this.done) this.settle()
    let on: GPURenderPassEncoder | undefined, seen: Seen
    if (anew) on = this.stand(...this.samples(), seen = this.see(view, piano.whole(alone)))
    else {
      seen = { ...this.see(view), solids: piano.moving(alone) }
      on = this.resume()
      if (on) {
        film.from(on, view)
        this.scene.live(on, seen)
      }
    }
    const last = this.finish(on, anew)
    film.from(last, view)
    this.scene.loose?.(last, seen)
    last.end()
  }

  protected see(view: number, solids: Group[] = [], more: Partial<Seen> = {}): Seen {
    const { lens } = this.scene, [x, y, z] = lens.eye, planes = sides(lens.camera(view))
    return { view, eye: [x, this.mirrored ? -y : y, z], planes, mirrored: this.mirrored, kept: false, solids: inView(solids, planes), ...more }
  }

  /** Draws what stands still, its depth first if the Scene asks for that. Leaves the pass open. */
  protected stand(colours: GPURenderPassColorAttachment[], depth: GPUTextureView, seen: Seen) {
    const { cut, draw } = this.scene.stand(seen)
    if (cut) {
      const on = this.pass([], depthOf(depth), seen.view)
      cut(on)
      on.end()
    }
    const on = this.pass(colours, depthOf(depth, cut ? "load" : "clear"), seen.view)
    draw(on)
    return on
  }

  /** The ground mirrors nothing above the horizon. */
  protected pass(colours: GPURenderPassColorAttachment[], depth: GPURenderPassDepthStencilAttachment, view: number) {
    const { film, lens } = this.scene, on = film.pass(colours, depth), [width, height] = this.size
    film.from(on, view)
    if (this.mirrored) {
      const from = Math.min(height - 1, Math.floor(lens.waterFrom * height))
      on.setScissorRect(0, from, width, height - from)
    }
    return on
  }
}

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

/** A picture whose surfaces are already the colours that the screen shows, so the graphics card averages its samples by itself. A surface that writes an alpha of 2 stays open in what is kept, for what must be drawn in every frame. */
export class Plain extends Picture {
  readonly #made: Awaited<ReturnType<typeof stillPipes>>
  readonly #scale: number
  readonly #levels: number
  #targets!: ReturnType<Plain["targets"]>

  /** `scale` is its size beside the screen's. With more than one of its `levels`, it can be read blurred. */
  constructor(gpu: Gpu, scene: Scene, made: Awaited<ReturnType<typeof stillPipes>>, { mirrored = false, scale = 1, levels = 1 } = {}) {
    super(gpu, scene, mirrored)
    this.#made = made
    this.#scale = scale
    this.#levels = levels
  }

  get view() { return this.#targets.whole }
  get depth() { return this.#targets.depth }
  get turn() { return this.#targets.average.turns }
  get done() { return this.#targets.average.done }
  forget() { this.#targets.average.turns = 0 }

  override resize(width: number, height: number) { super.resize(Math.ceil(width * this.#scale), Math.ceil(height * this.#scale)) }
  protected make() { this.#targets = this.targets() }

  private targets() {
    const { bind, shrinker } = this.gpu, { groups, pipes } = this.#made, levels = this.#levels, made = this.target(HDR, 1, levels)
    const raw = this.target(HDR, 4).createView(), depth = this.target(DEPTH, 4).createView()
    const [picture, share, nearest] = [HDR, "r16float", "r32float"].map(format => this.target(format as GPUTextureFormat).createView()) as [GPUTextureView, GPUTextureView, GPUTextureView]
    return {
      raw, depth, whole: made.createView(), sharpest: made.createView({ baseMipLevel: 0, mipLevelCount: 1 }), shrink: levels > 1 ? shrinker(made) : undefined,
      average: new Average([picture, share], nearest, pipes, bind(groups.samples, raw, depth)), kept: bind(groups.kept, picture, share, nearest),
    }
  }

  protected samples(): [GPURenderPassColorAttachment[], GPUTextureView] {
    const { raw, sharpest, depth } = this.#targets
    return [[fresh(raw, sharpest)], depth]
  }

  protected settle() {
    const { raw, depth, average } = this.#targets
    this.stand([fresh(raw)], depth, this.see(this.mirrored ? VIEW.mirror : VIEW.still, this.scene.piano.still, { kept: true })).end()
    average.add(this.scene.film)
  }

  protected resume() {
    const { film } = this.scene, { pipes } = this.#made, { raw, sharpest, depth, kept } = this.#targets
    const on = this.pass([fresh(raw, sharpest)], depthOf(depth), VIEW.straight)
    film.fill(on, pipes.paint, kept)
    film.fill(on, pipes.stand, kept)
    return on
  }

  protected finish(on: GPURenderPassEncoder) { return on }

  override draw(anew: boolean, alone: boolean) {
    super.draw(anew, alone)
    this.#targets.shrink?.(this.scene.film.encoder)
  }
}
