import type { Moment } from "../../audio/ambience"
import { PULSES, type Pulse, type SkyState } from "../../graphics/aurora"
import type { Quality } from "../../graphics/protocol"
import { PLACE } from "../../graphics/reflection"
import { noise } from "../../graphics/scene"
import { WinterMusic } from "../../graphics/winter-music"
import { depthOf, Film, fresh, onto } from "../film"
import { Glow, type Tints } from "../glow"
import { DEPTH, HDR, INDEX, UNIFORM, type Gpu } from "../gpu"
import { inView, sides, type Run } from "../groups"
import { Instrument } from "../instrument"
import { Lens, VIEW } from "../lens"
import type { SceneView, Sight } from "../view"
import { loadWorld } from "../world"
import { Cameras } from "./cameras"
import { buildPipelines, commonLayout, type Built } from "./pipelines"
import { flakes, loadIce, plantForest, layRocks, laySnow, standLantern, viewOf } from "./place"
import { shadowCameras, traceShadows } from "./shadows"

/** Frames averaged into a parked picture. */
const STILL = 24
/** Milliseconds between pictures while nothing plays. The snow falls in every frame. */
const CALM = 49
/** Seconds after a note in which the Pianist and the piano may still move. */
const LINGERS = 4
/** Gold around the lantern and the moon, fading to a cold blue veil. */
const TINTS: Tints = [[.100, .090, .078], [.130, .100, .068], [.115, .078, .045], [.075, .052, .032], [.040, .036, .040], [.024, .030, .046], [.016, .024, .042]]
/** Quads along and up each of the aurora's bands. */
const WEAVE = [3200, 22] as const
/** The ice never needs a sharper picture of the clearing than these sizes hold. */
const MIRROR_LEVELS = 5

export async function openWinter(gpu: Gpu, quality: Quality, presses: Float32Array) {
  const layout = gpu.device.createBindGroupLayout({ entries: commonLayout }), building = buildPipelines(gpu, layout)
  const three = gpu.layout("picture", "picture", "picture"), two = gpu.layout("picture", "picture")
  const [built, world, ice, rocks, lantern, forest] = await Promise.all([building, loadWorld(), loadIce(gpu), layRocks(gpu, three), standLantern(gpu), plantForest(gpu, three, two)])
  const things = { ice, rocks, lantern, forest, snow: laySnow(gpu, quality), flakes: flakes(gpu, quality), piano: new Instrument(gpu, world, built.groups.solid, presses) }
  return new Winter(gpu, quality, layout, built, things)
}
interface Things {
  ice: Awaited<ReturnType<typeof loadIce>>; rocks: Awaited<ReturnType<typeof layRocks>>; lantern: Awaited<ReturnType<typeof standLantern>>
  forest: Awaited<ReturnType<typeof plantForest>>; snow: ReturnType<typeof laySnow>; flakes: ReturnType<typeof flakes>; piano: Instrument
}

/** Draws the winter clearing at night. A moving camera and a changing sky draw everything anew. Otherwise what stands still is kept, and only the ice and what moves are drawn over it. */
export class Winter implements SceneView {
  onMoment: (moment: Moment) => void = () => {}
  readonly #gpu: Gpu
  readonly #built: Built
  readonly #things: Things
  readonly #film: Film
  readonly #glow: Glow
  readonly #lens = new Lens()
  readonly #music = new WinterMusic()
  readonly #common: GPUBindGroup
  readonly #shared: GPUBuffer
  readonly #night: GPUBuffer
  /** How the cold lights stand: two colours, then the moon, whether the aurora shows, how far it has opened, and the snow's clock. */
  readonly #sky = new Float32Array(12)
  readonly #drawSky: (time: number, sky: SkyState, pulses: Pulse[]) => void
  readonly #held = new Set<number>()
  #targets!: ReturnType<Winter["makeTargets"]>
  #size: [number, number] = [0, 0]
  #sight: Sight | undefined
  /** Frames of the parked picture that are already averaged. */
  #turns = 0
  #moon = -1
  #calm: boolean | undefined
  #lastNote = -100
  #lastDrawn = 0

