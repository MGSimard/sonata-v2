import type { Point } from "../graphics/space"
import { UNIFORM, type Gpu } from "./gpu"

export const NEAR = .05
const SUN: Point = [-.8697, .042, -.4919]
type Box = readonly [readonly [number, number], readonly [number, number], readonly [number, number]]
/** Every part of the piano that a note moves lies in this box, and the pedal with its rod in the next. */
const ACTION: Box = [[-.68, .68], [.49, 1.04], [-2.05, .2]], PEDAL: Box = [[.07, .14], [0, .5], [-.33, -.02]]
/** The Pianist's reach, with the pedal under the foot. */
const FIGURE: Box = [[-.8, .8], [0, 1.5], [-.35, 1.1]]

/** Where each camera starts in the shared numbers, in bytes. */
export const VIEW = { straight: 256, still: 512, mirror: 768, water: 1024 }

const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const scaled = (a: Point, by: number): Point => [a[0] * by, a[1] * by, a[2] * by]
const unit = (a: Point) => scaled(a, 1 / Math.hypot(...a))
function halton(i: number, base: number) {
  let f = 1, r = 0
  for (; i > 0; i = Math.floor(i / base)) { f /= base; r += f * (i % base) }
  return r
}

/** Where the eye is and what it sees, as the numbers the shaders share: the frame, then four cameras 256 bytes apart. */
export class Lens {
  readonly data = new Float32Array(320)
  /** The same numbers on the graphics card. */
  readonly buffer: GPUBuffer
  /** How much light the eye lets in. */
  exposure = 1
  /** Whether the music lights anything. */
  showing = false
  eye: Point = [0, 1, 10]
  /** The part of the picture the moving parts can cover: left, top, width and height in pixels. */
  readonly rect = this.data.subarray(40, 44)
  /** The same for their mirror image in the water. */
  readonly below = this.data.subarray(56, 60)
  readonly #plain = new Float32Array(16)
  #size: readonly [number, number] = [1, 1]
  readonly #queue: GPUQueue

  constructor({ room, queue }: Gpu) {
    this.buffer = room(this.data.byteLength, UNIFORM)
    this.#queue = queue
  }

  get sunInView() { return this.data[38]! > 0 }
  /** How far down the picture the horizon lies, from 0 to 1. The camera never rolls, so it is level. */
  get horizon() { return .5 + this.data[29]! / this.data[25]! * .5 }
  /** How far down the picture the water starts. Above the horizon it shows nothing, and there is room for what a wave can reach. */
  get waterFrom() { return Math.min(1, Math.max(0, this.horizon - .04)) }
  camera(view: number) { return this.data.subarray(view / 4, view / 4 + 16) }

