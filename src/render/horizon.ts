import type { Moment } from "../audio/ambience"
import { MUSIC } from "../graphics/music"
import type { Quality } from "../graphics/protocol"
import { blossomTexture } from "../graphics/blossom"
import { noise } from "../graphics/noise"
import { depthOf, Film, fresh } from "./film"
import { Frame, type Scene } from "./frame"
import { Glow, type Tints } from "./glow"
import { COPY_DST, DEPTH, HDR, STORAGE, type Gpu } from "./gpu"
import { swimmersInView, woodInView } from "./groups"
import type { Instrument } from "./instrument"
import { Lens, VIEW } from "./lens"
import { Average, Picture, type Seen, type Standing } from "./picture"
import { buildPipelines, FACTS, PACKED, type Built, type Look } from "./pipelines"
import COMMON from "./shaders/common.wgsl?raw"
import FRAME from "./shaders/frame.wgsl?raw"
import GATHER from "./shaders/gather.wgsl?raw"
import { Song, type Kind } from "./song"
import { growTree, plantTree, treeShader, type Tree } from "./tree"
import { loadFaces } from "./world"
import type { Sight } from "./view"

const PETALS: Record<Quality, number> = { low: 260, medium: 620, high: 1100 }
const MOTES: Record<Quality, number> = { low: 40, medium: 100, high: 170 }
/** Corners of the strip that draws the mist. */
const VEIL_CORNERS = 14
/** The glow's levels from sharp to wide, and their colours. */
const TINTS: Tints = [[.100, .088, .078], [.140, .100, .076], [.125, .074, .050], [.085, .044, .031], [.055, .026, .028], [.034, .0155, .027], [.021, .0120, .031]]

export async function openHorizon(opening: Promise<Gpu>, quality: Quality, playing: Promise<Instrument>) {
  const sprays = blossomTexture()
  const building = opening.then(async gpu => {
    const layout = gpu.device.createBindGroupLayout({ entries: commonLayout }), shader = treeShader(gpu, sprays)
    return { gpu, layout, leaves: shader.group, built: await gpu.once(`horizon ${quality}`, () => buildPipelines(gpu, layout, shader, PETALS[quality])) }
  })
  const [{ gpu, layout, leaves, built }, grown, piano, sky, grove] = await Promise.all([building, growTree(quality), playing, loadFaces("horizon"), loadFaces("grove")])
  return new Frame(gpu, new Horizon(gpu, quality, piano, plantTree(gpu, leaves, sprays, grown), sky, grove, layout, built))
}

const both = 3, compute = 4
const commonLayout: GPUBindGroupLayoutEntry[] = [
  { binding: 0, visibility: both, buffer: {} }, { binding: 1, visibility: both, buffer: { hasDynamicOffset: true } },
  { binding: 2, visibility: both, buffer: { type: "read-only-storage" } }, { binding: 3, visibility: both, sampler: {} }, { binding: 4, visibility: both, sampler: {} },
  { binding: 5, visibility: both, texture: { viewDimension: "cube" } }, { binding: 6, visibility: both, texture: { viewDimension: "cube" } },
  { binding: 7, visibility: both, texture: {} }, { binding: 8, visibility: both, buffer: {} }, { binding: 9, visibility: 2, texture: { viewDimension: "3d" } },
]

type Views<T extends string> = Record<T, GPUTextureView>

/** What Horizon's two pictures take turns to draw into. */
class Easel {
  readonly #gpu: Gpu
  readonly #groups: Built["groups"]
  #size: readonly [number, number] = [0, 0]
  #textures: GPUTexture[] = []
  #small: { size: readonly [number, number]; textures: GPUTexture[] } | undefined
  samples!: Views<Look | "facts" | "depth">
  sampled!: Record<Look, GPUBindGroup>
  /** What the notes move, only as large as the part of the screen it can cover. */
  live!: Views<"raw" | "depth" | "picture">

  constructor(gpu: Gpu, groups: Built["groups"]) {
    this.#gpu = gpu
    this.#groups = groups
  }

