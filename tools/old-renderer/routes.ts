import { CatmullRomCurve3, DataTexture, FloatType, NearestFilter, RGBAFormat, Vector3 } from "three"
import { jitter, mix } from "../../src/graphics/palette"
import { at } from "./stage"

// Everything the music sets loose follows a route through the air. The graphics card reads the
// routes from a texture, and the conductor follows the same ones to light what they pass.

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

export class Routes {
  #data: Float32Array
  readonly texture: DataTexture

  constructor(rows: number) {
    this.#data = new Float32Array(POINTS * rows * 2 * 4)
    this.texture = new DataTexture(this.#data, POINTS, rows * 2, RGBAFormat, FloatType)
    this.texture.minFilter = this.texture.magFilter = NearestFilter
    this.texture.needsUpdate = true
  }

  /** `upright` keeps the up direction near the world's, for things with a back and a belly. */
  write(row: number, through: Vector3[], upright = 0): Route {
    const curve = new CatmullRomCurve3(through, false, "centripetal")
    curve.arcLengthDivisions = through.length * 40
    const points = curve.getSpacedPoints(POINTS - 1)
    const start = row * 2 * POINTS * 4
    let normal = upright ? UP.clone() : new Vector3(.2, 1, .1)
    for (let i = 0; i < POINTS; i++) {
      const p = points[i]!
      const way = points[Math.min(POINTS - 1, i + 1)]!.clone().sub(points[Math.max(0, i - 1)]!).normalize()
      if (upright) normal.addScaledVector(UP, upright * (1 - Math.abs(way.y)))
      normal = normal.addScaledVector(way, -normal.dot(way)).normalize()
      this.#data.set([p.x, p.y, p.z, 1], start + i * 4)
      this.#data.set([normal.x, normal.y, normal.z, 0], start + (POINTS + i) * 4)
    }
    // Three uploads one row of the texture per range.
    this.texture.addUpdateRange(start, POINTS * 4)
    this.texture.addUpdateRange(start + POINTS * 4, POINTS * 4)
    this.texture.needsUpdate = true
    return new Route(points, curve.getLength())
  }
}

export const ROUTE = `
uniform highp sampler2D uRoutes;
vec3 stop(int i, int row) { return texelFetch(uRoutes, ivec2(clamp(i, 0, ${POINTS - 1}), row), 0).xyz; }
// Place, direction of travel and up, at a distance along a route.
void route(float row, float distance, float total, out vec3 p, out vec3 way, out vec3 up) {
  int r = int(row + .5) * 2; float x = clamp(distance / total, 0., 1.) * ${(POINTS - 1).toFixed(1)}; int i = min(int(x), ${POINTS - 2}); float w = x - float(i);
  vec3 a = stop(i - 1, r), b = stop(i, r), c = stop(i + 1, r), d = stop(i + 2, r);
  p = .5 * (2. * b + w * (c - a + w * (2. * a - 5. * b + 4. * c - d + w * (3. * b - a - 3. * c + d))));
  way = normalize(c - a + w * (2. * (2. * a - 5. * b + 4. * c - d) + w * 3. * (3. * b - a - 3. * c + d)));
  p += way * (distance - clamp(distance, 0., total));
  up = mix(stop(i, r + 1), stop(i + 1, r + 1), w); up = normalize(up - way * dot(up, way));
}`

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
