import type { Point } from "../../graphics/view"
import { NEAR } from "../lens"
import { UNIFORM, type Gpu } from "../gpu"
import { SUN_LONG, SPAN } from "./pipelines"

/** The six sides of a cube: ahead, right and down. Seen this way round everything is mirrored. */
const FACES: [Point, Point, Point][] = [
  [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],
]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Point): Point => { const long = Math.hypot(...a); return [a[0] / long, a[1] / long, a[2] / long] }

/** The fixed cameras that photograph the clearing for its own light, 256 bytes apart. */
export class Cameras {
  readonly data = new Float32Array(64 * 32)
  readonly eyes: Point[] = []

  /** Looks out from a point along the six sides of a cube. Returns the first camera's place. */
  cube(eye: Point, near = NEAR) {
    const first = this.eyes.length
    for (const [ahead, right, down] of FACES) {
      const up: Point = [-down[0], -down[1], -down[2]], at = this.eyes.push(eye) * 64 - 64
      for (let k = 0; k < 3; k++) this.data.set([right[k]!, up[k]!, 0, ahead[k]!], at + k * 4)
      this.data.set([-dot(right, eye), -dot(up, eye), near, -dot(ahead, eye), ...eye, 1, ...right, 0, ...up, 0, ...ahead, 0], at + 12)
    }
    return first
  }

  /** Looks at the piano from 60 metres away in one direction, without perspective. */
  sun(toward: Point) {
    const back = unit(toward), right = unit(cross([0, 1, 0], back)), up = cross(back, right), half = SPAN / 2 * 1.05, eye: Point = [back[0] * 60, back[1] * 60, back[2] * 60]
    const first = this.eyes.push(eye) - 1, at = first * 64
    for (let k = 0; k < 3; k++) this.data.set([right[k]! / half, up[k]! / half, back[k]! / SUN_LONG, 0], at + k * 4)
    this.data.set([0, 0, (SUN_LONG - 59) / SUN_LONG, 1, ...eye, 1], at + 12)
    return first
  }

  matrix(camera: number) { return this.data.subarray(camera * 64, camera * 64 + 16) }
  buffer(gpu: Gpu) { return gpu.buffer(this.data.subarray(0, this.eyes.length * 64), UNIFORM) }
}
