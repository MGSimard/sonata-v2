import { BOUNCE_GRID, CEILING, DAYLIGHT, LAMP } from "../../graphics/after-hours-place"
import { Cameras, PHOTO } from "../cameras"
import { depthOf, type Film, fresh } from "../film"
import { DEPTH, HDR, type Gpu } from "../gpu"
import type { Instrument } from "../instrument"
import { NEAR } from "../lens"
import type { Room } from "./furnish"
import type { Built } from "./pipelines"
import { PIANO_GRID, STRINGS, SUN_MAP } from "./plan"

/** Inside the lamp's fixture nothing throws a shadow. */
const LAMP_NEAR = .125
/** The colour behind everything, which only shows where the pane is left out. */
const BEHIND = [.0009, .0006, .0006, 1]
/** How sharp the lamp's shadows and the photographs of the room are, in pixels along a side. */
const SHADOW = 512, PICTURE = 256, PLATE = [640, 1024] as const

/** Follows parallel rays of the sun back onto the glass, so every point is measured from where its ray came in. */
function sunCamera(): number[] {
  const { x, z, slopeX, slopeY, reach, width } = DAYLIGHT
  return [2 / width, 0, 0, 0, 0, -2 / CEILING, 0, 0, -2 * slopeX / width, 2 * slopeY / CEILING, 1 / reach, 0, 2 * (z * slopeX - x) / width, 1 - 2 * z * slopeY / CEILING, 1 - z / reach, 1]
}
/** Looks down on the strings from under the open lid. */
const HIGHEST = .954, LOWEST = .674
const stringsCamera = () => {
  const { halfWidth, halfLength, z } = STRINGS, deep = HIGHEST - LOWEST
  return [1 / halfWidth, 0, 0, 0, 0, 0, 1 / deep, 0, 0, -1 / halfLength, 0, 0, 0, z / halfLength, -LOWEST / deep, 1]
}
export const roomCameras = () => {
  const cameras = new Cameras(), eye = PHOTO
  return { cameras, lamp: cameras.cube([...LAMP], LAMP_NEAR), photo: cameras.cube(eye, NEAR, true), sun: cameras.add(sunCamera(), eye), above: cameras.add(stringsCamera(), [0, HIGHEST + 1, STRINGS.z]) }
}

/** The pictures that hold the room's fixed light. Night comes first in each pair, then morning. */
export function lightRoom({ target, volume, levelsOf }: Gpu, size: [number, number]) {
  const cube = (size: number, format: GPUTextureFormat = HDR, levels = levelsOf(size)) => target(size, size, format, 1, { layers: 6, levels })
  const pair = <T>(make: () => T): [T, T] => [make(), make()], plate = () => target(...PLATE, "rgba8unorm", 1, { levels: levelsOf(...PLATE) })
  return {
    photos: pair(() => cube(PICTURE)), bulb: cube(SHADOW, "r16float", 1), sun: target(...SUN_MAP, DEPTH), player: target(...SUN_MAP, DEPTH),
    bounces: pair(() => volume([BOUNCE_GRID[0] * 6, BOUNCE_GRID[1], BOUNCE_GRID[2]])), field: volume(PIANO_GRID, "rgba8unorm"), sharp: target(...size, "rg8unorm"), soft: target(size[0] / 2, size[1] / 2, HDR), strings: pair(plate),
  }
}
export type Light = ReturnType<typeof lightRoom>

