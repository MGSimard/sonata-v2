import KEEP from "./shaders/still-keep.wgsl?raw"
import RELIT from "./shaders/still-relit.wgsl?raw"
import SHOW from "./shaders/still-show.wgsl?raw"
import { depthOf, type Film, fresh, onto } from "./film"
import type { Scene } from "./frame"
import { DEPTH, HDR, type Gpu } from "./gpu"
import { sides, type Plane } from "./groups"
import { VIEW } from "./lens"
import { draw, drawAll, drawDepth, drawShown } from "./surfaces"
import { all, averaged, multisample, NEAREST, onHdr, type Workshop } from "./workshop"

/** The share of a pixel that a coarser model may be off. */
const UNSEEN = .5
/** Frames averaged into a picture that is kept. */
const FRAMES = 24

/** What a Scene is asked to draw. */
export interface Seen {
  /** Which of the lens's cameras sees it, and whether that one looks from under the ground. */
  view: number
  mirrored: boolean
  eye: readonly [number, number, number]
  planes: Plane[]
  /** All of it, or only what stands still, or only what moves over that. */
  part: "whole" | "kept" | "live"
  /** Metres that nobody can see, for each metre from the eye. */
  fine: number
  /** Whether the Pianist is left out. */
  alone: boolean
  /** What is kept is in fixed lights, so whatever mirrors a changing light must be drawn in every frame too. */
  fixed: boolean
  /** Only what sways, or only what doesn't. */
  swaying?: boolean
}

/** An average of many frames, each a fraction of a pixel aside from the others. It can also hold the depths of the first. */
export class Average {
  turns = 0
  readonly #views: GPUTextureView[]
  readonly #settle: GPURenderPipeline
  readonly #depth: { view: GPUTextureView; pipe: GPURenderPipeline } | undefined

  constructor(views: GPUTextureView[], settle: GPURenderPipeline, depth?: { view: GPUTextureView; pipe: GPURenderPipeline }) {
    this.#views = views
    this.#settle = settle
    this.#depth = depth
  }

  get done() { return this.turns === FRAMES }

