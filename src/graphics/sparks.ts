import { between, blend, jitter, mix, PEARL, type Tint } from "./palette"
import { Vector3 } from "./space"

// Tiny points that share a curling path, like ink in water. Each is written once when it is set
// free; the graphics card moves it from then on.

export const MOST = 36_000
/** The first few are placed anew each frame: stars riding on something else. */
export const RIDERS = 200
/** Numbers per spark. */
export const SIZE = 20

export const SPARK = 0, PETAL = 1, STAR = 2, GLOW = 3
type Kind = typeof SPARK | typeof PETAL | typeof STAR | typeof GLOW

export interface Curl {
  wide?: number; alpha?: number; size?: number; turns?: number
  /** Share of the points that are petals. */
  petals?: number
  /** Colour at the far end. */
  tail?: Tint
  /** Seconds it lasts, and how quickly it unfurls. */
  life?: number; rate?: number
  /** Metres per second each point climbs. Falls when negative. */
  rise?: number
  spread?: number
}

export class Sparks {
  readonly data = new Float32Array(MOST * SIZE)
  /** Where the next spark that is set free will go. */
  next = RIDERS
  /** How many places at the front were written this frame. */
  riders = 0
  #sent = RIDERS
  #riding = 0
  #rode = 0
  #time = 0

  constructor() {
    // Never set free: already over.
    for (let i = 0; i < MOST; i++) this.data.set([0, 0, 0, -1e4, 0, 1, 0, 1], i * SIZE)
  }

  begin(time: number) {
    this.#time = time
    this.#riding = 0
  }

  /** Ends the frame. Returns the runs of sparks that it wrote. */
  end() {
    const runs: [from: number, to: number][] = [], most = Math.max(this.#riding, this.#rode)
    // Riders left over from the last frame go dark.
    for (let i = this.#riding; i < this.#rode; i++) this.data[i * SIZE + 15] = 0
    this.#rode = this.#riding
    this.riders = most
    if (most) runs.push([0, most])
    if (this.next > this.#sent) runs.push([this.#sent, this.next])
    else if (this.next < this.#sent) runs.push([this.#sent, MOST], [RIDERS, this.next])
    this.#sent = this.next
    return runs.filter(([from, to]) => to > from)
  }

  /** A light carried by something else, for this frame only. */
  ride(p: Vector3, size: number, c: Tint, alpha: number, kind: Kind) {
    if (this.#riding >= RIDERS || alpha <= .003) return
    this.data.set([p.x, p.y, p.z, 0, 0, 1, 0, -1, c[0], c[1], c[2], size, kind, 0, 0, alpha, 0, 0, 0, 0], this.#riding++ * SIZE)
  }

  #free(p: Vector3, way: Vector3, reach: number, life: number, c: Tint, size: number, kind: Kind, along: number, shared: number, alpha: number, wide: number, turns: number, rate: number, rise: number, late = 0) {
    const i = this.next
    this.next = i + 1 < MOST ? i + 1 : RIDERS
    this.data.set([
      p.x, p.y, p.z, this.#time + late, way.x * reach, way.y * reach, way.z * reach, life,
      c[0], c[1], c[2], size, kind, along, shared, alpha, wide, turns, rate, rise], i * SIZE)
  }

  curl(from: Vector3, way: Vector3, reach: number, count: number, c: Tint, o: Curl = {}) {
    const { wide = .32, alpha = 1, size = 1, petals = .05, turns = 1.1, tail = c, life = 2.6, rate = 1.7, rise = .10, spread = 0 } = o
    const shared = Math.random() * 90, up = way.clone().normalize(), p = new Vector3()
    for (let i = 0; i < count; i++) {
      const t = Math.random() ** .8, show = alpha * (1 - t ** 2.2 * .8) * between(.45, 1)
      p.copy(from); if (spread) p.add(new Vector3(jitter(spread), jitter(spread), jitter(spread)))
      const petal = Math.random() < petals
      this.#free(p, up, reach, life * between(.6, 1.25) * (petal ? 1.6 : 1), petal ? blend([1, .42, .60], [1, .80, .86], Math.random()) : blend(c, tail, t),
        petal ? between(.035, .065) : size * (.011 + .026 * Math.random() ** 2), petal ? PETAL : SPARK, t, shared, petal ? Math.min(1, show * 1.3) : show, wide, turns, rate, petal ? Math.min(rise, -.12) : rise, Math.random() * .12)
    }
  }

  /** Dust left hanging where something passed. */
  dust(p: Vector3, spread: number, c: Tint, size = 1, life = 2.8) {
    const q = new Vector3(jitter(), jitter(), jitter()).normalize().multiplyScalar(spread * 1.2 * Math.random() ** .6).add(p)
    this.#free(q, new Vector3(jitter(), jitter(), jitter()).normalize(), .25, life * between(.5, 1.4), c, size * (.009 + .02 * Math.random() ** 2), SPARK, Math.random(), Math.random() * 90, between(.2, .95), .3, 1, .8, .05)
  }

  flash(p: Vector3, size: number, c: Tint, life = .7, alpha = 1, kind: Kind = STAR) {
    this.#free(p, new Vector3(0, 1, 0), .001, life, c, size, kind, 0, 0, alpha, 0, 0, 1, 0)
  }

  /** Climbs, thins out and turns into stars. */
  ascend(from: Vector3, to: Vector3, count: number, c: Tint, spread = 1, life = 9) {
    const way = to.clone().sub(from), reach = way.length(), shared = Math.random() * 90
    way.normalize()
    for (let i = 0; i < count; i++) {
      const t = Math.random() ** .75, star = Math.random() < .10 * t + .02, p = from.clone().add(new Vector3(jitter(spread), jitter(spread * .6), jitter(spread)).multiplyScalar(.15 + .7 * t))
      this.#free(p, way, reach, life * between(.6, 1.15), blend(c, PEARL, t * .7), star ? mix(.16, .42, Math.random() ** 2) : .012 + .022 * Math.random() ** 2,
        star ? STAR : SPARK, t, shared, star ? .9 : between(.5, 1), .12, .6, .55, .16, Math.random() * .8)
    }
  }
}
