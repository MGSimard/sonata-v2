import type { Moment } from "../audio/ambience"
import { surfaceGrain } from "../../tools/open-grand/instrument/surface.mjs"
import { mechanism } from "../graphics/grand.mjs"
import { MUSIC } from "../graphics/music"
import type { Quality } from "../graphics/protocol"
import { noise } from "../graphics/scene"
import type { Point } from "../graphics/view"
import { COPY_DST, DEPTH, FrameTimer, HDR, INDEX, STORAGE, UNIFORM, VERTEX, type Gpu } from "./gpu"
import { grouped, inView, sides, swimmersInView, woodInView, type Group, type Run } from "./groups"
import { Lens, VIEW } from "./lens"
import { seatPianist } from "./pianist"
import { buildPipelines, FACTS, PACKED, type Built, type Look, type SolidPipes } from "./pipelines"
import COMMON from "./shaders/common.wgsl?raw"
import GATHER from "./shaders/gather.wgsl?raw"
import { Song, type Kind } from "./song"
import { GRID, plantTree, type Tree, type TreePipes } from "./tree"
import { loadFaces, loadWorld, type World } from "./world"

const PETALS: Record<Quality, number> = { low: 260, medium: 620, high: 1100 }
const MOTES: Record<Quality, number> = { low: 40, medium: 100, high: 170 }
/** Frames averaged into a parked picture. */
const STILL = 24
/** Milliseconds between pictures of a view where only the water, the clouds and the crown drift. The petals fall in every frame. */
const CALM = 49
/** Corners of the strip that draws the mist. */
const VEIL_CORNERS = 14
/** The glow's levels from sharp to wide, and their colours. */
const TINTS = [[.100, .088, .078], [.140, .100, .076], [.125, .074, .050], [.085, .044, .031], [.055, .026, .028], [.034, .0155, .027], [.021, .0120, .031]] as const
const LEVELS = TINTS.length

/** From the Pianist's own eyes, in first person, there is no Pianist to see. */
export interface Sight { eye: Point; target: Point; visible: number; firstPerson: boolean }

const fresh = (view: GPUTextureView, resolveTarget?: GPUTextureView): GPURenderPassColorAttachment => ({ view, resolveTarget, loadOp: "clear", storeOp: resolveTarget ? "discard" : "store", clearValue: [0, 0, 0, 0] })
const onto = (view: GPUTextureView): GPURenderPassColorAttachment => ({ view, loadOp: "load", storeOp: "store" })
const depthOf = (view: GPUTextureView, depthLoadOp: GPULoadOp = "clear"): GPURenderPassDepthStencilAttachment => ({ view, depthLoadOp, depthClearValue: 0, depthStoreOp: "store" })

export async function openHorizon(gpu: Gpu, quality: Quality, presses: Float32Array) {
  const loading = Promise.all([loadWorld(), loadFaces("horizon"), loadFaces("grove")])
  const tree = plantTree(gpu, quality), layout = gpu.device.createBindGroupLayout({ entries: commonLayout })
  const [[world, sky, grove], built] = await Promise.all([loading, buildPipelines(gpu, layout, tree, PETALS[quality])])
  return new Horizon(gpu, quality, presses, tree, world, sky, grove, layout, built)
}

const both = 3, compute = 4
const commonLayout: GPUBindGroupLayoutEntry[] = [
  { binding: 0, visibility: both, buffer: {} }, { binding: 1, visibility: both, buffer: { hasDynamicOffset: true } },
  { binding: 2, visibility: both, buffer: { type: "read-only-storage" } }, { binding: 3, visibility: both, sampler: {} }, { binding: 4, visibility: both, sampler: {} },
  { binding: 5, visibility: both, texture: { viewDimension: "cube" } }, { binding: 6, visibility: both, texture: { viewDimension: "cube" } },
  { binding: 7, visibility: both, texture: {} }, { binding: 8, visibility: both, buffer: {} }, { binding: 9, visibility: 2, texture: { viewDimension: "3d" } },
]