interface Making {
  at: ReturnType<typeof roomCameras>; light: Light; room: Room; piano: Instrument
  /** What the shaders may read at each step, for night and for morning. */
  groups: { blind: GPUBindGroup; laying: GPUBindGroup; kept: GPUBindGroup; measuring: [GPUBindGroup, GPUBindGroup]; photographing: [GPUBindGroup, GPUBindGroup]; mirrored: [GPUBindGroup, GPUBindGroup] }
}
/** Traces the lamp's and the sun's shadows, then photographs the room by night and in the morning: first the light its surfaces send back, then the room itself, then the strings. Returns what to call once that is submitted. */
export function makeLight(gpu: Gpu, { groups: layouts, pipes, finishes }: Built, film: Film, { at, light, room, piano, groups: { blind, laying, kept, measuring, photographing, mirrored } }: Making) {
  const { target, bind, shrinker, levelsOf } = gpu, made: GPUTexture[] = [], own = (...options: Parameters<typeof target>) => { const texture = target(...options); made.push(texture); return texture }
  const face = (texture: GPUTexture, side: number) => texture.createView({ dimension: "2d", baseArrayLayer: side, arrayLayerCount: 1, baseMipLevel: 0, mipLevelCount: 1 })
  const sides = [0, 1, 2, 3, 4, 5]

  const near = own(SHADOW, SHADOW, DEPTH).createView()
  for (const side of sides) {
    const on = film.pass([fresh(face(light.bulb, side))], depthOf(near))
    on.setBindGroup(0, blind, [(at.lamp + side) * 256])
    room.outline(on, { front: pipes.fromLamp, both: pipes.fromLamp }, { lightsOn: true })
    piano.draw(on, pipes.pianoFromLamp, piano.alone)
    on.end()
  }
  const sun = film.pass([], depthOf(light.sun.createView()))
  sun.setBindGroup(0, blind, [at.sun * 256])
  room.outline(sun, { front: pipes.fromSun, both: pipes.fromSun }, { pane: false })
  piano.draw(sun, pipes.pianoFromSun, piano.alone)
  sun.end()

  const compute = (pipe: GPUComputePipeline, common: GPUBindGroup, group: GPUBindGroup, size: readonly number[]) => {
    const on = film.encoder.beginComputePass()
    on.setPipeline(pipe)
    on.setBindGroup(0, common, [0])
    on.setBindGroup(1, group)
    on.dispatchWorkgroups(...size.map(v => Math.ceil(v / 4)) as [number, number, number])
    on.end()
  }
  // Once in the middle of every texel, then around it for those at the edge of a chart, which the first round leaves empty.
  for (const [map, pipe, patch] of [[light.sharp, pipes.keptSharp, pipes.patchedSharp], [light.soft, pipes.keptSoft, pipes.patchedSoft]] as const) {
    let on = film.pass([fresh(map.createView())], depthOf(own(map.width, map.height, DEPTH).createView()))
    on.setPipeline(pipe)
    on.setBindGroup(0, laying, [0])
    room.lay(on)
    on.end()
    const spare = own(map.width, map.height, map.format)
    for (const [from, to] of [[map, spare], [spare, map]] as const) {
      on = film.pass([fresh(to.createView())])
      on.setPipeline(patch)
      on.setBindGroup(0, laying, [0])
      on.setBindGroup(1, bind(layouts.one, from.createView()))
      on.draw(3)
      on.end()
    }
  }

  compute(pipes.field, measuring[0], bind(layouts.field, light.field), PIANO_GRID)

  const survey = own(PICTURE, PICTURE, HDR, 1, { layers: 6, levels: levelsOf(PICTURE) }), samples = own(PICTURE, PICTURE, HDR, 4).createView(), depths = own(PICTURE, PICTURE, DEPTH, 4).createView()
  const straight = own(PICTURE, PICTURE, HDR).createView(), turning = bind(layouts.one, straight), over = own(...PLATE, DEPTH).createView()
  const photograph = (into: GPUTexture, common: GPUBindGroup) => {
    for (const side of sides) {
      let on = film.pass([{ ...fresh(samples, straight), clearValue: BEHIND }], depthOf(depths))
      on.setBindGroup(0, common, [(at.photo + side) * 256])
      on.setBindGroup(2, kept)
      room.outline(on, pipes)
      room.dress(on, finishes)
      on.end()
      on = film.pass([fresh(face(into, side))])
      on.setPipeline(pipes.turned)
      on.setBindGroup(0, common, [0])
      on.setBindGroup(1, turning)
      on.draw(3)
      on.end()
    }
    shrinker(into)(film.encoder)
  }
  for (const when of [1, 0] as const) {
    photograph(survey, measuring[when])
    compute(pipes.gather, measuring[when], bind(layouts.gather, survey.createView({ dimension: "cube" }), light.bounces[when]), [BOUNCE_GRID[0] * 6, BOUNCE_GRID[1], BOUNCE_GRID[2]])
    photograph(light.photos[when], photographing[when])
    const plate = light.strings[when], on = film.pass([{ ...fresh(plate.createView({ baseMipLevel: 0, mipLevelCount: 1 })), clearValue: BEHIND }], depthOf(over))
    on.setBindGroup(0, mirrored[when], [at.above * 256])
    piano.draw(on, pipes.strings, piano.alone)
    on.end()
    shrinker(plate)(film.encoder)
  }
  return () => made.forEach(gpu.drop)
}
