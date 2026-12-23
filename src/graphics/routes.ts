import { jitter, mix } from "./palette"
import { Vector3 } from "./space"
import { at } from "./stage"

// Everything the music sets loose follows a route through the air. The graphics card reads the
// routes from a buffer, and the conductor follows the same ones to light what they pass.

const POINTS = 128
const UP = new Vector3(0, 1, 0)

export class Route {
  readonly length: number
  #points: Vector3[]
  constructor(points: Vector3[], length: number) {
    this.#points = points
    this.length = length
  }

  at(distance: number, out = new Vector3()) {
    const last = this.#points.length - 1
    const x = Math.min(last, Math.max(0, distance / this.length * last))
    const i = Math.min(last - 1, Math.floor(x))
    return out.copy(this.#points[i]!).lerp(this.#points[i + 1]!, x - i)
  }

  way(distance: number, out = new Vector3()) {
    const last = this.#points.length - 1
    const i = Math.min(last - 1, Math.max(0, Math.floor(distance / this.length * last)))
    return out.copy(this.#points[i + 1]!).sub(this.#points[i]!).normalize()
  }
}

type Curve = (t: number) => Vector3

/** A smooth curve through every one of these points, from 0 to 1. It bends where the points are close, and never loops back on itself. */
function smoothCurve(points: Vector3[]): Curve {
  const last = points.length - 1, beyond = (a: Vector3, b: Vector3) => a.clone().sub(b).add(a)
  const all = [beyond(points[0]!, points[1]!), ...points, beyond(points[last]!, points[last - 1]!)]
  return t => {
    const i = Math.min(last - 1, Math.floor(t * last)), w = t * last - i
    const [a, b, c, d] = all.slice(i, i + 4) as [Vector3, Vector3, Vector3, Vector3]
    const q = b.distanceTo(c) ** .5 || 1, p = a.distanceTo(b) ** .5 || q, r = c.distanceTo(d) ** .5 || q
    const along = (k: "x" | "y" | "z") => {
      const from = ((b[k] - a[k]) / p - (c[k] - a[k]) / (p + q) + (c[k] - b[k]) / q) * q, to = ((c[k] - b[k]) / q - (d[k] - b[k]) / (q + r) + (d[k] - c[k]) / r) * q
      return b[k] + w * (from + w * (3 * (c[k] - b[k]) - 2 * from - to + w * (2 * (b[k] - c[k]) + from + to)))
    }
    return new Vector3(along("x"), along("y"), along("z"))
  }
}

/** Points at equal distances along a curve, and its length. */
function evenly(curve: Curve, count: number, steps: number) {
  const lengths = [0]
  let before = curve(0)
  for (let i = 1; i <= steps; i++) {
    const p = curve(i / steps)
    lengths.push(lengths[i - 1]! + p.distanceTo(before))
    before = p
  }
  const length = lengths[steps]!
  let k = 0
  const points = Array.from({ length: count }, (_, i) => {
    const wanted = length * i / (count - 1)
    while (k < steps - 1 && lengths[k + 1]! < wanted) k++
    return curve(Math.min(1, (k + (wanted - lengths[k]!) / (lengths[k + 1]! - lengths[k]!)) / steps))
  })
  return { points, length }
}

/** Numbers per route: every point with a fourth number to spare, then the up direction at each. */
export const ROW = POINTS * 8

export class Routes {
  readonly data: Float32Array<ArrayBuffer>
  /** The rows that were written since somebody emptied this list. */
  readonly written: number[] = []

  constructor(rows: number) {
    this.data = new Float32Array(rows * ROW)
  }

  /** `upright` keeps the up direction near the world's, for things with a back and a belly. */
  write(row: number, through: Vector3[], upright = 0): Route {
    const { points, length } = evenly(smoothCurve(through), POINTS, through.length * 40), start = row * ROW
    const normal = upright ? UP.clone() : new Vector3(.2, 1, .1)
    for (let i = 0; i < POINTS; i++) {
      const p = points[i]!
      const way = points[Math.min(POINTS - 1, i + 1)]!.clone().sub(points[Math.max(0, i - 1)]!).normalize()
      if (upright) normal.addScaledVector(UP, upright * (1 - Math.abs(way.y)))
      normal.addScaledVector(way, -normal.dot(way)).normalize()
      this.data.set([p.x, p.y, p.z, 1], start + i * 4)
      this.data.set([normal.x, normal.y, normal.z, 0], start + (POINTS + i) * 4)
    }
    this.written.push(row)
    return new Route(points, length)
  }
}

type Stop = readonly [right: number, up: number, away: number]

/** Where the strings sound, under the open lid. */
export const strings = (place: number) => at(.45, 1.25, .25).add(new Vector3((place - .5) * .7, 0, 0))

// From the lowest notes, out past the left of the crown, to the highest, around its right.
const PITCHES: readonly (readonly Stop[])[] = [
  [[.9, 2.2, -.3], [-.6, 2.9, -.2], [-2.2, 3.6, .3], [-3.8, 4.4, 1], [-5.6, 5.4, 1.4], [-6.8, 6.4, 2.2], [-6.9, 7.8, 2.8], [-8.2, 8.8, 3.4], [-10, 9.6, 4.2], [-11.5, 12, 6.5]],
  [[.9, 2.4, -.4], [0, 3.4, -.4], [-1.2, 4.6, -.2], [-2, 5.6, .2], [-1.4, 6.8, .4], [-2.6, 8.2, 1.4], [-4.6, 9.4, 3], [-5.4, 11, 4.5], [-4.6, 13.5, 6], [-5.5, 16, 8]],
  [[1, 2.4, -.5], [.5, 3.6, -.4], [1.2, 4.6, -.6], [2.4, 5.4, .1], [3, 6.7, .1], [4.4, 7.3, -.5], [5.4, 8.4, -.3], [4.6, 10.2, .6], [3.6, 12.2, 2], [4.6, 15, 4]],
  [[1.1, 2.1, -.4], [2.2, 2.7, -.6], [3.4, 3.6, -.6], [4.8, 4.4, -.9], [6.3, 5.3, -.8], [7.4, 6.6, -.6], [7.2, 8.2, -.4], [8.6, 9.6, .2], [8.4, 11.6, 1.8], [9.6, 14.5, 4]],
  [[1.1, 2, -.3], [2.4, 2.3, -.6], [4.2, 2.9, -.7], [6.2, 2.9, -.6], [8.4, 3.5, .2], [10.4, 4.8, 1.6], [11.6, 6.6, 2.6], [10.9, 8.6, 3], [12, 10.6, 4], [13.5, 13, 6.5]],
]

/** A note's way through the branches. No two are the same. */
export function noteRoute(place: number): Vector3[] {
  // Most music sits in the middle of the piano; spread it across the whole crown.
  const spread = Math.min(1, Math.max(0, .5 + (place - .5) * 1.45 + jitter(.07)))
  const x = spread * (PITCHES.length - 1), i = Math.min(PITCHES.length - 2, Math.floor(x)), t = x - i
  const lift = jitter(.7), lean = jitter(.8), deep = jitter(.5)
  const points = [strings(place)]
  for (let j = 0; j < PITCHES[i]!.length; j++) {
    const a = PITCHES[i]![j]!, b = PITCHES[i + 1]![j]!, loose = Math.min(1, .35 + j / 4)
    points.push(at(
      mix(a[0], b[0], t) + (lean + jitter(.45)) * loose, mix(a[1], b[1], t) + (lift + jitter(.35)) * loose,
      mix(a[2], b[2], t) + (deep + jitter(.3)) * loose))
  }
  // Now and then one turns a loop before it goes on.
  if (Math.random() < .3) {
    const where = 4 + Math.floor(Math.random() * 3), centre = points[where]!, size = .7 + Math.random() * .6
    const turn = Math.random() < .5 ? 1 : -1, loop: Vector3[] = []
    for (let k = 0; k < 5; k++) {
      const angle = k / 4 * 5.2 * turn
      loop.push(centre.clone().add(at(Math.sin(angle) * size, (1 - Math.cos(angle)) * size, 0).sub(at(0, 0, 0))).add(at(k * .12, 0, -k * .1).sub(at(0, 0, 0))))
    }
    points.splice(where, 1, ...loop)
  }
  return points
}

const through = (stops: readonly Stop[], loose = 0) => stops.map(([r, u, d]) => at(r + jitter(loose), u + jitter(loose * .6), d + jitter(loose)))

/** A run: low past the trunk, around behind the crown and out into the sky on the left. */
export const ribbonRoute = () => [strings(.5), ...through([
  [1.2, 2.2, -.9], [3.4, 2.3, -1.4], [6.4, 2.6, -.8], [10.6, 3.6, 2.4], [13.6, 5.2, 7.5], [11.5, 7.2, 13.5], [5.5, 8.6, 16], [-.5, 9.4, 13.5],
  [-4.8, 9.9, 8], [-7.4, 9, 4], [-8.4, 7, 2.2], [-10.6, 6.3, 3.2], [-14, 7.6, 6], [-17.5, 10.4, 9]], .15)]

/** The fuse: across the front of the crown, then winding down the trunk into the roots. */
export const fuseRoute = () => [strings(.5), ...through([
  [1.2, 2.2, -.9], [3.8, 2.4, -1.6], [7.6, 3.2, -1.6], [11, 5.4, -1.2], [10.6, 8.6, -1.6], [6, 10, -2.6], [1, 9, -2.8], [-3.4, 6.8, -1.8],
  [-4.4, 4.5, .6], [-1.4, 3.3, 2.6], [2.4, 3.9, 3.6], [5.6, 4.3, 3.9], [7.9, 4, 6.2], [5.2, 3.5, 9.2], [2.3, 2.9, 7], [4, 2, 3.7], [6.4, 1.2, 4], [6.6, .2, 5.4], [5.4, -1.6, 6.2]])]

const KOI: readonly (readonly Stop[])[] = [
  [[-4.6, -2, -2.8], [-3.4, 0, -2.6], [-1.8, 2.4, -2], [.6, 4, -1.8], [3.4, 5, -2.2], [6.4, 6.6, -2.6], [9, 8.8, -1.4], [9.4, 11, 1], [6.6, 13, 3], [4, 16, 6]],
  [[7, -2, -2.2], [5.6, 0, -2.2], [3.2, 2.2, -2.2], [0, 3.8, -2], [-3.4, 4.8, -1.2], [-6, 7, .8], [-4.4, 9.6, 2], [-1.4, 11, 2.4], [-3, 13, 5], [-6, 17, 8]],
  [[-9.6, -2, 5], [-8, 0, 4.4], [-6.2, 2.6, 2.8], [-4, 5.2, .8], [-1.4, 7.4, -1.8], [2.2, 8.4, -2.8], [4.4, 10.6, -1.6], [2, 12.6, 1], [-.6, 14, 3.4], [0, 17, 7]],
  [[12.4, -2, .4], [11.4, 0, 0], [10, 2.6, -.6], [7.4, 4.2, -1.8], [4.4, 4.2, -2.4], [1.2, 5.2, -2.6], [-1.8, 7.4, -1.6], [-3.6, 10, 1], [-1.8, 12.6, 3], [-4, 16, 6]],
  [[-3, -2, -1.4], [-4.4, 0, -1.2], [-6, 2, -.6], [-7.6, 3.8, .4], [-8.2, 5.8, 1.8], [-6.8, 8.2, 3], [-8.4, 10.4, 4.4], [-11, 12.6, 6.4], [-12, 16, 9]],
]
/** Out of the water and up through the crown. */
export const koiRoute = (kind: number) => through(KOI[kind % KOI.length]!, .55)

/** Out of the water beside the roots, over the pianist, and away. */
export const whaleRoute = () => through([
  [17, -20, 4], [13.5, -11, 2.6], [10.4, -4.4, 1], [7.6, .4, -.1], [4.4, 3.9, -.6], [.6, 6, -.6], [-3.8, 7.8, .4], [-8.6, 9.8, 2.2], [-13, 12.8, 5], [-17, 17, 9], [-20, 23, 14], [-22, 31, 20]])