  constructor(gpu: Gpu, quality: Quality, layout: GPUBindGroupLayout, built: Built, things: Things) {
    const { device, room, bind, pixels, target, levelsOf } = gpu, { groups, pipes } = built
    this.#gpu = gpu
    this.#built = built
    this.#things = things
    this.#shared = room(this.#lens.data.byteLength, UNIFORM)
    this.#night = room(this.#sky.byteLength, UNIFORM)

    const cameras = new Cameras(), around = cameras.cube(PLACE as [number, number, number]), at = shadowCameras(cameras), fixed = cameras.buffer(gpu)
    const cube = (size: number) => target(size, size, HDR, 1, { layers: 6, levels: levelsOf(size) })
    const wide = quality === "low" ? 1024 : 2048, ground = { low: 1024, medium: 1536, high: 2048 }[quality]
    const environment = cube(256), clearing = cube(512), curtains = target(wide, wide, HDR, 1, { levels: levelsOf(wide) }), shadows = target(ground, ground, HDR, 1, { levels: levelsOf(ground) })
    const whole = (texture: GPUTexture) => texture.createView({ dimension: texture.depthOrArrayLayers === 6 ? "cube" : "2d" })
    const dark = { cube: whole(target(1, 1, HDR, 1, { layers: 6 })), flat: whole(target(1, 1, HDR)) }
    const air = noise(), wind = pixels(air.data, air.size), linear = { magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" } as const
    const tiled = device.createSampler({ ...linear, addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: 8 }), edge = device.createSampler(linear)
    /** A picture can't be read while it is drawn, so each stage sees only what is finished. */
    const common = (views: GPUBuffer, sky: GPUTextureView, photograph: GPUTextureView, aurora: GPUTextureView, shade: GPUTextureView) =>
      bind(layout, { buffer: this.#shared, size: 256 }, { buffer: views, size: 128 }, { buffer: this.#night }, tiled, edge, sky, photograph, wind, aurora, shade)
    this.#common = common(this.#shared, whole(environment), whole(clearing), whole(curtains), whole(shadows))
    const blind = common(fixed, dark.cube, dark.cube, dark.flat, dark.flat), underAurora = common(fixed, dark.cube, dark.cube, whole(curtains), dark.flat), underSky = common(fixed, whole(environment), dark.cube, dark.flat, dark.flat)
    const film = this.#film = new Film(gpu, this.#common)
    this.#glow = new Glow(gpu, built.glow, TINTS)

    const face = (texture: GPUTexture, side: number) => texture.createView({ dimension: "2d", baseArrayLayer: side, arrayLayerCount: 1, baseMipLevel: 0, mipLevelCount: 1 })
    const skySides = Array.from({ length: 6 }, (_, side) => face(environment, side)), shrinkSky = gpu.shrinker(environment), shrinkCurtains = gpu.shrinker(curtains)
    const drawEnvironment = () => {
      skySides.forEach((side, i) => {
        const on = film.pass([fresh(side)])
        on.setBindGroup(0, underAurora, [(around + i) * 256])
        on.setPipeline(pipes.skyAlone)
        on.draw(3)
        on.end()
      })
      shrinkSky(film.encoder)
    }
    const woven = target(wide, wide, HDR, 4).createView(), curtainSide = face(curtains, 0), state = new Float32Array(4 + PULSES * 4), waves = room(state.byteLength, UNIFORM), waving = bind(groups.curtains, { buffer: waves })
    const [columns, rows] = WEAVE, weave = new Uint32Array(columns * rows * 6)
    for (let i = 0, k = 0; i < columns; i++) for (let j = 0; j < rows; j++, k += 6) {
      const a = i * (rows + 1) + j, b = a + rows + 1
      weave.set([a, b, a + 1, b, b + 1, a + 1], k)
    }
    const threads = gpu.buffer(weave, INDEX)
    const drawAurora = (time: number, { open, active }: SkyState, pulses: Pulse[]) => {
      state.fill(0)
      state.set([time, open, active])
      pulses.forEach(({ start, place, power }, i) => state.set([time - start, place, power], 4 + i * 4))
      gpu.queue.writeBuffer(waves, 0, state)
      const on = film.pass([fresh(woven, curtainSide)])
      on.setBindGroup(0, blind, [0])
      on.setBindGroup(1, waving)
      on.setPipeline(pipes.curtain)
      on.setIndexBuffer(threads, "uint32")
      on.drawIndexed(weave.length, 5)
      on.end()
      shrinkCurtains(film.encoder)
    }
    this.#drawSky = (time, sky, pulses) => {
      if (sky.open > 0) drawAurora(time, sky, pulses)
      drawEnvironment()
    }

    // The piano and the Pianist mirror the clearing as it stands without them, under a sky with neither moon nor aurora, because those come and go.
    film.begin()
    drawEnvironment()
    const samples = target(512, 512, HDR, 4), depths = target(512, 512, DEPTH, 4), raw = samples.createView(), depth = depths.createView(), bare = bind(groups.three, things.ice.relief, things.ice.layers, dark.flat)
    for (let i = 0; i < 6; i++) {
      const camera = around + i, on = film.pass([fresh(raw, face(clearing, i))], depthOf(depth))
      on.setBindGroup(0, underSky, [camera * 256])
      things.rocks(on, pipes.mirrored.stone, pipes.mirrored.cap)
      things.forest.draw(on, pipes.forestInCube, viewOf(cameras.eyes[camera]!, cameras.matrix(camera)))
      things.forest.drawCards(on, pipes.cards, false)
      on.setBindGroup(1, bare)
      things.snow(on, pipes.groundInCube)
      on.setPipeline(pipes.heavens)
      on.draw(3)
      on.end()
    }
    gpu.shrinker(clearing)(film.encoder)
    const traced = traceShadows(gpu, built, film, shadows, { cameras, at, common: blind, ...things })
    // Drawn once now, so its first appearance doesn't stall the picture.
    drawAurora(0, { moon: 0, open: 1, active: 1 }, [])
    film.submit()
    traced()
    samples.destroy()
    depths.destroy()
  }

  get timer() { return this.#film.timer }

  press(id: number, place: number, time: number) {
    this.#held.add(id)
    this.#lastNote = time
    this.#music.press(id, place, time)
  }

  release(id: number, time: number) {
    this.#held.delete(id)
    this.#lastNote = time
    this.#music.release(id, time)
  }

  resize(width: number, height: number) {
    if (this.#size[0]) for (const texture of this.#targets.textures) texture.destroy()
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
    const { groups } = this.#built, { bind, target, shrinker } = this.#gpu, textures: GPUTexture[] = []
    const texture = (...[w, h, format, samples, more]: Parameters<typeof target>) => {
      const made = target(w, h, format, samples, more)
      textures.push(made)
      return made
    }
    const made = (format: GPUTextureFormat, samples = 1) => texture(width, height, format, samples).createView()
    const raw = made(HDR, 4), depth = made(DEPTH, 4), picture = made(HDR), kept = { picture: made(HDR), share: made("r16float"), depth: made("r32float") }
    // The ice always blurs what it mirrors, so half the size is enough.
    const half: [number, number] = [Math.ceil(width / 2), Math.ceil(height / 2)], sheet = () => {
      const colour = texture(...half, HDR, 4, { copied: true }), depth = texture(...half, DEPTH, 4, { copied: true })
      return { colour, depth, raw: colour.createView(), depths: depth.createView() }
    }
    const mirror = texture(...half, HDR, 1, { levels: MIRROR_LEVELS })
    return {
      textures, raw, depth, picture, kept,
      mirror: { size: half, live: sheet(), kept: sheet(), resolved: mirror.createView({ baseMipLevel: 0, mipLevelCount: 1 }), shrink: shrinker(mirror) },
      groups: {
        ice: bind(groups.three, this.#things.ice.relief, this.#things.ice.layers, mirror.createView()), samples: bind(groups.samples, raw, depth),
        prime: bind(groups.prime, kept.picture, kept.share, kept.depth), flakes: bind(groups.flakes, depth),
      },
    }
  }

  /** Whether the view changed since the last picture. */
  #look(sight: Sight) {
    const old = this.#sight
    if (old && old.visible === sight.visible && old.firstPerson === sight.firstPerson && sight.eye.every((v, i) => v === old.eye[i]) && sight.target.every((v, i) => v === old.target[i])) return false
    this.#sight = sight
    this.#lens.look(sight.eye, sight.target, this.#size, sight.visible, sight.firstPerson)
    return true
  }

  /** Moonlight gives way to the aurora's, which comes from the whole sky, and everything in the clearing shares the two. Returns whether they changed. */
  #light(time: number, sky: SkyState, pulses: Pulse[]) {
    const { moon, open, active } = sky
    if (!open && moon === this.#moon) return false
    // The frame after the aurora has gone sets the moonlight once more.
    this.#moon = open ? -1 : moon
    const glow = open * (.25 + .75 * active) * (.92 + .08 * Math.sin(time * .7) * Math.sin(time * .31))
    const shift = (base: number[], lit: number[]) => base.map((v, i) => lit[i]! * moon + v * .22 + [.010, .046, .034][i]! * glow - v)
    this.#sky.set(shift([.035, .050, .110], [.105, .142, .225]), 0)
    this.#sky.set(shift([.020, .030, .068], [.016, .026, .050]), 4)
    this.#sky.set([moon, open ? 1 : 0, open], 8)
    this.#drawSky(time, sky, pulses)
    return true
  }

  draw(time: number, sight: Sight, lively: number) {
    const film = this.#film, { queue } = this.#gpu, { piano } = this.#things, lens = this.#lens
    if (film.busy) return false
    const now = performance.now(), moved = this.#look(sight), turned = piano.update(time), sky = this.#music.update(time), calm = !this.#music.hushed && sky.moon > .95
    if (calm !== this.#calm) {
      this.#calm = calm
      this.onMoment({ kind: "winter", calm })
    }
    film.begin()
    const anew = this.#light(time, sky, sky.pulses) || moved
    this.#sky[11] = sky.fall
    queue.writeBuffer(this.#night, 0, this.#sky)
    if (anew) this.#turns = 0
    const playing = this.#held.size > 0 || time - this.#lastNote < LINGERS
    if (!anew && !turned && !playing && this.#turns === STILL && now - this.#lastDrawn < CALM) {
      lens.data[19] = time
      queue.writeBuffer(this.#shared, 76, lens.data, 19, 1)
      this.#show(false)
      return true
    }
    this.#lastDrawn = now
    piano.send()
    if (!sight.firstPerson) piano.play(time, lively)
    lens.aim(time, false, anew || this.#turns === STILL ? 0 : this.#turns)
    queue.writeBuffer(this.#shared, 0, lens.data)

    if (lens.waterFrom < 1) this.#drawMirror(anew, sight.firstPerson)
    const { raw, depth, picture, groups } = this.#targets, { pipes } = this.#built
    if (!anew && this.#turns < STILL) this.#settle()
    const on = film.pass([fresh(raw, picture)], depthOf(depth))
    if (anew) this.#drawStanding(on, VIEW.straight, pipes.ground, this.#playing(sight.firstPerson, true))
    else {
      film.fill(on, pipes.paint, groups.prime)
      film.fill(on, pipes.stand, groups.prime)
      on.setBindGroup(1, groups.ice)
      this.#things.snow(on, pipes.ice)
      piano.draw(on, pipes.straight.solid, piano.moving(sight.firstPerson))
    }
    this.#drawLantern(on, pipes.straight, true)
    on.end()
    this.#glow.draw(film, false)
    if (!anew) this.#glow.keep(film, false)
    this.#show(anew)
    return true
  }

  /** The piano's groups in view, with or without what the notes move. */
  #playing(firstPerson: boolean, whole: boolean, view = VIEW.straight): Run[] {
    const { still, pianist, action } = this.#things.piano
    return inView(whole ? [...still, ...firstPerson ? [] : pianist, ...action] : still, sides(this.#lens.camera(view)))
  }

  /** All that stands in the clearing, except the lantern, which flickers. */
  #drawStanding(on: GPURenderPassEncoder, view: number, ground: GPURenderPipeline, solids: Run[]) {
    const { piano, rocks, forest, snow } = this.#things, { pipes } = this.#built, { eye } = this.#lens
    on.setBindGroup(0, this.#common, [view])
    piano.draw(on, pipes.straight.solid, solids)
    rocks(on, pipes.straight.stone, pipes.straight.cap)
    forest.draw(on, pipes.forest, viewOf(eye, this.#lens.camera(view)))
    forest.drawCards(on, pipes.cards, false)
    on.setBindGroup(1, this.#targets.groups.ice)
    snow(on, ground)
    on.setPipeline(pipes.heavens)
    on.draw(3)
  }

  /** The lantern, with its pool of light if the ice under it is in the picture. */
  #drawLantern(on: GPURenderPassEncoder, { metal, brass, glass }: Built["pipes"]["straight"], pool: boolean) {
    const { pipes } = this.#built, { lantern } = this.#things
    lantern(on, metal, "Metal")
    lantern(on, brass, "Brass")
    if (pool) { on.setPipeline(pipes.pool); on.draw(4) }
    on.setPipeline(pipes.halo)
    on.draw(4)
    lantern(on, glass, "Glass")
  }

  /** One more frame for the parked picture, which leaves the ice open. */
  #settle() {
    const film = this.#film, { raw, depth, kept, groups } = this.#targets, { pipes } = this.#built, turn = this.#turns++
    let on = film.pass([fresh(raw)], depthOf(depth))
    this.#drawStanding(on, VIEW.still, pipes.groundKept, this.#playing(false, false, VIEW.still))
    on.end()
    const to = turn ? onto : fresh
    on = film.pass([to(kept.picture), to(kept.share)])
    on.setBlendConstant(Array<number>(4).fill(1 / (turn + 1)))
    film.fill(on, pipes.settle, groups.samples)
    on.end()
    if (turn) return
    on = film.pass([fresh(kept.depth)])
    film.fill(on, pipes.nearest, groups.samples)
    on.end()
  }

  /** The clearing upside down, for the ice to mirror. */
  #drawMirror(anew: boolean, firstPerson: boolean) {
    const film = this.#film, { pipes } = this.#built, { size: [width, height], live, kept, resolved, shrink } = this.#targets.mirror, { piano, rocks, forest, flakes } = this.#things
    const from = Math.min(height - 1, Math.floor(this.#lens.waterFrom * height)), view = VIEW.water
    const begin = (colour: GPURenderPassColorAttachment, depth: GPURenderPassDepthStencilAttachment) => {
      const on = film.pass([colour], depth)
      on.setScissorRect(0, from, width, height - from)
      on.setBindGroup(0, this.#common, [view])
      return on
    }
    const standing = (on: GPURenderPassEncoder, solids: Run[]) => {
      piano.draw(on, pipes.mirrored.solid, solids)
      rocks(on, pipes.mirrored.stone, pipes.mirrored.cap)
      forest.drawCards(on, pipes.cards, true)
      on.setPipeline(pipes.heavens)
      on.draw(3)
    }
    if (!anew) {
      if (!this.#turns) {
        const on = begin(fresh(kept.raw), depthOf(kept.depths))
        standing(on, this.#playing(false, false, view))
        on.end()
      }
      film.encoder.copyTextureToTexture({ texture: kept.colour }, { texture: live.colour }, [width, height])
      film.encoder.copyTextureToTexture({ texture: kept.depth }, { texture: live.depth }, [width, height])
    }
    const on = anew ? begin(fresh(live.raw, resolved), depthOf(live.depths)) : begin({ ...onto(live.raw), resolveTarget: resolved, storeOp: "discard" }, depthOf(live.depths, "load"))
    if (anew) standing(on, this.#playing(firstPerson, true, view))
    else piano.draw(on, pipes.mirrored.solid, piano.moving(firstPerson))
    this.#drawLantern(on, pipes.mirrored, false)
    on.setPipeline(pipes.flakesBelow)
    on.setBindGroup(1, this.#targets.groups.flakes)
    on.setVertexBuffer(0, flakes.each)
    on.draw(4, flakes.count)
    on.end()
    shrink(film.encoder)
  }

  /** The finished picture and the snow falling over it. In a calm frame this is all there is to draw. */
  #show(straight: boolean) {
    const film = this.#film, { flakes } = this.#things, on = film.pass([fresh(this.#gpu.context.getCurrentTexture().createView())], undefined, true)
    if (straight) this.#glow.finish(film, on, false)
    else this.#glow.show(film, on)
    on.setPipeline(this.#built.pipes.flakes)
    on.setBindGroup(1, this.#targets.groups.flakes)
    on.setVertexBuffer(0, flakes.each)
    on.draw(4, flakes.count)
    on.end()
    film.submit()
  }
}
