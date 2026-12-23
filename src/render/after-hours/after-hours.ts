import type { Moment } from "../../audio/ambience"
import { DAYLIGHT } from "../../graphics/after-hours-place"
import { AfterHoursSong, SLOTS } from "../../graphics/after-hours-song"
import { smooth } from "../../graphics/palette"
import type { Quality } from "../../graphics/protocol"
import { depthOf, Film } from "../film"
import { Frame, type Scene } from "../frame"
import { Glow, type Tints } from "../glow"
import { DEPTH, HDR, INDEX, STORAGE, UNIFORM, type Gpu } from "../gpu"
import type { Instrument } from "../instrument"
import { Lens } from "../lens"
import { Plain, type Seen, type Standing } from "../picture"
import type { Sight } from "../view"
import { furnish, type Room } from "./furnish"
import { lightRoom, makeLight, roomCameras, type Light } from "./light"
import { buildPipelines, commonLayout, SPARKS, type Built } from "./pipelines"

/** The lamp and the cove glow warm. */
const TINTS: Tints = [[.100, .085, .068], [.120, .088, .058], [.100, .068, .040], [.070, .046, .026], [.042, .028, .017], [.026, .018, .012], [.016, .012, .009]]
/** Specks of dust in the sun. */
const DUST = 3600
/** The lights that the room is kept in: the evening, the morning where the sun doesn't reach, and the morning in the sun. */
const EVENING = [0], MORNING = [1, 2], BETWEEN = [0, 1, 2]
/** The corners of a box, numbered by their x, y and z sides, then a square for the flare at its foot. */
const STEM = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]].flatMap(([a, b, c, d]) => [a!, c!, b!, a!, d!, c!]).concat([8, 9, 10, 10, 11, 8])

export async function openAfterHours(opening: Promise<Gpu>, _quality: Quality, playing: Promise<Instrument>) {
  const building = opening.then(async gpu => {
    const layout = gpu.device.createBindGroupLayout({ entries: commonLayout })
    return { gpu, layout, built: await gpu.once("after-hours", () => buildPipelines(gpu, layout)) }
  })
  const [{ gpu, layout, built }, piano, room] = await Promise.all([building, playing, furnish(opening)])
  return new Frame(gpu, new AfterHours(gpu, layout, built, room, piano))
}

/** The listening room. While it is kept, the rain on the window is still drawn in every frame. */
class AfterHours implements Scene {
  onMoment: (moment: Moment) => void = () => {}
  readonly #gpu: Gpu
  readonly #built: Built
  readonly #room: Room
  readonly piano; readonly lens; readonly film; readonly glow; readonly pictures: readonly [Plain]
  readonly #song = new AfterHoursSong()
  readonly #kept: GPUBindGroup
  /** The Stems' colour, how far the sun has risen, how much of the lamps is left, that this is no measurement, how much of the sun gets in, and that dust shows in it. */
  readonly #state = new Float32Array(12)
  readonly #lights: GPUBuffer
  readonly #stems = new Float32Array(SLOTS * 8)
  readonly #stemData: GPUBuffer
  readonly #stemGroup: GPUBindGroup
  readonly #stemIndex: GPUBuffer
  /** Draws the Pianist's shadow in the sun, or clears it. */
  readonly #shadow: (cast: boolean) => void
  /** Stems in the air. */
  #flying = 0
  #dawn = -1
  #cast = false
  #rain = -1
  #last = 0

