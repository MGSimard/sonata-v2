import type { Moment } from "../audio/ambience"
import { MUSIC } from "../graphics/music"
import type { Quality } from "../graphics/protocol"
import { blossomTexture } from "../graphics/blossom"
import { noise } from "../graphics/noise"
import { depthOf, Film, fresh, onto } from "./film"
import { Glow, type Tints } from "./glow"
import { COPY_DST, DEPTH, HDR, STORAGE, UNIFORM, type Gpu } from "./gpu"
import { inView, sides, swimmersInView, woodInView, type Group } from "./groups"
import type { Instrument } from "./instrument"
import { Lens, VIEW } from "./lens"
import { buildPipelines, FACTS, PACKED, type Built, type Look, type SolidPipes } from "./pipelines"
import COMMON from "./shaders/common.wgsl?raw"
import FRAME from "./shaders/frame.wgsl?raw"
import GATHER from "./shaders/gather.wgsl?raw"
import { Song, type Kind } from "./song"
import { growTree, plantTree, treeShader, type Tree, type TreePipes } from "./tree"
import { loadFaces } from "./world"
import type { SceneView, Sight } from "./view"

const PETALS: Record<Quality, number> = { low: 260, medium: 620, high: 1100 }
const MOTES: Record<Quality, number> = { low: 40, medium: 100, high: 170 }
/** Frames averaged into a parked picture. */
const STILL = 24
/** Milliseconds between pictures of a view where only the water, the clouds and the crown drift. The petals fall in every frame. */
const CALM = 49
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
  return new Horizon(gpu, quality, piano, plantTree(gpu, leaves, sprays, grown), sky, grove, layout, built)
}

const both = 3, compute = 4
const commonLayout: GPUBindGroupLayoutEntry[] = [
  { binding: 0, visibility: both, buffer: {} }, { binding: 1, visibility: both, buffer: { hasDynamicOffset: true } },
  { binding: 2, visibility: both, buffer: { type: "read-only-storage" } }, { binding: 3, visibility: both, sampler: {} }, { binding: 4, visibility: both, sampler: {} },
  { binding: 5, visibility: both, texture: { viewDimension: "cube" } }, { binding: 6, visibility: both, texture: { viewDimension: "cube" } },
  { binding: 7, visibility: both, texture: {} }, { binding: 8, visibility: both, buffer: {} }, { binding: 9, visibility: 2, texture: { viewDimension: "3d" } },
]

/** Draws Infinite Horizon. A moving camera draws everything anew; a parked one keeps pictures of what stands still. */
export class Horizon implements SceneView {
  readonly #gpu: Gpu
  readonly #built: Built
  readonly #lens = new Lens()
  readonly #song: Song
  readonly #tree: Tree
  readonly #shared: GPUBuffer
  readonly #common: GPUBindGroup
  readonly #film: Film
  readonly #piano: Instrument
  readonly #glow: Glow
  readonly #gather: (encoder: GPUCommandEncoder, last: boolean) => void
  readonly #embers: { group: GPUBindGroup; count: number; motes: number }
  readonly #sparks: GPUBindGroup
  readonly #petals: number
  #targets!: ReturnType<Horizon["makeTargets"]>
  #live: { size: [number, number]; textures: GPUTexture[]; raw: GPUTextureView; depth: GPUTextureView; picture: GPUTextureView } | undefined
  #size: [number, number] = [0, 0]
  #sight: Sight | undefined
  /** Frames of the piano's and the tree's pictures that are already averaged. */
  #solidTurns = 0
  #treeTurns = 0
  #awake = 0
  #gathered = false
  #lastDrawn = 0

