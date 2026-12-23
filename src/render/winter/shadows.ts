import type { Point } from "../../graphics/space"
import { KEY, LAMP } from "../../graphics/winter-place"
import { cross, unit, type Cameras } from "../cameras"
import { depthOf, type Film, fresh, onto } from "../film"
import { DEPTH, UNIFORM, type Gpu } from "../gpu"
import type { Instrument } from "../instrument"
import { draw, type Surface } from "../surfaces"
import { LAMP_NEAR, SPAN, SUN_LONG, type Built } from "./pipelines"
import { viewOf, type Forest, type layRocks, type laySnow } from "./place"

const [x, y, z] = LAMP
/** The moon, then the open sky from all around. */
const FAR: { toward: Point; haze: number; into: number[] }[] = [{ toward: KEY as Point, haze: .07, into: [0, 0, 1, 0] }, ...Array.from({ length: 8 }, (_, k) => {
  const around = (k * 45 + 20) * Math.PI / 180, high = (k % 2 ? 62 : 32) * Math.PI / 180
  return { toward: [Math.cos(around) * Math.cos(high), Math.sin(high), Math.sin(around) * Math.cos(high)] as Point, haze: .4, into: [0, 0, 0, 1 / 8] }
})]
/** Looks at the piano from 60 metres away in one direction, without perspective. */
function from(toward: Point): [matrix: number[], eye: Point] {
  const back = unit(toward), right = unit(cross([0, 1, 0], back)), up = cross(back, right), half = SPAN / 2 * 1.05
  return [[...[0, 1, 2].flatMap(k => [right[k]! / half, up[k]! / half, back[k]! / SUN_LONG, 0]), 0, 0, (SUN_LONG - 59) / SUN_LONG, 1], [back[0] * 60, back[1] * 60, back[2] * 60]]
}
export const shadowCameras = (cameras: Cameras) => ({ lamp: cameras.cube([x, y, z], LAMP_NEAR), far: FAR.map(({ toward }) => cameras.add(...from(toward))) })

interface Casting {
  cameras: Cameras; at: ReturnType<typeof shadowCameras>; common: GPUBindGroup
  piano: Instrument; rocks: Awaited<ReturnType<typeof layRocks>>; forest: Forest; snow: Awaited<ReturnType<typeof laySnow>>
}
/** Traces the clearing's shadows onto `map`, a picture of its ground from above. Returns what to call once that is submitted. */
export function traceShadows(gpu: Gpu, { groups, pipes }: Built, film: Film, map: GPUTexture, { cameras, at, common, piano, rocks, forest, snow }: Casting) {
  const { device, target, buffer, bind } = gpu, large = map.createView({ baseMipLevel: 0, mipLevelCount: 1 })
  const near = target(1024, 1024, DEPTH, 1, { layers: 6 }), far = target(map.width, map.width, DEPTH), farView = far.createView()
  const cast = (view: GPUTextureView, camera: number, { solid, rock }: typeof pipes.byLamp, trees = false) => {
    const on = film.pass([], depthOf(view))
    on.setBindGroup(0, common, [camera * 256])
    draw(on, [...rocks(rock, rock), piano.batch(solid, piano.everything), ...trees ? forest.cast(pipes.outlines, viewOf(cameras.eyes[camera]!, cameras.matrix(camera))) : []])
    on.end()
  }
  const stamp = (surface: Surface, light: Float32Array, first = false) => {
    const on = film.pass([first ? fresh(large) : onto(large)])
    on.setBindGroup(0, common, [0])
    draw(on, [snow(surface, bind(groups.shadows, { buffer: buffer(light, UNIFORM) }, device.createSampler(), near.createView({ dimension: "cube" }), farView))])
    on.end()
  }
  for (let face = 0; face < 6; face++) cast(near.createView({ dimension: "2d", baseArrayLayer: face, arrayLayerCount: 1 }), at.lamp + face, pipes.byLamp)
  stamp(pipes.lampShadow, new Float32Array(24), true)
  FAR.forEach(({ haze, into }, i) => {
    const camera = at.far[i]!
    // The forest shades the whole clearing alike, so it only stops the moon.
    cast(farView, camera, pipes.byMoon, i === 0)
    stamp(pipes.farShadow, Float32Array.of(...cameras.matrix(camera), ...into, haze, 0, 0, 0))
  })
  gpu.shrinker(map)(film.encoder)
  return () => { gpu.drop(near); gpu.drop(far) }
}
