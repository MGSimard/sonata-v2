import type { Moment } from "../../audio/ambience"
import type { Quality } from "../../graphics/protocol"
import { noise } from "../../graphics/noise"
import { PULSES, type Pulse, type SkyState, WinterMusic } from "../../graphics/winter-music"
import { PHOTO, Cameras } from "../cameras"
import { depthOf, Film, fresh } from "../film"
import { Frame, type Scene } from "../frame"
import { Glow, type Tints } from "../glow"
import { DEPTH, HDR, INDEX, STORAGE, UNIFORM, type Gpu } from "../gpu"
import type { Instrument } from "../instrument"
import { Lens } from "../lens"
import { Plain, type Seen, type Standing } from "../picture"
import { inView } from "../groups"
import { buildPipelines, commonLayout, KEPT_GLOW, KEPT_SKY, type Built } from "./pipelines"
import { flakes, loadIce, plantForest, layRocks, laySnow, standLantern, viewOf } from "./place"
import { shadowCameras, traceShadows } from "./shadows"

/** Seconds after a note in which the Pianist and the piano may still move. */
const LINGERS = 4
/** Gold around the lantern and the moon, fading to a cold blue veil. */
const TINTS: Tints = [[.100, .090, .078], [.130, .100, .068], [.115, .078, .045], [.075, .052, .032], [.040, .036, .040], [.024, .030, .046], [.016, .024, .042]]
/** The cold lights of the resting night, which the shaders have too: the glow and the sky. */
const GLOW = [.035, .050, .110], SKY = [.020, .030, .068]
/** The lights that the clearing is kept in under the aurora: the lantern alone, with the glow, and with the sky. */
const UNDER_AURORA = [0, 1, 2]
/** Quads along and up each of the aurora's bands. */
const WEAVE = [1000, 22] as const
/** The ice never needs a sharper picture of the clearing than these sizes hold. */
const MIRROR_LEVELS = 5

export async function openWinter(opening: Promise<Gpu>, quality: Quality, playing: Promise<Instrument>) {
  const building = opening.then(async gpu => {
    const layout = gpu.device.createBindGroupLayout({ entries: commonLayout })
    return { gpu, layout, built: await gpu.once("winter", () => buildPipelines(gpu, layout)) }
  })
  const [{ gpu, layout, built }, piano, ice, rocks, lantern, forest, snow, falling] =
    await Promise.all([building, playing, loadIce(opening), layRocks(opening), standLantern(opening), plantForest(opening), laySnow(opening, quality), flakes(opening, quality)])
  return new Frame(gpu, new Winter(gpu, quality, layout, built, { ice, rocks, lantern, forest, snow, flakes: falling, piano }))
}
interface Things {
  ice: Awaited<ReturnType<typeof loadIce>>; rocks: Awaited<ReturnType<typeof layRocks>>; lantern: Awaited<ReturnType<typeof standLantern>>
  forest: Awaited<ReturnType<typeof plantForest>>; snow: Awaited<ReturnType<typeof laySnow>>; flakes: Awaited<ReturnType<typeof flakes>>; piano: Instrument
}

/** The winter clearing at night. While it is kept, the ice is still drawn in every frame, because it mirrors what moves. */
class Winter implements Scene {
  onMoment: (moment: Moment) => void = () => {}
  readonly #gpu: Gpu
  readonly #built: Built
  readonly #things: Things
  readonly piano; readonly lens; readonly film; readonly glow; readonly pictures: readonly [mirror: Plain, straight: Plain]
  readonly #music = new WinterMusic()
  readonly #night: GPUBuffer
  /** How the cold lights stand: two colours, then the moon, whether the aurora shows, how far it has opened, and the snow's clock. */
  readonly #sky = new Float32Array(12)
  readonly #drawSky: (time: number, sky: SkyState, pulses: Pulse[]) => void
  readonly #held = new Set<number>()
  #ice!: GPUBindGroup
  #flakes!: GPUBindGroup
  #moon = -1
  #calm: boolean | undefined
  #lastNote = -100

