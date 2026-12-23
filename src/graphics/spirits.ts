import { mix, smooth, type Tint } from "./palette"
import { smoothNormals } from "./shape"
import { Vector3 } from "./space"
import { Swarm } from "./swarm"

// The creatures under the water. Each is modelled once, lying straight, in body lengths behind its
// nose. The vertex shader bends it along its route and makes it swim.

export const SHOAL = 16

export interface Spirit {
  row: number
  total: number
  /** How far the nose has come along the route. */
  nose: number
  length: number
  from: Tint; to: Tint
  seed: number; burnt: number; alpha: number; roll: number
  /** Where it is in its swimming stroke. */
  stroke: number
}

const koiGirth = (v: number) => v < .34 ? (1 - (1 - v / .34) ** 2) ** .60 : mix(1, .15, smooth(.26, 1.02, v))
const whaleGirth = (v: number) => v < .40 ? (1 - (1 - v / .40) ** 2) ** .60 : mix(1, .10, smooth(.30, 1.03, v) ** .95)
/** Half the height of each body, in body lengths. */
export const girth = { koi: (v: number) => .10 * koiGirth(v), whale: (v: number) => .10 * whaleGirth(v) }

const BODY = 0, FIN = 1
/** Numbers per corner of a model. */
const WIDE = 14
const V = (along: number, up: number, side: number) => new Vector3(along, up, side)

class Model {
  /** Place, normal, across and along the sheet, then its kind, seed, wave, rays, tears and strength. */
  readonly corners: number[] = []
  readonly index: number[] = []

  /** `wave` is how far a fin's tip sways; `torn` eats its hem. */
  sheet(across: number, along: number, shape: (u: number, v: number) => Vector3, kind: number, look: { seed?: number; wave?: number; rays?: number; torn?: number; alpha?: number } = {}) {
    const { seed = 0, wave = 0, rays = 1, torn = 0, alpha = 1 } = look
    const position: number[] = [], index: number[] = []
    for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) {
      const p = shape(j / across, i / along)
      position.push(p.x, p.y, p.z)
      if (i && j) { const k = i * (across + 1) + j; index.push(k - across - 2, k - across - 1, k, k - across - 2, k, k - 1) }
    }
    const normal = smoothNormals(position, index), point = (i: number) => new Vector3(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2])
    if (kind === BODY) {
      // Close the seam along the back, and point everything outward.
      for (let i = 0; i <= along; i++) {
        const first = i * (across + 1), last = first + across, { x, y, z } = point(first).add(point(last)).normalize()
        for (const at of [first, last]) normal.set([x, y, z], at * 3)
      }
      if (point(Math.floor(along / 2) * (across + 1)).y < 0) normal.forEach((value, i) => { normal[i] = -value })
    }
    const base = this.corners.length / WIDE
    for (let i = 0, k = 0; i <= along; i++) for (let j = 0; j <= across; j++, k += 3) {
      this.corners.push(position[k]!, position[k + 1]!, position[k + 2]!, normal[k]!, normal[k + 1]!, normal[k + 2]!, j / across, i / along, kind, seed, wave, rays, torn, alpha)
    }
    for (const i of index) this.index.push(base + i)
  }
}

