import type { Moment } from "../../audio/ambience"
import { DAYLIGHT } from "../../graphics/after-hours-place"
import { AfterHoursSong, SLOTS } from "../../graphics/after-hours-song"
import { smooth } from "../../graphics/palette"
import type { Quality } from "../../graphics/protocol"
import { depthOf, Film, fresh } from "../film"
import { Glow, type Tints } from "../glow"
import { DEPTH, HDR, INDEX, STORAGE, UNIFORM, type Gpu } from "../gpu"
import { inView, sides, type Run } from "../groups"
import type { Instrument } from "../instrument"
import { Lens, VIEW } from "../lens"
import { Still } from "../still"
import type { SceneView, Sight } from "../view"
import { furnish, type Room } from "./furnish"
import { lightRoom, makeLight, roomCameras, type Light } from "./light"
import { buildPipelines, commonLayout, SPARKS, type Built } from "./pipelines"

/** The lamp and the cove glow warm. */
const TINTS: Tints = [[.100, .085, .068], [.120, .088, .058], [.100, .068, .040], [.070, .046, .026], [.042, .028, .017], [.026, .018, .012], [.016, .012, .009]]
/** Specks of dust in the sun. */
const DUST = 3600
/** The corners of a box, numbered by their x, y and z sides, then a square for the flare at its foot. */
const STEM = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]].flatMap(([a, b, c, d]) => [a!, c!, b!, a!, d!, c!]).concat([8, 9, 10, 10, 11, 8])

export async function openAfterHours(opening: Promise<Gpu>, _quality: Quality, playing: Promise<Instrument>) {
  const building = opening.then(async gpu => {
    const layout = gpu.device.createBindGroupLayout({ entries: commonLayout })
    return { gpu, layout, built: await gpu.once("after-hours", () => buildPipelines(gpu, layout)) }
  })
  const [{ gpu, layout, built }, piano, room] = await Promise.all([building, playing, furnish(opening)])
  return new AfterHours(gpu, layout, built, room, piano)
}

/** Draws the listening room. A moving camera and the sunrise draw everything anew. Otherwise the room is kept, and only the rain on the window and what moves are drawn over it. */
export class AfterHours implements SceneView {
  onMoment: (moment: Moment) => void = () => {}
  readonly #gpu: Gpu
  readonly #built: Built
  readonly #room: Room
  readonly #piano: Instrument
  readonly #film: Film
  readonly #glow: Glow
  readonly #still: Still
  readonly #lens = new Lens()
  readonly #song = new AfterHoursSong()
  readonly #common: GPUBindGroup
  readonly #kept: GPUBindGroup
  readonly #shared: GPUBuffer
  /** The Stems' colour, how far the sun has risen, how much of the lamps is left, and that this is no measurement. */
  readonly #state = new Float32Array(8)
  readonly #lights: GPUBuffer
  readonly #stems = new Float32Array(SLOTS * 8)
  readonly #stemData: GPUBuffer
  readonly #stemGroup: GPUBindGroup
  readonly #stemIndex: GPUBuffer
  /** Draws the Pianist's shadow in the sun, or clears it. */
  readonly #shadow: (cast: boolean) => void
  #targets!: ReturnType<AfterHours["makeTargets"]>
  #size: [number, number] = [0, 0]
  #sight: Sight | undefined
  #dawn = -1
  #cast = false
  #rain = -1
  #last = 0

