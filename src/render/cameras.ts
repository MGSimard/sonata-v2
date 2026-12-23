import type { Point } from "../graphics/space"

/** Where a Scene is photographed for the piano's reflections, just above the strings. */
export const PHOTO: Point = [0, 1, -.9]
import { UNIFORM, type Gpu } from "./gpu"
import { NEAR } from "./lens"

/** The six sides of a cube: ahead, right and down. Seen this way round everything is mirrored. */
const FACES: [Point, Point, Point][] = [
  [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],
]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: Point): Point => { const long = Math.hypot(...a); return [a[0] / long, a[1] / long, a[2] / long] }

/** The fixed cameras that photograph a Scene for its own light, 256 bytes apart. */
export class Cameras {
  readonly data = new Float32Array(64 * 32)
  readonly eyes: Point[] = []

  /** Looks out from a point along the six sides of a cube, `straight` or as the cube holds them. Returns the first camera's place. */
  cube(eye: Point, near = NEAR, straight = false) {
    const first = this.eyes.length
    for (const [ahead, side, down] of FACES) {
      const right: Point = straight ? [-side[0], -side[1], -side[2]] : side
      const up: Point = [-down[0], -down[1], -down[2]], at = this.eyes.push(eye) * 64 - 64
      for (let k = 0; k < 3; k++) this.data.set([right[k]!, up[k]!, 0, ahead[k]!], at + k * 4)
      this.data.set([-dot(right, eye), -dot(up, eye), near, -dot(ahead, eye), ...eye, 1, ...right, 0, ...up, 0, ...ahead, 0], at + 12)
    }
    return first
  }

  /** Adds a camera by its matrix. */
  add(matrix: readonly number[], eye: Point) {
    const first = this.eyes.push(eye) - 1
    this.data.set([...matrix, ...eye, 1], first * 64)
    return first
  }

  matrix(camera: number) { return this.data.subarray(camera * 64, camera * 64 + 16) }
  buffer(gpu: Gpu) { return gpu.buffer(this.data.subarray(0, this.eyes.length * 64), UNIFORM) }
}