  fit(size: readonly [number, number]) {
    if (this.#size[0] === size[0] && this.#size[1] === size[1]) return
    this.#size = size
    const { target, light, bind, drop } = this.#gpu, { samples: group } = this.#groups
    this.#textures.forEach(drop)
    this.#textures = [PACKED, light, FACTS, DEPTH].map(format => target(...size, format as GPUTextureFormat, 4))
    const [silent, lit, facts, depth] = this.#textures.map(texture => texture.createView()) as [GPUTextureView, GPUTextureView, GPUTextureView, GPUTextureView]
    this.samples = { silent, lit, facts, depth }
    this.sampled = { silent: bind(group, silent, facts, depth), lit: bind(group, lit, facts, depth) }
  }

  /** Makes room for what moves, straight and mirrored. It must fit both before the frame starts, because a texture that the frame already uses can't be replaced. */
  fitLive({ rect, below }: Lens) {
    const old = this.#small, width = Math.max(rect[2]!, below[2]!), height = Math.max(rect[3]!, below[3]!)
    if (old && width <= old.size[0] && height <= old.size[1]) return
    old?.textures.forEach(this.#gpu.drop)
    const size = [Math.max(old?.size[0] ?? 0, Math.ceil(width / 128) * 128), Math.max(old?.size[1] ?? 0, Math.ceil(height / 128) * 128)] as const
    const { target } = this.#gpu, textures = [target(...size, HDR, 4), target(...size, DEPTH, 4), target(...size, HDR)]
    const [raw, depth, picture] = textures.map(texture => texture.createView()) as [GPUTextureView, GPUTextureView, GPUTextureView]
    this.#small = { size, textures }
    this.live = { raw, depth, picture }
  }
}

/** A picture that holds light, with facts beside it, so that the music can light what was kept. A last step lays it over the sky and the water, or readies it for the water to show. */
class Lit extends Picture {
  readonly #built: Built
  readonly #easel: Easel
  /** The mirror image, which the water shows. */
  readonly #water: Lit | undefined
  #targets!: ReturnType<Lit["targets"]>
  /** The group that shows what was kept, and the live picture it was made with. */
  #shown: { live: Easel["live"]; group: GPUBindGroup } | undefined
  /** How the next new picture is drawn. */
  look: Look = "silent"

  constructor(gpu: Gpu, scene: Scene, built: Built, easel: Easel, water?: Lit) {
    super(gpu, scene, !water)
    this.#built = built
    this.#easel = easel
    this.#water = water
  }

  get view(): GPUTextureView { return this.#targets.view }
  get depth() { return this.#targets.front }
  get #layers() { return this.#targets.layers }
  get turn() { return this.#layers.find(({ average }) => !average.done)?.average.turns ?? 0 }
  get done() { return this.#layers.every(({ average }) => average.done) }
  forget() { for (const { average } of this.#layers) average.turns = 0 }
  /** The lit crown shows in the lacquer, so the piano is drawn again while the tree wakes and falls asleep. */
  relight() { for (const { average, swaying } of this.#layers) if (swaying === false || !average.done) average.turns = 0 }

  protected make() {
    this.#easel.fit(this.size)
    this.#targets = this.targets()
    this.#shown = undefined
  }

  private targets() {
    const { groups, pipes } = this.#built, { bind } = this.gpu, { samples, sampled } = this.#easel, made = (format: GPUTextureFormat) => this.target(format).createView()
    const kept = (facts: boolean, swaying?: boolean) => {
      const views = [made(HDR), ...facts ? [made(FACTS)] : []], depth = made("r32float")
      return { swaying, views: [...views, depth], average: new Average(views, depth, { settle: facts ? pipes.settle : pipes.settleSolid, nearest: pipes.depth }, sampled.lit), prime: bind(groups.two, views[0]!, depth) }
    }
    // The tree sways while the camera rests, so it has a layer of its own that can be bent.
    const water = this.#water?.view, layers = water ? [kept(false, false), kept(true, true)] : [kept(true)]
    const near = water ? { silent: bind(groups.composeNear, samples.silent, samples.facts, water, samples.depth), lit: bind(groups.composeNear, samples.lit, samples.facts, water, samples.depth) } : sampled
    return { view: made(HDR), front: made(DEPTH), layers, near }
  }

  protected samples(): [GPURenderPassColorAttachment[], GPUTextureView] { return this.#into(this.look) }
  #into(look: Look): [GPURenderPassColorAttachment[], GPUTextureView] {
    const { silent, lit, facts, depth } = this.#easel.samples
    return [look === "lit" ? [fresh(lit), fresh(facts)] : [fresh(silent)], depth]
  }

  protected settle() {
    const { film, piano } = this.scene
    for (const { average, swaying } of this.#layers) {
      if (average.done) continue
      this.stand(...this.#into("lit"), this.see(this.mirrored ? VIEW.mirror : VIEW.still, swaying ? [] : piano.still, { kept: true, swaying })).end()
      average.add(film)
    }
  }

  protected resume() {
    const { film, lens } = this.scene, { prime } = this.#built.pipes[this.mirrored ? "liveBelow" : "live"]
    this.#easel.fitLive(lens)
    const [x, y, width, height] = (this.mirrored ? lens.below : lens.rect) as unknown as [number, number, number, number], { raw, depth, picture } = this.#easel.live
    if (!width || !height) return
    const on = film.pass([fresh(raw, picture)], depthOf(depth))
    on.setViewport(0, 0, width, height, 0, 1)
    on.setScissorRect(0, 0, width, height)
    film.fill(on, prime, this.#layers[0]!.prime)
    on.setViewport(-x, -y, ...this.size, 0, 1)
    return on
  }

  protected finish(on: GPURenderPassEncoder | undefined, anew: boolean) {
    on?.end()
    const { view, front, near } = this.#targets, pipes = this.#built.pipes[this.mirrored ? "water" : "compose"], last = this.pass([fresh(view)], depthOf(front), VIEW.straight)
    this.scene.film.fill(last, pipes[anew ? this.look : "kept"], anew ? near[this.look] : this.#kept())
    return last
  }

  #kept() {
    const { live } = this.#easel, { groups } = this.#built, { bind } = this.gpu, [first, second] = this.#layers
    if (this.#shown?.live !== live) {
      const group = second ? bind(groups.composeKept, ...first!.views, this.#water!.view, ...second.views, live.picture, live.depth) : bind(groups.kept, ...first!.views, live.picture, live.depth)
      this.#shown = { live, group }
    }
    return this.#shown.group
  }
}

/** Infinite Horizon. */
class Horizon implements Scene {
  readonly #gpu: Gpu
  readonly #built: Built
  readonly piano; readonly lens; readonly film; readonly glow; readonly pictures: readonly [mirror: Lit, straight: Lit]
  readonly #song: Song
  readonly #tree: Tree
  readonly #gather: (encoder: GPUCommandEncoder, last: boolean) => void
  readonly #embers: { group: GPUBindGroup; count: number; motes: number }
  readonly #sparks: GPUBindGroup
  readonly #petals: number
  #drifting!: GPUBindGroup
  #awake = 0
  #gathered = false
  #playing = false

  constructor(gpu: Gpu, quality: Quality, piano: Instrument, tree: Tree, sky: ImageBitmap[], grove: ImageBitmap[], layout: GPUBindGroupLayout, built: Built) {
    const { device, buffer, bind, pixels, cube } = gpu
    this.#gpu = gpu
    this.#built = built
    this.#tree = tree
    this.#petals = PETALS[quality]
    this.#song = new Song(gpu)
    this.piano = piano
    const lens = this.lens = new Lens(gpu)
    this.glow = new Glow(gpu, built.glow, TINTS, () => lens.sunInView)

    const air = noise(), wind = pixels(air.data, air.size), lamps = gpu.volume(tree.grid)
    const linear = { magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" } as const
    const tiled = device.createSampler({ ...linear, addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: 4 })
    const frame = { buffer: lens.buffer, size: 256 }, tune = { buffer: this.#song.tuneBuffer }
    this.film = new Film(gpu, bind(layout, frame, { buffer: lens.buffer, size: 128 }, { buffer: this.#song.routesBuffer }, tiled, device.createSampler(linear), cube(sky), cube(grove), wind, tune, lamps))
    const easel = new Easel(gpu, built.groups), mirror = new Lit(gpu, this, built, easel)
    this.pictures = [mirror, new Lit(gpu, this, built, easel, mirror)]
    this.#gather = lightGrid(gpu, tree.blocks, lamps, [{ binding: 0, resource: frame }, { binding: 3, resource: tiled }, { binding: 7, resource: wind }, { binding: 8, resource: tune }])

    this.#embers = { group: bind(built.groups.storage, { buffer: buffer(tree.embers, STORAGE) }), count: tree.embers.length / 4, motes: MOTES[quality] }
    this.#sparks = bind(built.groups.storage, { buffer: this.#song.sparksBuffer })
  }

  set onMoment(listener: (moment: Moment) => void) { this.#song.conductor.onMoment = listener }
  press(id: number, place: number, time: number) { this.#song.press(id, place, time) }
  release(id: number, time: number) { this.#song.conductor.release(id, time) }

  resized() {
    const [mirror, straight] = this.pictures
    this.#drifting = this.#gpu.bind(this.#built.groups.two, straight.depth, mirror.depth)
  }

  update(time: number, _: Sight, moved: boolean) {
    const [mirror, straight] = this.pictures, { encoder } = this.film, playing = this.#playing = this.#song.update(time), awake = MUSIC.uAwake.value
    if (awake !== this.#awake) for (const picture of this.pictures) picture.relight()
    this.#awake = awake
    this.lens.showing = playing
    const burning = playing && (MUSIC.uLamps.value > 0 || awake > 0)
    mirror.look = straight.look = burning || this.#gathered || playing && MUSIC.uSaps.value > 0 ? "lit" : "silent"
    if (burning || this.#gathered) this.#gather(encoder, !burning)
    this.#gathered = burning
    if (moved) this.#tree.sort(encoder, this.lens.eye)
    return { relit: false, busy: playing }
  }

  stand({ mirrored, kept, eye, planes, solids, swaying }: Seen): Standing {
    const { pipes } = this.#built, { look } = this.pictures[1], tree = this.#tree, shade = mirrored ? pipes.mirror[kept ? "lit" : look] : kept ? pipes.still : pipes.moving[look]
    const piano = (on: GPURenderPassEncoder) => this.piano.draw(on, shade.solid, solids)
    if (swaying === false) return { draw: piano }
    const wood = woodInView(tree.groups, planes, eye), cut = pipes.cut[mirrored ? "mirror" : kept ? "still" : "moving"]
    return {
      cut: on => tree.draw(on, cut, wood, mirrored),
      draw: on => {
        piano(on)
        tree.draw(on, shade, wood, mirrored)
      },
    }
  }

  live(on: GPURenderPassEncoder, { mirrored, solids }: Seen) { this.piano.draw(on, this.#built.pipes[mirrored ? "liveBelow" : "live"].solid, solids) }

  /** The embers, the mist and everything the music set loose. */
  loose(on: GPURenderPassEncoder, { mirrored, planes }: Seen) {
    const { pipes } = this.#built, { group, count, motes } = this.#embers, { kinds, routes } = this.#song
    on.setBindGroup(1, group)
    on.setPipeline(pipes.ember); on.draw(4, count)
    on.setPipeline(pipes.veil); on.draw(VEIL_CORNERS)
    on.setPipeline(pipes.mote); on.draw(4, motes)
    if (!this.#playing) return
    const draw = ({ shape, each, index, indices, alive, numbers, reach }: Kind, pipe: GPURenderPipeline, swims = false) => {
      if (!alive) return
      on.setPipeline(pipe)
      on.setVertexBuffer(0, shape)
      on.setVertexBuffer(1, each)
      on.setIndexBuffer(index, "uint32")
      if (!swims) return on.drawIndexed(indices, alive)
      for (const one of swimmersInView(numbers, alive, routes, planes, reach)) on.drawIndexed(indices, 1, 0, 0, one)
    }
    draw(kinds.notes, pipes.notes)
    draw(kinds.ribbons, pipes.ribbons)
    // The whale's far side first. In the mirror the sides change places.
    const [far, near] = mirrored ? [pipes.whaleNear, pipes.whaleFar] : [pipes.whaleFar, pipes.whaleNear]
    draw(kinds.whale, far, true)
    draw(kinds.whale, near, true)
    draw(kinds.koi, pipes.koi, true)
    on.setPipeline(pipes.sparks)
    on.setBindGroup(1, this.#sparks)
    this.#song.drawSparks(on)
  }

  /** The petals. */
  over(on: GPURenderPassEncoder) {
    on.setPipeline(this.#built.pipes.petals)
    on.setBindGroup(1, this.#drifting)
    // Every petal twice: once in the air, once in the water.
    on.draw(4, this.#petals * 2)
  }
}

/** The light the music throws on the tree, gathered in a grid of cells that the pictures look up. */
function lightGrid({ device, buffer, bind }: Gpu, blocks: Uint32Array, lamps: GPUTextureView, shared: GPUBindGroupEntry[]) {
  const about = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: compute, buffer: {} }, { binding: 3, visibility: compute, sampler: {} }, { binding: 7, visibility: compute, texture: {} }, { binding: 8, visibility: compute, buffer: {} },
  ] })
  const store = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: compute, storageTexture: { format: HDR, viewDimension: "3d" } }, { binding: 1, visibility: compute, buffer: { type: "read-only-storage" } },
  ] })
  const group = device.createBindGroup({ layout: about, entries: shared }), cells = bind(store, lamps, { buffer: buffer(blocks, STORAGE | COPY_DST) })
  // The grid is written here, so the shared declarations must not read it.
  const module = device.createShaderModule({ code: FRAME + COMMON.replace(/@group\(0\) @binding\(9\).*\n/, "") + GATHER }), layout = device.createPipelineLayout({ bindGroupLayouts: [about, store] })
  const [everywhere, seen] = [0, 1].map(SEEN => device.createComputePipeline({ layout, compute: { module, entryPoint: "gather", constants: { SEEN } } })) as [GPUComputePipeline, GPUComputePipeline]
  return (encoder: GPUCommandEncoder, last: boolean) => {
    const work = encoder.beginComputePass()
    work.setPipeline(last ? everywhere : seen)
    work.setBindGroup(0, group)
    work.setBindGroup(1, cells)
    work.dispatchWorkgroups(blocks.length / 4)
    work.end()
  }
}