function koi() {
  const model = new Model()
  const fin = (v0: number, v1: number, reach: number, way: (u: number) => Vector3, root: (r: number) => Vector3, wave: number, seed: number, torn = 0) =>
    model.sheet(22, 30, (u, v) => {
      const a = mix(v0, v1, u), l = reach * (.42 + .58 * Math.sin(u * 3.14) ** .6) * v
      return V(a, 0, 0).add(root(koiGirth(a))).addScaledVector(way(u).normalize(), l).add(V(l * .55 * v, -l * .16 * v, 0))
    }, FIN, { seed, wave, torn: .10 + torn })
  // The veil runs on past the tail.
  for (let i = 0; i < 3; i++) model.sheet(6, 40, (u, v) => {
    const lift = (i - 1) * .42, wide = .085 * Math.sin(Math.PI * Math.min(.99, .12 + v * .86)) ** .7
    return V(.98 + v * 1.5, lift * v * (1.1 - .5 * v) + (u * 2 - 1) * wide, .10 * Math.sin(v * 4 + i * 2) * v + wide * .5 * Math.sin(u * 4 + v * 6 + i))
  }, FIN, { seed: 11 + i * 1.7, wave: .13, rays: .4, torn: .05, alpha: .7 })
  const up = (r: number) => V(0, .11 * r, 0)
  fin(.30, .66, .20, u => V(mix(.25, 1.1, u), 1, 0), up, .015, 1)
  for (const s of [1, -1]) {
    fin(.25, .33, .39, u => V(mix(.3, 1.5, u), -.35, s), r => V(0, -.06 * r, s * .062 * r), .04, 2 + s)
    fin(.56, .64, .23, u => V(mix(.5, 1.6, u), -.6, s * .7), r => V(0, -.09 * r, 0), .03, 4 + s)
    fin(.93, 1, .92, u => V(1, s * mix(0, .62, u), .16 * s), () => V(0, s * .012, 0), .14, 6 + s * 1.3)
  }
  model.sheet(36, 64, (u, v) => {
    const a = u * 6.2832, r = koiGirth(v)
    return V(v, Math.cos(a) * .104 * r * (Math.cos(a) > 0 ? 1.08 : .95), Math.sin(a) * .078 * r)
  }, BODY)
  return model
}

function whale() {
  const model = new Model()
  model.sheet(72, 160, (u, v) => {
    const a = u * 6.2832, r = whaleGirth(v), c = Math.cos(a)
    const belly = c < 0 ? 1.12 + .22 * Math.exp(-(((v - .22) / .16) ** 2)) : .84 - .12 * Math.exp(-(((v - .08) / .1) ** 2))
    return V(v, c * .098 * r * belly, Math.sin(a) * .088 * r)
  }, BODY)
  /** A long blade: a wing or half a fluke. */
  const blade = (at: number, root: Vector3, out: (v: number) => Vector3, span: number, chord: number, sweep: number, seed: number, wave: number, tip = .8) =>
    model.sheet(22, 48, (u, v) => {
      const wide = chord * (1 - v ** 2.6) ** .62 * mix(1, tip, v) * (1 + .05 * Math.sin(v * 26) * (u < .3 ? 1 : 0))
      const p = V(at, 0, 0).add(root)
      for (let i = 1; i <= 12; i++) p.addScaledVector(out(v * i / 12).normalize(), span * v / 12)
      return p.add(V(sweep * v * v + wide * (u - .35), 0, 0))
    }, FIN, { seed, wave, rays: .12, torn: -.45, alpha: 1.7 })
  for (const s of [1, -1]) {
    blade(.335, V(0, -.045, s * .076), v => V(mix(.2, 1, v), mix(-.75, -.95, v), s * mix(.75, .25, v)), .30, .085, .03, 3 + s, s * .10)
    blade(.985, V(0, 0, 0), v => V(mix(.15, .75, v), mix(.25, -.3, v), s), .185, .085, .02, 6 + s, 0, .5)
  }
  blade(.70, V(0, .045, 0), v => V(.5 + v, 1, 0), .05, .07, .02, 9, 0, .3)
  return model
}

const swarm = ({ corners, index }: Model, most: number) => new Swarm(corners, index, most)
const about = (s: Spirit) => [s.row, s.total, s.nose, s.length, ...s.from, s.burnt, ...s.to, s.alpha, s.stroke, s.roll, s.seed, 0]

export class Spirits {
  readonly koi = swarm(koi(), SHOAL)
  readonly whale = swarm(whale(), 1)

  draw(shoal: Spirit[], whales: Spirit[]) {
    this.koi.draw(shoal, about)
    this.whale.draw(whales, about)
  }
}