  constructor(gpu: Gpu, layout: GPUBindGroupLayout, built: Built, room: Room, piano: Instrument) {
    const { device, bind, target, volume, buffer } = gpu
    this.#gpu = gpu
    this.#built = built
    this.#room = room
    this.#piano = piano
    this.#shared = gpu.room(this.#lens.data.byteLength, UNIFORM)
    this.#lights = gpu.room(32, UNIFORM)
    this.#stemData = gpu.room(this.#stems.byteLength, STORAGE)
    this.#stemGroup = bind(built.groups.stems, { buffer: this.#stemData })
    this.#stemIndex = buffer(Uint16Array.from(STEM), INDEX)

    const at = roomCameras(), fixed = at.cameras.buffer(gpu), light = lightRoom(gpu, room.size), linear = { magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" } as const
    const tiled = device.createSampler({ ...linear, addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: 8 }), edge = device.createSampler(linear), exact = device.createSampler()
    const cube = (texture: GPUTexture) => texture.createView({ dimension: "cube" }), none = { flat: target(1, 1, HDR).createView(), cube: cube(target(1, 1, HDR, 1, { layers: 6 })), depth: target(1, 1, DEPTH).createView(), volume: volume([1, 1, 1]) }
    /** What is being drawn can't be read, so each step of the preparation sees only what is finished. */
    const common = (views: GPUBuffer, lights: GPUBuffer, { photos, bulb, sun, player, bounces, field, strings }: Partial<Light>) => bind(layout, { buffer: this.#shared, size: 256 }, { buffer: views, size: 128 }, { buffer: lights }, tiled, edge,
      photos ? cube(photos[0]) : none.cube, photos ? cube(photos[1]) : none.cube, bulb ? cube(bulb) : none.cube, sun?.createView() ?? none.depth, player?.createView() ?? none.depth, bounces?.[0] ?? none.volume, bounces?.[1] ?? none.volume,
      exact, strings?.[0].createView() ?? none.flat, strings?.[1].createView() ?? none.flat, field ?? none.volume, room.contact, { buffer: room.paints })
    /** Lamps on at night and off in the morning. */
    const state = (dawn: number, survey: number) => buffer(Float32Array.of(...this.#song.colour, dawn, 1 - dawn, survey, ...room.size), UNIFORM)
    const both = (make: (dawn: number) => GPUBindGroup): [GPUBindGroup, GPUBindGroup] => [make(0), make(1)], { bulb, sun, bounces, photos, field } = light
    const kept = this.#kept = bind(built.groups.kept, light.sharp.createView(), light.soft.createView()), blind = common(fixed, state(0, 0), {})
    this.#common = common(this.#shared, this.#lights, light)
    const film = this.#film = new Film(gpu, this.#common)
    this.#glow = new Glow(gpu, built.glow, TINTS)
    this.#still = new Still(gpu, built.still)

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

  get timer() { return this.#film.timer }
  press(id: number, place: number, time: number) { this.#song.press(id, place, time) }
  release(id: number, time: number) { this.#song.release(id, time) }

  resize(width: number, height: number) {
    if (this.#size[0]) for (const texture of this.#targets.textures) this.#gpu.drop(texture)
    this.#size = [width, height]
    const { canvas } = this.#gpu.context
    canvas.width = width
    canvas.height = height
    const { raw, depth, picture } = this.#targets = this.makeTargets(width, height)
    this.#glow.resize(width, height, picture)
    this.#still.resize(width, height, raw, depth)
    this.#sight = undefined
  }

  private makeTargets(width: number, height: number) {
    const { target } = this.#gpu, textures = [target(width, height, HDR, 4), target(width, height, DEPTH, 4), target(width, height, HDR)] as const
    const [raw, depth, picture] = textures.map(texture => texture.createView()) as [GPUTextureView, GPUTextureView, GPUTextureView]
    return { textures, raw, depth, picture }
  }

  /** Whether the view changed since the last picture. */
  #look(sight: Sight) {
    const old = this.#sight
    if (old && old.visible === sight.visible && old.firstPerson === sight.firstPerson && sight.eye.every((v, i) => v === old.eye[i]) && sight.target.every((v, i) => v === old.target[i])) return false
    this.#sight = sight
    this.#lens.look(sight.eye, sight.target, this.#size, sight.visible, sight.firstPerson)
    return true
  }

  /** The eye closes faster than it opens again. Close to the curtains the narrow window fills more of the view than from across the room. */
  #squint(dawn: number, elapsed: number) {
    const lens = this.#lens, [x, y, z] = lens.eye, to = [DAYLIGHT.x - x, 1.34 - y, DAYLIGHT.z - z] as const, far = Math.hypot(...to)
    const facing = to.reduce((sum, v, i) => sum + v / far * lens.data[52 + i]!, 0), bright = smooth(.63, .99, facing) * Math.min(1, 3 / far)
    const exposure = 1 / (1 + dawn * (.12 + bright * 1.8))
    lens.exposure += (exposure - lens.exposure) * (1 - Math.exp(-elapsed / (exposure < lens.exposure ? .35 : 1.4)))
  }

  /** Puts the Stems in the air next to each other and returns how many there are. */
  #gather(time: number) {
    const { notes, times, freeAt } = this.#song, stems = this.#stems
    let count = 0
    for (let slot = 0; slot < SLOTS; slot++) {
      if (freeAt[slot]! <= time) continue
      stems.set(notes.subarray(slot * 4, slot * 4 + 4), count * 8)
      stems.set([times[slot * 2]!, times[slot * 2 + 1]!, slot], count++ * 8 + 4)
    }
    if (count) this.#gpu.queue.writeBuffer(this.#stemData, 0, stems, 0, count * 8)
    return count
  }

  draw(time: number, sight: Sight, lively: number) {
    const film = this.#film, { queue } = this.#gpu, piano = this.#piano, lens = this.#lens, still = this.#still, song = this.#song, room = this.#room, { pipes } = this.#built
    if (film.busy) return false
    const moved = this.#look(sight)
    piano.update(time)
    song.update(time)
    const dawn = song.light, rain = Math.round(100 * (1 - smooth(0, .85, dawn))) / 100
    if (rain !== this.#rain) {
      this.#rain = rain
      this.onMoment({ kind: "after-hours", rain })
    }
    this.#squint(dawn, Math.max(0, time - this.#last))
    this.#last = time

    film.begin()
    // In the sun the Pianist's moving shadow falls on the room.
    const cast = dawn > 0 && !sight.firstPerson, anew = moved || dawn !== this.#dawn || cast || this.#cast
    if (cast || this.#cast) this.#shadow(cast)
    this.#dawn = dawn
    this.#cast = cast
    if (anew) still.turns = 0
    this.#state.set([...song.colour, dawn, 1 - smooth(.12, .94, dawn)])
    queue.writeBuffer(this.#lights, 0, this.#state)
    piano.send()
    if (!sight.firstPerson) piano.play(time, lively)
    lens.aim(time, false, anew || still.done ? 0 : still.turns)
    queue.writeBuffer(this.#shared, 0, lens.data)
    const stems = this.#gather(time), { raw, depth, picture } = this.#targets

    if (!anew && !still.done) {
      const on = film.pass([fresh(raw)], depthOf(depth))
      this.#drawStanding(on, VIEW.still, inView(piano.still, sides(lens.camera(VIEW.still))), pipes.hole)
      on.end()
      still.settle(film)
    }
    const on = film.pass([fresh(raw, picture)], depthOf(depth))
    if (anew) this.#drawStanding(on, VIEW.straight, inView([...piano.still, ...sight.firstPerson ? [] : piano.pianist, ...piano.action], sides(lens.camera(VIEW.straight))))
    else {
      still.show(film, on)
      on.setBindGroup(2, this.#kept)
      room.pane(on, pipes.rain)
      piano.draw(on, pipes.solid, piano.moving(sight.firstPerson))
    }
    if (dawn > 0) {
      on.setPipeline(pipes.dust)
      on.draw(4, DUST)
    }
    if (stems) {
      on.setBindGroup(1, this.#stemGroup)
      on.setPipeline(pipes.stem)
      on.setIndexBuffer(this.#stemIndex, "uint16")
      on.drawIndexed(STEM.length, stems)
      on.setPipeline(pipes.spark)
      on.draw(4, stems * SPARKS)
    }
    on.end()
    this.#glow.draw(film, false)
    const last = film.pass([fresh(this.#gpu.context.getCurrentTexture().createView())], undefined, true)
    this.#glow.finish(film, last, false)
    last.end()
    film.submit()
    return true
  }

  /** The room with the piano in it. `hole` stands in for the window's pane. */
  #drawStanding(on: GPURenderPassEncoder, view: number, solids: Run[], hole?: GPURenderPipeline) {
    const { pipes, finishes } = this.#built, planes = sides(this.#lens.camera(view))
    on.setBindGroup(0, this.#common, [view])
    on.setBindGroup(2, this.#kept)
    this.#piano.draw(on, pipes.solid, solids)
    this.#room.outline(on, pipes, { planes })
    this.#room.dress(on, finishes, planes, hole)
  }
}