  constructor(gpu: Gpu, quality: Quality, layout: GPUBindGroupLayout, built: Built, things: Things) {
    const { device, room, bind, pixels, target, light, levelsOf } = gpu, { groups, pipes } = built
    this.#gpu = gpu
    this.#built = built
    this.#things = things
    this.piano = things.piano
    this.lens = new Lens(gpu)
    this.#night = room(this.#sky.byteLength, UNIFORM)

    const cameras = new Cameras(), around = cameras.cube(PHOTO), at = shadowCameras(cameras), fixed = cameras.buffer(gpu)
    const cube = (size: number) => target(size, size, HDR, 1, { layers: 6, levels: levelsOf(size) })
    const wide = quality === "low" ? 1024 : 2048, ground = { low: 1024, medium: 1536, high: 2048 }[quality]
    const environment = cube(256), clearing = cube(512), curtains = target(wide, wide, light, 1, { levels: levelsOf(wide) }), shadows = target(ground, ground, HDR, 1, { levels: levelsOf(ground) })
    const whole = (texture: GPUTexture) => texture.createView({ dimension: texture.depthOrArrayLayers === 6 ? "cube" : "2d" })
    const dark = { cube: whole(target(1, 1, HDR, 1, { layers: 6 })), flat: whole(target(1, 1, HDR)) }
    const air = noise(), wind = pixels(air.data, air.size), linear = { magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" } as const
    const tiling = (maxAnisotropy: number) => device.createSampler({ ...linear, addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy }), tiled = tiling(2), sharp = tiling(8), edge = device.createSampler(linear)
    /** A picture can't be read while it is drawn, so each stage sees only what is finished. */
    const common = (views: GPUBuffer, sky: GPUTextureView, photograph: GPUTextureView, aurora: GPUTextureView, shade: GPUTextureView, light = this.#night) =>
      bind(layout, { buffer: this.lens.buffer, size: 256 }, { buffer: views, size: 128 }, { buffer: light }, tiled, edge, sky, photograph, wind, aurora, shade, sharp)
    const blind = common(fixed, dark.cube, dark.cube, dark.flat, dark.flat), underAurora = common(fixed, dark.cube, dark.cube, whole(curtains), dark.flat), underSky = common(fixed, whole(environment), dark.cube, dark.flat, dark.flat)
    const film = this.film = new Film(gpu, common(this.lens.buffer, whole(environment), whole(clearing), whole(curtains), whole(shadows)))
    this.glow = new Glow(gpu, built.glow, TINTS)
    const lights = ([[0, 0], [KEPT_GLOW, 0], [0, KEPT_SKY]] as const).map(([glow, sky]) => gpu.buffer(Float32Array.of(...GLOW.map(v => glow - v), 1, ...SKY.map(v => sky - v), 0, 0, 0, 0, 0), UNIFORM))
      .map(light => common(this.lens.buffer, whole(environment), whole(clearing), whole(curtains), whole(shadows), light))
    // The ice always blurs what it mirrors, so half the size is enough.
    this.pictures = [new Plain(gpu, this, built.still, { mirrored: true, scale: .5, levels: MIRROR_LEVELS }), new Plain(gpu, this, built.still, { lights })]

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
    const woven = target(wide, wide, light, 4).createView(), curtainSide = face(curtains, 0), state = new Float32Array(4 + PULSES * 4), waves = room(state.byteLength, UNIFORM), [columns, rows] = WEAVE, threads = (columns + 1) * 5, line = { buffer: room(threads * 40, STORAGE) }
    const waving = bind(groups.curtains, { buffer: waves }, line), spinning = bind(groups.spinning, { buffer: waves }, line), weave = new Uint32Array(columns * rows * 6)
    for (let i = 0, k = 0; i < columns; i++) for (let j = 0; j < rows; j++, k += 6) {
      const a = i * (rows + 1) + j, b = a + rows + 1
      weave.set([a, b, a + 1, b, b + 1, a + 1], k)
    }
    const quads = gpu.buffer(weave, INDEX)
    const drawAurora = (time: number, { open, active }: SkyState, pulses: Pulse[]) => {
      state.fill(0)
      state.set([time, open, active])
      pulses.forEach(({ start, place, power }, i) => state.set([time - start, place, power], 4 + i * 4))
      gpu.queue.writeBuffer(waves, 0, state)
      const spin = film.encoder.beginComputePass()
      spin.setPipeline(pipes.spin)
      spin.setBindGroup(0, blind, [0])
      spin.setBindGroup(1, spinning)
      spin.dispatchWorkgroups(Math.ceil(threads / 64))
      spin.end()
      const on = film.pass([fresh(woven, curtainSide)])
      on.setBindGroup(0, blind, [0])
      on.setBindGroup(1, waving)
      on.setPipeline(pipes.curtain)
      on.setIndexBuffer(quads, "uint32")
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
      const camera = around + i, trees = things.forest.look(viewOf(cameras.eyes[camera]!, cameras.matrix(camera)))
      let on = film.pass([], depthOf(depth))
      on.setBindGroup(0, underSky, [camera * 256])
      things.forest.cut(on, pipes.cut, trees)
      on.end()
      on = film.pass([fresh(raw, face(clearing, i))], depthOf(depth, "load"))
      on.setBindGroup(0, underSky, [camera * 256])
      things.rocks(on, pipes.mirrored.stone, pipes.mirrored.cap)
      things.forest.draw(on, pipes.forestInCube, trees)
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
    gpu.drop(samples)
    gpu.drop(depths)
  }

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

  resized() {
    const { groups } = this.#built, { relief, layers } = this.#things.ice, [mirror, straight] = this.pictures
    this.#ice = this.#gpu.bind(groups.three, relief, layers, mirror.view)
    this.#flakes = this.#gpu.bind(groups.flakes, straight.depth)
  }

  /** Moonlight gives way to the aurora's, which comes from the whole sky, and everything in the clearing shares the two. Returns whether they changed. */
  #light(time: number, sky: SkyState, pulses: Pulse[]) {
    const { moon, open, active } = sky
    if (!open && moon === this.#moon) return false
    // The frame after the aurora has gone sets the moonlight once more.
    this.#moon = open ? -1 : moon
    const glow = open * (.25 + .75 * active) * (.92 + .08 * Math.sin(time * .7) * Math.sin(time * .31))
    const shift = (base: number[], lit: number[]) => base.map((v, i) => lit[i]! * moon + v * .22 + [.010, .046, .034][i]! * glow - v)
    this.#sky.set(shift(GLOW, [.105, .142, .225]), 0)
    this.#sky.set(shift(SKY, [.016, .026, .050]), 4)
    this.#sky.set([moon, open ? 1 : 0, open], 8)
    this.#drawSky(time, sky, pulses)
    return true
  }

  update(time: number) {
    const sky = this.#music.update(time), calm = !this.#music.hushed && sky.moon > .95
    if (calm !== this.#calm) {
      this.#calm = calm
      this.onMoment({ kind: "winter", calm })
    }
    const relit = this.#light(time, sky, sky.pulses)
    this.#sky[11] = sky.fall
    this.#gpu.queue.writeBuffer(this.#night, 0, this.#sky)
    return { relit, lights: sky.open > 0 ? UNDER_AURORA : undefined, busy: this.#held.size > 0 || time - this.#lastNote < LINGERS }
  }

  stand({ mirrored, kept, fixed, eye, planes, solids }: Seen): Standing {
    const { piano, rocks, forest, snow } = this.#things, { pipes } = this.#built, { solid, stone, cap } = pipes[mirrored ? "mirrored" : "straight"]
    if (mirrored) return { draw(on) {
      piano.draw(on, solid, solids)
      rocks(on, stone, cap)
      forest.drawCards(on, pipes.cards, true)
      on.setPipeline(pipes.heavens)
      on.draw(3)
    } }
    const trees = forest.look({ eye, planes })
    return {
      // The rocks hide too little to be worth it.
      cut: on => {
        if (!fixed) piano.draw(on, pipes.cutSolid, solids)
        on.setBindGroup(1, this.#ice)
        snow(on, pipes.cutGround)
        forest.cut(on, pipes.cut, trees)
        forest.drawCards(on, pipes.cutCards, false)
      },
      draw: on => {
        if (!fixed) piano.draw(on, solid, solids)
        rocks(on, stone, cap)
        forest.draw(on, pipes.forest, trees)
        forest.drawCards(on, pipes.cardsSeen, false)
        on.setBindGroup(1, this.#ice)
        snow(on, kept ? pipes.groundKept : pipes.ground)
        if (fixed) return
        on.setPipeline(pipes.heavens)
        on.draw(3)
      },
    }
  }

  /** Under the aurora the sky moves, and the piano's lacquer mirrors it. */
  live(on: GPURenderPassEncoder, { mirrored, fixed, alone, planes, solids }: Seen) {
    const { pipes } = this.#built
    if (!mirrored) {
      on.setBindGroup(1, this.#ice)
      this.#things.snow(on, pipes.ice)
    }
    this.piano.draw(on, pipes[mirrored ? "mirrored" : "straight"].solid, fixed ? inView(this.piano.whole(alone), planes) : solids)
    if (!fixed) return
    on.setPipeline(pipes.heavens)
    on.draw(3)
  }

  /** The lantern, which flickers, with its pool of light on the ice. */
  loose(on: GPURenderPassEncoder, { mirrored }: Seen) {
    const { pipes } = this.#built, { lantern } = this.#things, { metal, brass, glass } = pipes[mirrored ? "mirrored" : "straight"]
    lantern(on, metal, "Metal")
    lantern(on, brass, "Brass")
    if (!mirrored) {
      on.setPipeline(pipes.pool)
      on.draw(4)
    }
    on.setPipeline(pipes.halo)
    on.draw(4)
    lantern(on, glass, "Glass")
    if (mirrored) this.#snowfall(on, pipes.flakesBelow)
  }

  over(on: GPURenderPassEncoder) { this.#snowfall(on, this.#built.pipes.flakes) }

  #snowfall(on: GPURenderPassEncoder, pipe: GPURenderPipeline) {
    const { flakes } = this.#things
    on.setPipeline(pipe)
    on.setBindGroup(1, this.#flakes)
    on.setVertexBuffer(0, flakes.each)
    on.draw(4, flakes.count)
  }
}