  /** Looks from one point at another. `visible` is the share of the picture above the Overlay piano. */
  look(eye: Point, target: Point, size: readonly [number, number], visible: number, firstPerson: boolean) {
    this.eye = eye
    this.#size = size
    const f = unit([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]), r = unit(cross(f, [0, 1, 0])), u = cross(r, f)
    const aspect = size[0] / size[1]
    // The camera fills the visible part; the rest continues the same picture below it. First person spans 65° over the whole canvas.
    const top = firstPerson ? Math.max(Math.tan(25 * Math.PI / 180), visible * Math.max(.637, .73 / aspect)) : Math.tan(25 * Math.PI / 180)
    const tall = top / visible, broad = tall * aspect, middle = top - tall
    const plain = this.#plain, { data } = this
    // Depth runs from 1 at the lens to 0 at infinity, so it stays exact far away.
    for (const i of [0, 1, 2] as const) {
      plain[i * 4] = r[i] / broad
      plain[i * 4 + 1] = (u[i] - middle * f[i]) / tall
      plain[i * 4 + 3] = f[i]
    }
    plain[12] = -dot(r, eye) / broad
    plain[13] = -(dot(u, eye) - middle * dot(f, eye)) / tall
    plain[14] = NEAR
    plain[15] = -dot(f, eye)
    data.set(plain, 0)
    data.set(eye, 16)
    data.set(scaled(r, broad), 20)
    data.set(scaled(u, tall), 24)
    data.set([f[0] + u[0] * middle, f[1] + u[1] * middle, f[2] + u[2] * middle], 28)
    data.set([size[0], size[1], 1 / size[0], 1 / size[1]], 32)
    data.set(f, 52)
    const ahead = dot(f, SUN), x = dot(r, SUN) / broad / ahead, y = (dot(u, SUN) / ahead - middle) / tall
    data.set([x * .5 + .5, .5 - y * .5, Math.min(1, Math.max(0, (ahead - .1) / .4)), aspect], 36)
    const boxes = firstPerson ? [ACTION, PEDAL] : [ACTION, FIGURE]
    this.rect.set(this.#around(boxes, 1, 0))
    this.below.set(this.#around(boxes, -1, Math.floor(this.waterFrom * size[1])))
  }

  /** The pixels that boxes can cover, or their mirror image if `up` is -1, from the row `first` down. */
  #around(boxes: Box[], up: 1 | -1, first: number) {
    const m = this.#plain, [width, height] = this.#size
    let left = 1, right = 0, top = 1, bottom = 0
    for (const box of boxes) for (let i = 0; i < 8; i++) {
      const p = [box[0][i & 1]!, box[1][i >> 1 & 1]! * up, box[2][i >> 2]!] as const
      const row = (k: number) => m[k]! * p[0] + m[4 + k]! * p[1] + m[8 + k]! * p[2] + m[12 + k]!, w = row(3)
      // From the player's seat some of it is beside or behind the eye.
      if (w < NEAR) { left = top = 0; right = bottom = 1; continue }
      const x = row(0) / w * .5 + .5, y = .5 - row(1) / w * .5
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
    const x = Math.max(0, Math.floor(left * width)), y = Math.max(first, Math.floor(top * height))
    return [x, y, Math.max(0, Math.min(width, Math.ceil(right * width)) - x), Math.max(0, Math.min(height, Math.ceil(bottom * height)) - y)]
  }

  /** Readies the cameras. A parked picture is an average of many `turn`s, each a fraction of a pixel aside from the others. */
  aim(time: number, turn: number) {
    this.data[19] = time
    this.data.set([this.exposure, this.showing ? 1 : 0, 0, NEAR, turn], 44)
    const x = turn ? halton(turn, 2) * 2 - 1 : 0, y = turn ? halton(turn, 3) * 2 - 1 : 0
    this.#aside(VIEW.straight, 0, 0, 1)
    this.#aside(VIEW.still, x, y, 1)
    this.#aside(VIEW.mirror, x, y, -1)
    this.#aside(VIEW.water, 0, 0, -1)
    this.#queue.writeBuffer(this.buffer, 0, this.data)
  }

  /** Moves only the time on. */
  tick(time: number) {
    this.data[19] = time
    this.#queue.writeBuffer(this.buffer, 76, this.data, 19, 1)
  }

  /** Readies one camera, up to a pixel aside. In the mirrored ones the world is upside down. */
  #aside(view: number, x: number, y: number, up: 1 | -1) {
    const { data } = this, plain = this.#plain, at = view / 4
    data.set(plain, at)
    for (let c = 0; c < 4; c++) {
      data[at + c * 4]! += x / this.#size[0] * plain[c * 4 + 3]!
      data[at + c * 4 + 1]! += y / this.#size[1] * plain[c * 4 + 3]!
    }
    if (up < 0) for (let r = 0; r < 4; r++) data[at + 4 + r]! *= -1
    data.set([this.eye[0], this.eye[1] * up, this.eye[2], 1], at + 16)
    for (let i = 0; i < 3; i++) {
      const turn = i === 1 ? up : 1, right = data[20 + i]! * turn, above = data[24 + i]! * turn
      data[at + 20 + i] = right
      data[at + 24 + i] = above
      data[at + 28 + i] = data[28 + i]! * turn - right * x / this.#size[0] - above * y / this.#size[1]
    }
  }
}