/** Draws Infinite Horizon. A moving camera draws everything anew; a parked one keeps pictures of what stands still. */
export class Horizon {
  readonly timer: FrameTimer | undefined
  readonly #gpu: Gpu
  readonly #built: Built
  readonly #lens = new Lens()
  readonly #song: Song
  readonly #tree: Tree
  readonly #shared: GPUBuffer
  readonly #common: GPUBindGroup
  readonly #piano: ReturnType<typeof placeSolids>
  readonly #action: ReturnType<typeof mechanism>
  readonly #poses: GPUBuffer
  readonly #sent: Float32Array
  readonly #play: ReturnType<typeof seatPianist>
  readonly #joints: GPUBuffer
  readonly #gather: (encoder: GPUCommandEncoder, last: boolean) => void
  readonly #embers: { group: GPUBindGroup; count: number; motes: number }
  readonly #sparks: GPUBindGroup
  readonly #petals: number
  #targets!: ReturnType<Horizon["makeTargets"]>
  #live: { size: [number, number]; textures: GPUTexture[]; raw: GPUTextureView; depth: GPUTextureView; picture: GPUTextureView } | undefined
  #size: [number, number] = [0, 0]
  #sight: Sight | undefined
  #encoder!: GPUCommandEncoder
  /** Frames of the piano's and the tree's pictures that are already averaged. */
  #solidTurns = 0
  #treeTurns = 0
  #awake = 0
  #posed = -1
  #gathered = false
  #lastDrawn = 0
  #waiting = 0
  #firstPass = true