  constructor(gpu: Gpu, quality: Quality, piano: Instrument, tree: Tree, sky: ImageBitmap[], grove: ImageBitmap[], layout: GPUBindGroupLayout, built: Built) {
    const { device, buffer, room, bind, pixels, cube } = gpu
    this.#gpu = gpu
    this.#built = built
    this.#tree = tree
    this.#petals = PETALS[quality]
    this.#song = new Song(gpu)
    this.#shared = room(this.#lens.data.byteLength, UNIFORM)
    this.#piano = piano
    this.#glow = new Glow(gpu, built.glow, TINTS)

    const air = noise(), wind = pixels(air.data, air.size), lamps = gpu.volume(tree.grid)
    const linear = { magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" } as const
    const tiled = device.createSampler({ ...linear, addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: 4 })
    const frame = { buffer: this.#shared, size: 256 }, tune = { buffer: this.#song.tuneBuffer }
    this.#common = bind(layout, frame, { buffer: this.#shared, size: 128 }, { buffer: this.#song.routesBuffer }, tiled, device.createSampler(linear), cube(sky), cube(grove), wind, tune, lamps)
    this.#film = new Film(gpu, this.#common)
    this.#gather = lightGrid(gpu, tree.blocks, lamps, [{ binding: 0, resource: frame }, { binding: 3, resource: tiled }, { binding: 7, resource: wind }, { binding: 8, resource: tune }])

    this.#embers = { group: bind(built.groups.storage, { buffer: buffer(tree.embers, STORAGE) }), count: tree.embers.length / 4, motes: MOTES[quality] }
    this.#sparks = bind(built.groups.storage, { buffer: this.#song.sparksBuffer })
  }

  get timer() { return this.#film.timer }
  set onMoment(listener: (moment: Moment) => void) { this.#song.conductor.onMoment = listener }
  press(id: number, place: number, time: number) { this.#song.press(id, place, time) }
  release(id: number, time: number) { this.#song.conductor.release(id, time) }

  resize(width: number, height: number) {
    if (this.#size[0]) for (const texture of this.#targets.textures) this.#gpu.drop(texture)
    this.#size = [width, height]
    const { canvas } = this.#gpu.context
    canvas.width = width
    canvas.height = height
    this.#targets = this.makeTargets(width, height)
    this.#glow.resize(width, height, this.#targets.picture)
    // Everything kept is gone, so the next frame draws as if the camera moved.
    this.#sight = undefined
  }

  private makeTargets(width: number, height: number) {
    const { groups } = this.#built, { bind, target, light } = this.#gpu
    const textures: GPUTexture[] = []
    const made = (format: GPUTextureFormat, samples = 1) => {
      const texture = target(width, height, format, samples)
      textures.push(texture)
      return texture.createView()
    }
    // One set of samples serves both the water's mirror image and what stands above it, one after the other.
    const samples = { silent: made(PACKED, 4), lit: made(light, 4), facts: made(FACTS, 4), depth: made(DEPTH, 4) }
    const kept = {
      solid: made(HDR), solidDepth: made("r32float"), tree: made(HDR), treeFacts: made(FACTS), treeDepth: made("r32float"),
      mirror: made(HDR), mirrorFacts: made(FACTS), mirrorDepth: made("r32float"),
    }
    const water = made(HDR), waterDepth = made(DEPTH), picture = made(HDR), front = made(DEPTH)

    return {
      textures, samples, kept, water, waterDepth, picture, front,
      groups: {
        samples: { silent: bind(groups.samples, samples.silent, samples.facts, samples.depth), lit: bind(groups.samples, samples.lit, samples.facts, samples.depth) },
        near: { silent: bind(groups.composeNear, samples.silent, samples.facts, water, samples.depth), lit: bind(groups.composeNear, samples.lit, samples.facts, water, samples.depth) },
        prime: bind(groups.two, kept.solid, kept.solidDepth), primeBelow: bind(groups.two, kept.mirror, kept.mirrorDepth),
        petals: bind(groups.two, front, waterDepth),
      },
    }
  }

  /** What the notes move gets a picture of its own, only as large as the part of the screen it can cover. It must fit both
   * views before the frame starts, because a texture that the frame already uses can't be replaced. */
  #fitLive() {
    const { rect, below } = this.#lens, old = this.#live, width = Math.max(rect[2]!, below[2]!), height = Math.max(rect[3]!, below[3]!)
    if (old && width <= old.size[0] && height <= old.size[1]) return
    old?.textures.forEach(texture => this.#gpu.drop(texture))
    const size: [number, number] = [Math.max(old?.size[0] ?? 0, Math.ceil(width / 128) * 128), Math.max(old?.size[1] ?? 0, Math.ceil(height / 128) * 128)]
    const { target } = this.#gpu, textures = [target(...size, HDR, 4), target(...size, DEPTH, 4), target(...size, HDR)]
    const [raw, depth, picture] = textures.map(texture => texture.createView()) as [GPUTextureView, GPUTextureView, GPUTextureView]
    this.#live = { size, textures, raw, depth, picture }
  }

  #onlyWater(on: GPURenderPassEncoder) {
    const [width, height] = this.#size, from = Math.min(height - 1, Math.floor(this.#lens.waterFrom * height))
    on.setScissorRect(0, from, width, height - from)
  }

  /** Draws solids and the tree into the samples. The tree's depth goes first, so only what shows is shaded. */
  #drawScene(look: Look, view: number, shade: TreePipes & SolidPipes, cut: TreePipes | null, solids: Group[]) {
    const { samples } = this.#targets, { eye } = this.#lens, mirrored = view === VIEW.mirror, planes = sides(this.#lens.camera(view))
    const wood = cut && woodInView(this.#tree.groups, planes, mirrored ? [eye[0], -eye[1], eye[2]] : eye)
    if (wood) {
      const on = this.#film.pass([], depthOf(samples.depth))
      on.setBindGroup(0, this.#common, [view])
      if (mirrored) this.#onlyWater(on)
      this.#tree.draw(on, cut, wood, mirrored)
      on.end()
    }
    const on = this.#film.pass(look === "lit" ? [fresh(samples.lit), fresh(samples.facts)] : [fresh(samples.silent)], depthOf(samples.depth, wood ? "load" : "clear"))
    on.setBindGroup(0, this.#common, [view])
    if (mirrored) this.#onlyWater(on)
    this.#piano.draw(on, shade.solid, inView(solids, planes))
    if (wood) this.#tree.draw(on, shade, wood, mirrored)
    on.end()
  }

  /** Averages the samples just drawn into a kept picture. The first of its frames replaces what was there. */
  #settle(turn: number, picture: GPUTextureView, facts: GPUTextureView | null, depth: GPUTextureView) {
    const { pipes } = this.#built, group = this.#targets.groups.samples.lit, to = turn ? onto : fresh
    let on = this.#film.pass(facts ? [to(picture), to(facts)] : [to(picture)])
    on.setBlendConstant(Array<number>(4).fill(1 / (turn + 1)))
    this.#film.fill(on, facts ? pipes.settle : pipes.settleSolid, group)
    on.end()
    if (turn) return
    on = this.#film.pass([fresh(depth)])
    this.#film.fill(on, pipes.depth, group)
    on.end()
  }

  /** One more frame for each kept picture that hasn't settled yet. */
  #drawKept() {
    const { kept } = this.#targets, { still, mirror, cut } = this.#built.pipes, { still: instrument } = this.#piano
    if (this.#solidTurns < STILL) {
      this.#drawScene("lit", VIEW.still, still, null, instrument)
      this.#settle(this.#solidTurns++, kept.solid, null, kept.solidDepth)
    }
    if (this.#treeTurns === STILL) return
    this.#drawScene("lit", VIEW.still, still, cut.still, [])
    this.#settle(this.#treeTurns, kept.tree, kept.treeFacts, kept.treeDepth)
    if (this.#lens.waterFrom < 1) {
      this.#drawScene("lit", VIEW.mirror, mirror.lit, cut.mirror, instrument)
      this.#settle(this.#treeTurns, kept.mirror, kept.mirrorFacts, kept.mirrorDepth)
    }
    this.#treeTurns++
  }

  /** What the notes move over the kept picture, or `below` it in the water. Both use the same targets, one after the other. */
  #drawLive(below: boolean, firstPerson: boolean) {
    const { prime, solid } = below ? this.#built.pipes.liveBelow : this.#built.pipes.live, { groups } = this.#targets
    const [x, y, width, height] = (below ? this.#lens.below : this.#lens.rect) as unknown as [number, number, number, number]
    if (!width || !height) return
    const { raw, depth, picture } = this.#live!
    const on = this.#film.pass([fresh(raw, picture)], depthOf(depth))
    on.setViewport(0, 0, width, height, 0, 1)
    on.setScissorRect(0, 0, width, height)
    this.#film.fill(on, prime, below ? groups.primeBelow : groups.prime)
    on.setBindGroup(0, this.#common, [below ? VIEW.water : VIEW.straight])
    on.setViewport(-x, -y, this.#size[0], this.#size[1], 0, 1)
    this.#piano.draw(on, solid, this.#piano.moving(firstPerson))
    on.end()
  }

  /** The embers, the mist and everything the music set loose, over a picture whose depth is known. */
  #drawLoose(on: GPURenderPassEncoder, view: number, playing: boolean) {
    const { pipes } = this.#built, { group, count, motes } = this.#embers, { kinds, routes } = this.#song
    on.setBindGroup(0, this.#common, [view])
    on.setBindGroup(1, group)
    on.setPipeline(pipes.ember); on.draw(4, count)
    on.setPipeline(pipes.veil); on.draw(VEIL_CORNERS)
    on.setPipeline(pipes.mote); on.draw(4, motes)
    if (!playing) return
    const planes = sides(this.#lens.camera(view))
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
    const [far, near] = view === VIEW.water ? [pipes.whaleNear, pipes.whaleFar] : [pipes.whaleFar, pipes.whaleNear]
    draw(kinds.whale, far, true)
    draw(kinds.whale, near, true)
    draw(kinds.koi, pipes.koi, true)
    on.setPipeline(pipes.sparks)
    on.setBindGroup(1, this.#sparks)
    this.#song.drawSparks(on)
  }

  /** Whether the view changed since the last picture. */
  #look(sight: Sight) {
    const old = this.#sight
    if (old && old.visible === sight.visible && old.firstPerson === sight.firstPerson && sight.eye.every((v, i) => v === old.eye[i]) && sight.target.every((v, i) => v === old.target[i])) return false
    this.#sight = sight
    this.#lens.look(sight.eye, sight.target, this.#size, sight.visible, sight.firstPerson)
    this.#solidTurns = this.#treeTurns = 0
    return true
  }

  /** Draws one frame. `lively` is how much the Pianist sways, from 0 to 1. Returns false when it left the frame out, because the graphics card is still busy with the last ones. */
  draw(time: number, sight: Sight, lively: number) {
    if (this.#film.busy) return false
    const now = performance.now(), moved = this.#look(sight), { queue } = this.#gpu, { pipes } = this.#built
    const turned = this.#piano.update(time), playing = this.#song.update(time)
    // The lit crown shows in the lacquer, so the piano is drawn again while the tree wakes and falls asleep.
    if (MUSIC.uAwake.value !== this.#awake) {
      this.#awake = MUSIC.uAwake.value
      this.#solidTurns = 0
      if (this.#treeTurns < STILL) this.#treeTurns = 0
    }
    this.#film.begin()
    const settling = this.#solidTurns < STILL || this.#treeTurns < STILL
    if (!moved && !settling && !playing && !turned && now - this.#lastDrawn < CALM) {
      this.#lens.data[19] = time
      queue.writeBuffer(this.#shared, 76, this.#lens.data, 19, 1)
      this.#show(false)
      return true
    }
    this.#lastDrawn = now
    this.#piano.send()
    if (!sight.firstPerson) this.#piano.play(time, lively)
    this.#lens.aim(time, playing, moved ? 0 : this.#solidTurns < STILL ? this.#solidTurns : this.#treeTurns % STILL)
    queue.writeBuffer(this.#shared, 0, this.#lens.data)

    const burning = playing && (MUSIC.uLamps.value > 0 || MUSIC.uAwake.value > 0)
    const look: Look = burning || this.#gathered || playing && MUSIC.uSaps.value > 0 ? "lit" : "silent"
    if (burning || this.#gathered) this.#gather(this.#film.encoder, !burning)
    this.#gathered = burning
    if (moved) this.#tree.sort(this.#film.encoder, this.#lens.eye)
    const { still: instrument, pianist, action } = this.#piano, everything = [...instrument, ...sight.firstPerson ? [] : pianist, ...action]

    const { groups, water, waterDepth, picture, front } = this.#targets, inWater = this.#lens.waterFrom < 1
    if (moved) { if (inWater) this.#drawScene(look, VIEW.mirror, pipes.mirror[look], pipes.cut.mirror, everything) }
    else {
      this.#fitLive()
      if (settling) this.#drawKept()
      if (inWater) this.#drawLive(true, sight.firstPerson)
    }
    if (inWater) {
      const on = this.#film.pass([fresh(water)], depthOf(waterDepth))
      this.#onlyWater(on)
      this.#film.fill(on, moved ? pipes.water[look] : pipes.water.kept, moved ? groups.samples[look] : this.#keptMirror())
      this.#drawLoose(on, VIEW.water, playing)
      on.end()
    }
    if (moved) this.#drawScene(look, VIEW.still, pipes.moving[look], pipes.cut.moving, everything)
    else this.#drawLive(false, sight.firstPerson)

    const on = this.#film.pass([fresh(picture)], depthOf(front))
    this.#film.fill(on, moved ? pipes.compose[look] : pipes.compose.kept, moved ? groups.near[look] : this.#keptGroup())
    this.#drawLoose(on, VIEW.straight, playing)
    on.end()
    this.#glow.draw(this.#film, this.#lens.sunInView)
    if (!moved) this.#glow.keep(this.#film, this.#lens.sunInView)
    this.#show(moved)
    return true
  }

  #keptGroup() {
    const { kept, water } = this.#targets
    return this.#gpu.bind(this.#built.groups.composeKept, kept.solid, kept.solidDepth, water, kept.tree, kept.treeFacts, kept.treeDepth, this.#live!.picture, this.#live!.depth)
  }

  #keptMirror() {
    const { kept } = this.#targets
    return this.#gpu.bind(this.#built.groups.kept, kept.mirror, kept.mirrorFacts, kept.mirrorDepth, this.#live!.picture, this.#live!.depth)
  }

  /** The finished picture and the petals over it. In a calm frame this is all there is to draw. */
  #show(straight: boolean) {
    const film = this.#film
    const on = this.#film.pass([fresh(this.#gpu.context.getCurrentTexture().createView())], undefined, true)
    if (straight) this.#glow.finish(film, on, this.#lens.sunInView)
    else this.#glow.show(film, on)
    on.setPipeline(this.#built.pipes.petals)
    on.setBindGroup(1, this.#targets.groups.petals)
    // Every petal twice: once in the air, once in the water.
    on.draw(4, this.#petals * 2)
    on.end()
    film.submit()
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