  /** Adds the samples that were just drawn. The first of them replace what was there. */
  add(film: Film, samples: GPUBindGroup) {
    const turn = this.turns++
    let on = film.pass(this.#views.map(turn ? onto : view => fresh(view)))
    on.setBlendConstant(Array<number>(4).fill(1 / (turn + 1)))
    film.fill(on, this.#settle, samples)
    on.end()
    if (turn || !this.#depth) return
    on = film.pass([fresh(this.#depth.view)])
    film.fill(on, this.#depth.pipe, samples)
    on.end()
  }
}

/** One view of a Scene, straight or mirrored in its ground. A moving camera and a change of light draw all of it. Otherwise what stands still is kept, and only what moves is drawn over it. */
export abstract class Picture {
  readonly mirrored: boolean
  protected readonly gpu: Gpu
  protected readonly scene: Scene
  protected size: readonly [number, number] = [1, 1]
  /** Whether the next frame draws all of it. */
  anew = true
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
  protected abstract finish(on: GPURenderPassEncoder | undefined): GPURenderPassEncoder
  /** Whether what is kept is in fixed lights. */
  protected get fixed() { return false }

  resize(width: number, height: number) {
    this.#textures.forEach(this.gpu.drop)
    this.#textures = []
    this.size = [width, height]
    this.make(width, height)
  }

  /** Learns what happened since the last frame, and forgets what is no longer right. */
  expect(moved: boolean, relit: boolean, _lights?: readonly number[]) {
    this.anew = moved || relit
    if (this.anew) this.forget()
  }

  protected target(format: GPUTextureFormat, samples = 1, levels = 1) {
    const made = this.gpu.target(...this.size, format, samples, { levels })
    this.#textures.push(made)
    return made
  }

  protected release(textures: GPUTexture[]) {
    textures.forEach(this.gpu.drop)
    this.#textures = this.#textures.filter(texture => !textures.includes(texture))
  }

  draw(alone: boolean) {
    const { film } = this.scene, { anew } = this, view = this.mirrored ? VIEW.water : VIEW.straight
    if (!anew && !this.done) this.settle()
    let on: GPURenderPassEncoder | undefined, seen: Seen
    if (anew) on = this.stand(...this.samples(), seen = this.see(view, { alone }))
    else {
      seen = this.see(view, { alone, fixed: this.fixed, part: "live" })
      on = this.resume()
      if (on) {
        film.from(on, view)
        draw(on, this.scene.look(seen))
      }
    }
    const last = this.finish(on)
    film.from(last, view)
    this.scene.loose?.(last, seen)
    last.end()
  }

  protected see(view: number, more: Partial<Seen> = {}): Seen {
    const { lens } = this.scene, [x, y, z] = lens.eye, camera = lens.camera(view)
    return { view, eye: [x, this.mirrored ? -y : y, z], planes: sides(camera), fine: UNSEEN * 2 / this.size[1] / Math.hypot(camera[1]!, camera[5]!, camera[9]!), mirrored: this.mirrored, part: "whole", alone: true, fixed: false, ...more }
  }

  /** Draws everything in sight and leaves the pass open. */
  protected stand(colours: GPURenderPassColorAttachment[], depth: GPUTextureView, seen: Seen, light?: GPUBindGroup) {
    return drawAll(this.scene.look(seen), (shading, cleared) => this.pass(shading ? colours : [], depthOf(depth, cleared ? "clear" : "load"), seen.view, light))
  }

  /** The ground mirrors nothing above the horizon. */
  protected pass(colours: GPURenderPassColorAttachment[], depth: GPURenderPassDepthStencilAttachment, view: number, light?: GPUBindGroup) {
    const { film, lens } = this.scene, on = film.pass(colours, depth), [width, height] = this.size
    film.from(on, view, light)
    if (this.mirrored) {
      const from = Math.min(height - 1, Math.floor(lens.waterFrom * height))
      on.setScissorRect(0, from, width, height - from)
    }
    return on
  }
}

/** `relit` is the shader function that mixes pictures in fixed lights. */
export async function stillPipes({ layout }: Gpu, { code, make }: Workshop, relit: string) {
  const groups = { samples: layout("samples", "depths"), cover: layout("exact", "exact"), pictures: layout("exact", "exact", "exact") }, keep = code(KEEP), show = code(SHOW)
  const shown = { group: [groups.cover, groups.pictures], multisample }, painted = { ...shown, targets: onHdr, depthStencil: NEAREST.anywhere }
  const pipes = await all({
    settle: make(keep, { group: groups.samples, fragment: "settle", targets: [averaged(HDR)] }),
    cover: make(keep, { group: groups.samples, fragment: "cover", targets: [averaged("r16float")] }),
    nearest: make(keep, { group: groups.samples, fragment: "nearest", targets: [{ format: "r32float" }] }),
    paint: make(show, { ...painted, fragment: "paint" }),
    remix: make(code(SHOW, relit, RELIT), { ...painted, fragment: "remix" }),
    stand: make(show, { ...shown, fragment: "stand", targets: [{ format: HDR, writeMask: 0 }], depthStencil: NEAREST.filled }),
  })
  return { groups, pipes }
}

/** What was kept: a picture in the light as it is, or one in each of the fixed lights that were needed so far. */
interface Kept { fixed: boolean; textures: GPUTexture[]; cover: Average; covered: GPUBindGroup; shots: { view: GPUTextureView; average: Average }[]; shown?: GPUBindGroup; standIn?: GPUBindGroup | undefined; held?: Held | undefined }
/** The depth of one `turn`, which all the fixed lights share. */
interface Held { turn: number; texture: GPUTexture; depth: GPUTextureView; samples: GPUBindGroup }
const AS_IT_IS = [0]

/** A picture whose surfaces are already the colours that the screen shows, so the graphics card averages its samples by itself. A surface that writes an alpha of 2 stays open in what is kept, for what must be drawn in every frame. */
export class Plain extends Picture {
  readonly #made: Awaited<ReturnType<typeof stillPipes>>
  readonly #scale: number
  readonly #levels: number
  readonly #lights: readonly GPUBindGroup[]
  readonly #blank: GPUTextureView
  #targets!: ReturnType<Plain["targets"]>
  #kept: Kept | undefined
  /** The fixed lights of the moment, or only the light as it is. */
  #wanted: readonly number[] = AS_IT_IS
  #fixed = false

  /** `scale` is its size beside the screen's. With more than one of its `levels`, it can be read blurred. `lights` are fixed: what is kept in them stays right while the Scene's own light changes. */
  constructor(gpu: Gpu, scene: Scene, made: Awaited<ReturnType<typeof stillPipes>>, { mirrored = false, scale = 1, levels = 1, lights = [] as readonly GPUBindGroup[] } = {}) {
    super(gpu, scene, mirrored)
    this.#made = made
    this.#scale = scale
    this.#levels = levels
    this.#lights = lights
    this.#blank = gpu.target(1, 1, HDR).createView()
  }

  get view() { return this.#targets.whole }
  get depth() { return this.#targets.depth }
  get turn() { return Math.min(...this.#wanted.map(light => this.#kept?.shots[light]?.average.turns ?? 0)) }
  get done() { return this.#wanted.every(light => this.#kept?.shots[light]?.average.done) }
  protected override get fixed() { return this.#fixed }

  forget() {
    if (!this.#kept) return
    this.#kept.cover.turns = 0
    this.#kept.standIn = undefined
    if (this.#kept.held) this.#kept.held.turn = -1
    for (const { average } of Object.values(this.#kept.shots)) average.turns = 0
  }

  override expect(moved: boolean, relit: boolean, lights?: readonly number[]) {
    if (this.done) this.#drop()
    this.#fixed = this.#lights.length > 0 && lights !== undefined
    this.#wanted = this.#fixed ? lights! : AS_IT_IS
    if (this.#kept && this.#kept.fixed !== this.#fixed) {
      this.#drop()
      this.release(this.#kept.textures)
      this.#kept = undefined
    }
    super.expect(moved, relit && !this.#fixed)
  }

  override resize(width: number, height: number) { super.resize(Math.ceil(width * this.#scale), Math.ceil(height * this.#scale)) }
  protected make() {
    this.#targets = this.targets()
    this.#kept = undefined
  }

  private targets() {
    const { bind, shrinker } = this.gpu, levels = this.#levels, made = this.target(HDR, 1, levels), raw = this.target(HDR, 4).createView(), depth = this.target(DEPTH, 4).createView()
    return {
      raw, depth, whole: made.createView(), sharpest: made.createView({ baseMipLevel: 0, mipLevelCount: 1 }), shrink: levels > 1 ? shrinker(made) : undefined,
      samples: bind(this.#made.groups.samples, raw, depth),
    }
  }

  protected samples(): [GPURenderPassColorAttachment[], GPUTextureView] {
    const { raw, sharpest, depth } = this.#targets
    return [[fresh(raw, sharpest)], depth]
  }

  #start(): Kept {
    const { groups, pipes } = this.#made, textures = [this.target("r16float"), this.target("r32float")], [share, depth] = textures.map(texture => texture.createView()) as [GPUTextureView, GPUTextureView]
    return { fixed: this.#fixed, textures, cover: new Average([share], pipes.cover, { view: depth, pipe: pipes.nearest }), covered: this.gpu.bind(groups.cover, share, depth), shots: [] }
  }

  #shot(kept: Kept, light: number) {
    if (kept.shots[light]) return kept.shots[light]
    const texture = this.target(HDR), view = texture.createView()
    kept.textures.push(texture)
    kept.shown = undefined
    return kept.shots[light] = { view, average: new Average([view], this.#made.pipes.settle) }
  }

  #hold(): Held {
    const texture = this.target(DEPTH, 4), depth = texture.createView()
    return { turn: -1, texture, depth, samples: this.gpu.bind(this.#made.groups.samples, this.#targets.raw, depth) }
  }

  #drop() {
    if (!this.#kept?.held) return
    this.release([this.#kept.held.texture])
    this.#kept.held = undefined
  }

  /** The fixed lights take turns, one in each frame, and the depth they share gets a frame of its own, so no frame costs much more than its picture. Until each light has had its first turn, the picture is shown in the light as it was when they started. */
  protected settle() {
    const { raw } = this.#targets, { film } = this.scene, kept = this.#kept ??= this.#start(), turn = this.turn
    const behind = this.#wanted.filter(light => this.#shot(kept, light).average.turns === turn), starting = !turn && behind.length > 1 && !kept.standIn
    // The light that comes last lends its place to the stand-in.
    const light = (starting ? behind.at(-1) : behind[0])!, { view, average } = kept.shots[light]!
    const seen = this.see(this.mirrored ? VIEW.mirror : VIEW.still, { part: "kept", fixed: this.#fixed }), held = this.#fixed ? kept.held ??= this.#hold() : undefined, { depth, samples } = held ?? this.#targets
    // What nothing covers stays open.
    const open = [{ ...fresh(raw), clearValue: [0, 0, 0, 2] }]
    if (held && !starting) {
      const batches = this.scene.look(seen)
      if (held.turn !== turn) {
        const on = this.pass([], depthOf(depth), seen.view)
        drawDepth(on, batches)
        on.end()
        held.turn = turn
        // Without a first picture or a stand-in, what was kept shows the view from before the camera moved.
        if (turn || kept.standIn) return
      }
      const on = this.pass(open, depthOf(depth, "load"), seen.view, this.#lights[light])
      drawShown(on, batches)
      on.end()
    } else this.stand(open, depth, seen).end()
    if (held) held.turn = turn
    if (average.turns === kept.cover.turns) kept.cover.add(film, samples)
    average.add(film, samples)
    if (starting) average.turns = 0
    kept.standIn = starting ? this.gpu.bind(this.#made.groups.pictures, view, this.#blank, this.#blank) : behind.length > 1 && !turn ? kept.standIn : undefined
  }

  protected resume() {
    const { film } = this.scene, { pipes, groups } = this.#made, { raw, sharpest, depth } = this.#targets, kept = this.#kept!
    kept.shown ??= this.gpu.bind(groups.pictures, ...[0, 1, 2].map(light => kept.shots[light]?.view ?? this.#blank))
    const on = this.pass([fresh(raw, sharpest)], depthOf(depth), VIEW.straight)
    on.setBindGroup(2, kept.standIn ?? kept.shown)
    film.fill(on, this.#fixed && !kept.standIn ? pipes.remix : pipes.paint, kept.covered)
    film.fill(on, pipes.stand, kept.covered)
    return on
  }

  protected finish(on: GPURenderPassEncoder) { return on }

  override draw(alone: boolean) {
    super.draw(alone)
    this.#targets.shrink?.(this.scene.film.encoder)
  }
}