  constructor(gpu: Gpu, layout: GPUBindGroupLayout, built: Built, room: Room, piano: Instrument) {
    const { device, bind, target, volume, buffer } = gpu
    this.#gpu = gpu
    this.#built = built
    this.#room = room
    this.piano = piano
    this.lens = new Lens(gpu)
    this.#lights = gpu.room(this.#state.byteLength, UNIFORM)
    this.#stemData = gpu.room(this.#stems.byteLength, STORAGE)
    this.#stemGroup = bind(built.groups.stems, { buffer: this.#stemData })
    this.#stemIndex = buffer(Uint16Array.from(STEM), INDEX)

    const at = roomCameras(), fixed = at.cameras.buffer(gpu), light = lightRoom(gpu, room.size), linear = { magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" } as const
    const tiled = device.createSampler({ ...linear, addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: 8 }), edge = device.createSampler(linear), exact = device.createSampler()
    const cube = (texture: GPUTexture) => texture.createView({ dimension: "cube" }), none = { flat: target(1, 1, HDR).createView(), cube: cube(target(1, 1, HDR, 1, { layers: 6 })), depth: target(1, 1, DEPTH).createView(), volume: volume([1, 1, 1]) }
    /** What is being drawn can't be read, so each step of the preparation sees only what is finished. */
    const common = (views: GPUBuffer, lights: GPUBuffer, { photos, bulb, sun, player, bounces, field, strings }: Partial<Light>) => bind(layout, { buffer: this.lens.buffer, size: 256 }, { buffer: views, size: 128 }, { buffer: lights }, tiled, edge,
      photos ? cube(photos[0]) : none.cube, photos ? cube(photos[1]) : none.cube, bulb ? cube(bulb) : none.cube, sun?.createView() ?? none.depth, player?.createView() ?? none.depth, bounces?.[0] ?? none.volume, bounces?.[1] ?? none.volume,
      exact, strings?.[0].createView() ?? none.flat, strings?.[1].createView() ?? none.flat, field ?? none.volume, room.contact, { buffer: room.paints })
    /** Lamps on at night and off in the morning. */
    const state = (dawn: number, survey: number, sun = dawn, air = 1) => buffer(Float32Array.of(...this.#song.colour, dawn, 1 - dawn, survey, ...room.size, sun, air, 0, 0), UNIFORM)
    const both = (make: (dawn: number) => GPUBindGroup): [GPUBindGroup, GPUBindGroup] => [make(0), make(1)], { bulb, sun, bounces, photos, field } = light
    const kept = this.#kept = bind(built.groups.kept, light.sharp.createView(), light.soft.createView()), blind = common(fixed, state(0, 0), {})
    const film = this.film = new Film(gpu, common(this.lens.buffer, this.#lights, light))
    this.glow = new Glow(gpu, built.glow, TINTS)
    // The Pianist's shadow moves, so it falls on what was kept instead of being kept too.
    const still = ([[0, 0], [1, 0], [1, 1]] as const).map(([dawn, sun]) => common(this.lens.buffer, state(dawn, 0, sun, 0), { ...light, player: undefined }))
    this.pictures = [new Plain(gpu, this, built.still, { lights: still })]

    const player = light.player.createView()
    this.#shadow = cast => {
      const on = film.pass([], depthOf(player))
      on.setBindGroup(0, blind, [at.sun * 256])
      if (cast) piano.draw(on, built.pipes.pianoFromSun, piano.figure)
      on.end()
    }
    film.begin()
    const done = makeLight(gpu, built, film, { at, light, room, piano, groups: {
      blind, kept, laying: common(fixed, state(0, 0), { bulb, sun }), measuring: both(dawn => common(fixed, state(dawn, 1), { bulb, sun })), photographing: both(dawn => common(fixed, state(dawn, 0), { bulb, sun, bounces })),
      mirrored: both(dawn => common(fixed, state(dawn, 0), { bulb, sun, bounces, photos, field })),
    } })
    film.submit()
    done()
  }

  press(id: number, place: number, time: number) { this.#song.press(id, place, time) }
  release(id: number, time: number) { this.#song.release(id, time) }

  /** The eye closes faster than it opens again. Close to the curtains the narrow window fills more of the view than from across the room. */
  #squint(dawn: number, elapsed: number) {
    const { lens } = this, [x, y, z] = lens.eye, to = [DAYLIGHT.x - x, 1.34 - y, DAYLIGHT.z - z] as const, far = Math.hypot(...to)
    const facing = to.reduce((sum, v, i) => sum + v / far * lens.data[52 + i]!, 0), bright = smooth(.63, .99, facing) * Math.min(1, 3 / far)
    const exposure = 1 / (1 + dawn * (.12 + bright * 1.8))
    lens.exposure += (exposure - lens.exposure) * (1 - Math.exp(-elapsed / (exposure < lens.exposure ? .35 : 1.4)))
  }

  /** Puts the Stems in the air next to each other. */
  #gather(time: number) {
    const { notes, times, freeAt } = this.#song, stems = this.#stems
    let count = 0
    for (let slot = 0; slot < SLOTS; slot++) {
      if (freeAt[slot]! <= time) continue
      stems.set(notes.subarray(slot * 4, slot * 4 + 4), count * 8)
      stems.set([times[slot * 2]!, times[slot * 2 + 1]!, slot], count++ * 8 + 4)
    }
    if (count) this.#gpu.queue.writeBuffer(this.#stemData, 0, stems, 0, count * 8)
    this.#flying = count
  }

  update(time: number, { firstPerson }: Sight) {
    const song = this.#song
    song.update(time)
    const dawn = song.light, rain = Math.round(100 * (1 - smooth(0, .85, dawn))) / 100
    if (rain !== this.#rain) {
      this.#rain = rain
      this.onMoment({ kind: "after-hours", rain })
    }
    this.#squint(dawn, Math.max(0, time - this.#last))
    this.#last = time
    // In the sun the Pianist's moving shadow falls on the room.
    const cast = dawn > 0 && !firstPerson
    if (cast || this.#cast) this.#shadow(cast)
    this.#dawn = dawn
    this.#cast = cast
    this.#state.set([...song.colour, dawn, 1 - smooth(.12, .94, dawn), 0, 0, 0, dawn, 1])
    this.#gpu.queue.writeBuffer(this.#lights, 0, this.#state)
    this.#gather(time)
    return { relit: false, busy: true, lights: dawn <= 0 ? EVENING : dawn < 1 ? BETWEEN : MORNING }
  }

  stand({ planes, kept, solids }: Seen): Standing {
    const { pipes, finishes } = this.#built, room = this.#room
    return { draw: on => {
      on.setBindGroup(2, this.#kept)
      this.piano.draw(on, pipes.solid, solids)
      room.outline(on, pipes, { planes })
      room.dress(on, finishes, planes, kept ? pipes.hole : undefined)
    } }
  }

  live(on: GPURenderPassEncoder, { solids }: Seen) {
    const { pipes } = this.#built
    on.setBindGroup(2, this.#kept)
    this.#room.pane(on, pipes.rain)
    this.piano.draw(on, pipes.solid, solids)
  }

  loose(on: GPURenderPassEncoder) {
    const { pipes } = this.#built, flying = this.#flying
    if (this.#dawn > 0) {
      on.setPipeline(pipes.dust)
      on.draw(4, DUST)
    }
    if (!flying) return
    on.setBindGroup(1, this.#stemGroup)
    on.setPipeline(pipes.stem)
    on.setIndexBuffer(this.#stemIndex, "uint16")
    on.drawIndexed(STEM.length, flying)
    on.setPipeline(pipes.spark)
    on.draw(4, flying * SPARKS)
  }
}