  constructor(gpu: Gpu, quality: Quality, presses: Float32Array, tree: Tree, world: World, sky: ImageBitmap[], grove: ImageBitmap[], layout: GPUBindGroupLayout, built: Built) {
    const { device, buffer, room, bind, pixels, cube } = gpu
    this.#gpu = gpu
    this.#built = built
    this.#tree = tree
    this.#petals = PETALS[quality]
    this.timer = gpu.timed ? new FrameTimer(gpu) : undefined
    this.#song = new Song(gpu)
    this.#shared = room(this.#lens.data.byteLength, UNIFORM)
    this.#action = mechanism(world.parts, presses)
    const pose = this.#action.pose.image.data as Float32Array<ArrayBuffer>
    this.#poses = buffer(pose, STORAGE)
    this.#sent = pose.slice()
    this.#play = seatPianist(world.skeleton, presses)
    this.#joints = room(world.skeleton.joints.length * 64, STORAGE)
    this.#piano = placeSolids(gpu, world, built.groups.solid, this.#poses, this.#joints)

    const air = noise(), wind = pixels(air.data, air.size), lamps = gpu.volume(GRID)
    const linear = { magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" } as const
    const tiled = device.createSampler({ ...linear, addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: 4 })
    const frame = { buffer: this.#shared, size: 256 }, tune = { buffer: this.#song.tuneBuffer }
    this.#common = bind(layout, frame, { buffer: this.#shared, size: 80 }, { buffer: this.#song.routesBuffer }, tiled, device.createSampler(linear), cube(sky), cube(grove), wind, tune, lamps)
    this.#gather = lightGrid(gpu, tree.blocks, lamps, [{ binding: 0, resource: frame }, { binding: 3, resource: tiled }, { binding: 7, resource: wind }, { binding: 8, resource: tune }])

    this.#embers = { group: bind(built.groups.storage, { buffer: buffer(tree.embers, STORAGE) }), count: tree.embers.length / 4, motes: MOTES[quality] }
    this.#sparks = bind(built.groups.storage, { buffer: this.#song.sparksBuffer })
  }

  set onMoment(listener: (moment: Moment) => void) { this.#song.conductor.onMoment = listener }
  press(id: number, place: number, time: number) { this.#song.press(id, place, time) }
  release(id: number, time: number) { this.#song.conductor.release(id, time) }

  resize(width: number, height: number) {
    if (this.#size[0]) for (const texture of this.#targets.textures) texture.destroy()
    this.#size = [width, height]
    const { canvas } = this.#gpu.context
    canvas.width = width
    canvas.height = height
    this.#targets = this.makeTargets(width, height)
    // Everything kept is gone, so the next frame draws as if the camera moved.
    this.#sight = undefined
  }

  private makeTargets(width: number, height: number) {
    const { groups } = this.#built, { bind, target, light, buffer } = this.#gpu
    const textures: GPUTexture[] = []
    const made = (format: GPUTextureFormat, samples = 1, [w, h] = [width, height]) => {
      const texture = target(w, h, format, samples)
      textures.push(texture)
      return texture.createView()
    }
    // One set of samples serves both the water's mirror image and what stands above it, one after the other.
    const samples = { silent: made(PACKED, 4), lit: made(light, 4), facts: made(FACTS, 4), depth: made(DEPTH, 4) }
    const kept = {
      solid: made(HDR), solidDepth: made("r32float"), tree: made(HDR), treeFacts: made(FACTS), treeDepth: made("r32float"),
      mirror: made(HDR), mirrorFacts: made(FACTS), mirrorDepth: made("r32float"),
    }
    const water = made(HDR), waterDepth = made(DEPTH), picture = made(HDR), front = made(DEPTH), shown = made(this.#gpu.screen)

    const tall = (level: number): [number, number] => [Math.round(540 / 2 ** level * width / height), Math.round(540 / 2 ** level)]
    const down = TINTS.map((_, i) => made(light, 1, tall(i))), up = down.slice(1).map((_, i) => made(light, 1, tall(i))), shafts = made(light, 1, tall(1))
    const step = (level: number, tint: readonly number[] = [0, 0, 0], wide: readonly number[] = [1, 1, 1]) =>
      ({ buffer: buffer(new Float32Array([1 / tall(level)[0], 1 / tall(level)[1], 0, 0, ...tint, 0, ...wide, 0]), UNIFORM) })
    const { extract, shrink, grow } = this.#built.pipes
    const glow = [{ to: down[0]!, pipe: extract, group: bind(groups.glow, picture, picture, step(0)) }]
    for (let i = 1; i < LEVELS; i++) glow.push({ to: down[i]!, pipe: shrink, group: bind(groups.glow, down[i - 1]!, down[i - 1]!, step(i - 1)) })
    for (let i = LEVELS - 2; i >= 0; i--) {
      const widest = i === LEVELS - 2
      glow.push({ to: up[i]!, pipe: grow, group: bind(groups.glow, down[i]!, widest ? down[i + 1]! : up[i + 1]!, step(i + 1, TINTS[i], widest ? TINTS[LEVELS - 1] : undefined)) })
    }

    return {
      textures, samples, kept, water, waterDepth, picture, front, shown, glow, shafts,
      groups: {
        samples: { silent: bind(groups.samples, samples.silent, samples.facts, samples.depth), lit: bind(groups.samples, samples.lit, samples.facts, samples.depth) },
        near: { silent: bind(groups.composeNear, samples.silent, samples.facts, water, samples.depth), lit: bind(groups.composeNear, samples.lit, samples.facts, water, samples.depth) },
        prime: bind(groups.two, kept.solid, kept.solidDepth), primeBelow: bind(groups.two, kept.mirror, kept.mirrorDepth),
        shafts: bind(groups.one, down[2]!), finish: bind(groups.finish, picture, up[0]!, down[4]!, shafts),
        shown: bind(groups.one, shown), petals: bind(groups.two, front, waterDepth),
      },
    }
  }

  /** What the notes move gets a picture of its own, only as large as the part of the screen it can cover. It must fit both
   * views before the frame starts, because a texture that the frame already uses can't be replaced. */
  #fitLive() {
    const { rect, below } = this.#lens, old = this.#live, width = Math.max(rect[2]!, below[2]!), height = Math.max(rect[3]!, below[3]!)
    if (old && width <= old.size[0] && height <= old.size[1]) return
    old?.textures.forEach(texture => texture.destroy())
    const size: [number, number] = [Math.max(old?.size[0] ?? 0, Math.ceil(width / 128) * 128), Math.max(old?.size[1] ?? 0, Math.ceil(height / 128) * 128)]
    const { target } = this.#gpu, textures = [target(...size, HDR, 4), target(...size, DEPTH, 4), target(...size, HDR)]
    const [raw, depth, picture] = textures.map(texture => texture.createView()) as [GPUTextureView, GPUTextureView, GPUTextureView]
    this.#live = { size, textures, raw, depth, picture }
  }

  #pass(colorAttachments: GPURenderPassColorAttachment[], depthStencilAttachment?: GPURenderPassDepthStencilAttachment, last = false) {
    const timestampWrites = { ...(this.#firstPass ? this.timer?.begin() : undefined), ...(last ? this.timer?.end() : undefined) }
    this.#firstPass = false
    return this.#encoder.beginRenderPass({
      colorAttachments, depthStencilAttachment, timestampWrites: "querySet" in timestampWrites ? timestampWrites as GPURenderPassTimestampWrites : undefined,
    })
  }

  #fill(on: GPURenderPassEncoder, pipe: GPURenderPipeline, group: GPUBindGroup) {
    on.setPipeline(pipe)
    on.setBindGroup(0, this.#common, [VIEW.straight])
    on.setBindGroup(1, group)
    on.draw(3)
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
      const on = this.#pass([], depthOf(samples.depth))
      on.setBindGroup(0, this.#common, [view])
      if (mirrored) this.#onlyWater(on)
      this.#tree.draw(on, cut, wood, mirrored)
      on.end()
    }
    const on = this.#pass(look === "lit" ? [fresh(samples.lit), fresh(samples.facts)] : [fresh(samples.silent)], depthOf(samples.depth, wood ? "load" : "clear"))
    on.setBindGroup(0, this.#common, [view])
    if (mirrored) this.#onlyWater(on)
    this.#piano.draw(on, shade.solid, inView(solids, planes))
    if (wood) this.#tree.draw(on, shade, wood, mirrored)
    on.end()
  }

  /** Averages the samples just drawn into a kept picture. The first of its frames replaces what was there. */
  #settle(turn: number, picture: GPUTextureView, facts: GPUTextureView | null, depth: GPUTextureView) {
    const { pipes } = this.#built, group = this.#targets.groups.samples.lit, to = turn ? onto : fresh
    let on = this.#pass(facts ? [to(picture), to(facts)] : [to(picture)])
    on.setBlendConstant(Array<number>(4).fill(1 / (turn + 1)))
    this.#fill(on, facts ? pipes.settle : pipes.settleSolid, group)
    on.end()
    if (turn) return
    on = this.#pass([fresh(depth)])
    this.#fill(on, pipes.depth, group)
    on.end()
  }

  /** One more frame for each kept picture that hasn't settled yet. */
  #drawKept() {
    const { kept } = this.#targets, { still, mirror, cut } = this.#built.pipes, { instrument } = this.#piano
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
    const on = this.#pass([fresh(raw, picture)], depthOf(depth))
    on.setViewport(0, 0, width, height, 0, 1)
    on.setScissorRect(0, 0, width, height)
    this.#fill(on, prime, below ? groups.primeBelow : groups.prime)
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

  /** Sends the poses that changed since the last time, in runs of parts. */
  #sendPoses() {
    const pose = this.#action.pose.image.data as Float32Array<ArrayBuffer>, sent = this.#sent, parts = pose.length / 16
    let from = -1
    for (let part = 0; part <= parts; part++) {
      let changed = false
      if (part < parts) for (let k = part * 16; k < part * 16 + 16; k++) if (pose[k] !== sent[k]) { changed = true; sent[k] = pose[k]! }
      if (changed) { if (from < 0) from = part }
      else if (from >= 0) { this.#gpu.queue.writeBuffer(this.#poses, from * 64, pose, from * 16, (part - from) * 16); from = -1 }
    }
    this.#posed = this.#action.pose.version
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
    if (this.#waiting > 2) return false
    const now = performance.now(), moved = this.#look(sight), { queue, device } = this.#gpu, { pipes } = this.#built
    this.#action.update(time)
    const turned = this.#posed !== this.#action.pose.version, playing = this.#song.update(time)
    // The lit crown shows in the lacquer, so the piano is drawn again while the tree wakes and falls asleep.
    if (MUSIC.uAwake.value !== this.#awake) {
      this.#awake = MUSIC.uAwake.value
      this.#solidTurns = 0
      if (this.#treeTurns < STILL) this.#treeTurns = 0
    }
    this.#encoder = device.createCommandEncoder()
    this.#firstPass = true
    const settling = this.#solidTurns < STILL || this.#treeTurns < STILL
    if (!moved && !settling && !playing && !turned && now - this.#lastDrawn < CALM) {
      this.#lens.data[19] = time
      queue.writeBuffer(this.#shared, 76, this.#lens.data, 19, 1)
      this.#show(false)
      return true
    }
    this.#lastDrawn = now
    if (turned) this.#sendPoses()
    if (!sight.firstPerson) queue.writeBuffer(this.#joints, 0, this.#play(time, lively))
    this.#lens.aim(time, playing, moved ? 0 : this.#solidTurns < STILL ? this.#solidTurns : this.#treeTurns % STILL)
    queue.writeBuffer(this.#shared, 0, this.#lens.data)

    const burning = playing && (MUSIC.uLamps.value > 0 || MUSIC.uAwake.value > 0)
    const look: Look = burning || this.#gathered || playing && MUSIC.uSaps.value > 0 ? "lit" : "silent"
    if (burning || this.#gathered) this.#gather(this.#encoder, !burning)
    this.#gathered = burning
    if (moved) this.#tree.sort(this.#encoder, this.#lens.eye)
    const { instrument, pianist, action } = this.#piano, everything = [...instrument, ...sight.firstPerson ? [] : pianist, ...action]

    const { groups, water, waterDepth, picture, front } = this.#targets, inWater = this.#lens.waterFrom < 1
    if (moved) { if (inWater) this.#drawScene(look, VIEW.mirror, pipes.mirror[look], pipes.cut.mirror, everything) }
    else {
      this.#fitLive()
      if (settling) this.#drawKept()
      if (inWater) this.#drawLive(true, sight.firstPerson)
    }
    if (inWater) {
      const on = this.#pass([fresh(water)], depthOf(waterDepth))
      this.#onlyWater(on)
      this.#fill(on, moved ? pipes.water[look] : pipes.water.kept, moved ? groups.samples[look] : this.#keptMirror())
      this.#drawLoose(on, VIEW.water, playing)
      on.end()
    }
    if (moved) this.#drawScene(look, VIEW.still, pipes.moving[look], pipes.cut.moving, everything)
    else this.#drawLive(false, sight.firstPerson)

    const on = this.#pass([fresh(picture)], depthOf(front))
    this.#fill(on, moved ? pipes.compose[look] : pipes.compose.kept, moved ? groups.near[look] : this.#keptGroup())
    this.#drawLoose(on, VIEW.straight, playing)
    on.end()
    this.#drawGlow()
    if (!moved) {
      const on = this.#pass([fresh(this.#targets.shown)])
      this.#finish(on)
      on.end()
    }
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

  #drawGlow() {
    const { glow, shafts, groups } = this.#targets
    for (const { to, pipe, group } of glow) {
      const on = this.#pass([fresh(to)])
      this.#fill(on, pipe, group)
      on.end()
    }
    if (!this.#lens.sunInView) return
    const on = this.#pass([fresh(shafts)])
    this.#fill(on, this.#built.pipes.shafts, groups.shafts)
    on.end()
  }

  #finish(on: GPURenderPassEncoder) {
    const { sunny, shady } = this.#built.pipes
    this.#fill(on, this.#lens.sunInView ? sunny : shady, this.#targets.groups.finish)
  }

  /** The finished picture and the petals over it. In a calm frame this is all there is to draw. */
  #show(straight: boolean) {
    const { queue, context } = this.#gpu, { pipes } = this.#built, { groups } = this.#targets
    const on = this.#pass([fresh(context.getCurrentTexture().createView())], undefined, true)
    if (straight) this.#finish(on)
    else this.#fill(on, pipes.show, groups.shown)
    on.setPipeline(pipes.petals)
    on.setBindGroup(1, groups.petals)
    // Every petal twice: once in the air, once in the water.
    on.draw(4, this.#petals * 2)
    on.end()
    if (this.timer) this.timer.submit(queue, this.#encoder)
    else queue.submit([this.#encoder.finish()])
    this.#waiting++
    queue.onSubmittedWorkDone().then(() => { this.#waiting-- })
  }
}

/** The grand, its bench and the Pianist on the graphics card, in groups. */
function placeSolids({ buffer, bind, pixels, image }: Gpu, { position, normal, ids, tag, index, palette, porcelain, pinBank, plateRelief, pianistFrom, movingFrom, held }: World, layout: GPUBindGroupLayout, poses: GPUBuffer, joints: GPUBuffer) {
  const inWorld = (x: number, y: number, z: number) => [z, y - .0334, .2 - x] as const, sorted = new Uint32Array(index.length)
  const part = (from: number, to: number, most = 6000) => {
    const made = grouped(position, index.subarray(from, to), most, inWorld, from / 3)
    sorted.set(made.index, from)
    return made.groups
  }
  const instrument = part(0, pianistFrom), pianist = part(pianistFrom, movingFrom, Infinity), action = part(movingFrom, index.length)
  // The arms reach from one end of the keyboard to the other.
  for (const group of pianist) group.radius += .8
  const corners = [position, normal, ids, tag].map(data => buffer(data, VERTEX)), indices = buffer(sorted, INDEX)
  const grain = surfaceGrain().image as { data: Uint8Array; width: number }
  const group = bind(layout, { buffer: poses }, { buffer: buffer(palette, STORAGE) }, pixels(porcelain.data, porcelain.width), pixels(grain.data, grain.width), image(pinBank), image(plateRelief), { buffer: joints }, { buffer: buffer(held, STORAGE) })
  return {
    instrument, pianist, action,
    /** What the notes move, with the Pianist or without. */
    moving: (alone: boolean): Run[] => [[(alone ? movingFrom : pianistFrom) / 3, index.length / 3]],
    draw(on: GPURenderPassEncoder, pipe: GPURenderPipeline, runs: Run[]) {
      if (!runs.length) return
      on.setPipeline(pipe)
      on.setBindGroup(1, group)
      corners.forEach((data, i) => on.setVertexBuffer(i, data))
      on.setIndexBuffer(indices, "uint32")
      for (const [from, to] of runs) on.drawIndexed((to - from) * 3, 1, from * 3)
    },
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
  const module = device.createShaderModule({ code: COMMON.replace(/@group\(0\) @binding\(9\).*\n/, "") + GATHER }), layout = device.createPipelineLayout({ bindGroupLayouts: [about, store] })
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
