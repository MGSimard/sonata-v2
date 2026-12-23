import { HIGHEST_NOTE, isSharp, LOWEST_NOTE } from "../engine/keymap"
import { blend, smooth, type Tint } from "./palette"

// Seconds of playing, then the time the sky takes to warm and cool.
const PASSAGE = 30, RISE = 10, RETURN = 12, REST = 45
const GAP = 2, QUIET = 4.5, STAY = 65

/** How fast a Stem rises, in metres a second. Its length is how long the key was held. */
export const SPEED = .22
/** Heights above the keys, in metres, where a Stem starts to dissolve and where it has gone. */
export const FADE = [.95, 1.45] as const
/** Seconds the sparks rising from a key can outlive it. */
const SPARKS = 2.6
/** Stems that can be in the air at once. */
export const SLOTS = 128

/** What the playing does to the room: the Stems that rise from the keys, and the sunrise they share with the window. */
export class AfterHoursSong {
  /** How far the sun has risen, from 0 to 1. */
  light = 0
  /** The colour of every Stem, including those already held. */
  colour: Tint = MOONLIGHT
  // Each Stem: key x, key top, half width and a seed; then press and release times.
  readonly notes = new Float32Array(SLOTS * 4)
  readonly times = new Float32Array(SLOTS * 2).fill(-1)
  /** When each Stem and its last sparks are gone. */
  readonly freeAt = new Float64Array(SLOTS)
  #slots = new Map<number, number>()
  #held = new Set<number>()
  #lastRelease = -Infinity
  #passage = 0
  #last = 0
  #sunrise?: number
  #return?: number
  #readyAt = 0

  press(id: number, place: number, time: number) {
    if (!this.#held.size && time - this.#lastRelease > GAP) this.#last = time
    this.#held.add(id)
    const note = Math.round(place * (HIGHEST_NOTE - LOWEST_NOTE))
    // Reuse the Stem that left longest ago, or failing that the one released first.
    let slot = 0
    for (let i = 1; i < SLOTS; i++) if (this.freeAt[i]! < this.freeAt[slot]!) slot = i
    this.#slots.set(id, slot)
    this.freeAt[slot] = Infinity
    this.notes.set([KEYS[note * 3]!, KEYS[note * 3 + 1]!, KEYS[note * 3 + 2]!, Math.random()], slot * 4)
    this.times.set([time, 1e6], slot * 2)
  }

  release(id: number, time: number) {
    this.#held.delete(id)
    this.#lastRelease = time
    const slot = this.#slots.get(id)
    if (slot === undefined) return
    this.#slots.delete(id)
    this.times[slot * 2 + 1] = time
    this.freeAt[slot] = time + Math.max(FADE[1] / SPEED, SPARKS) + .2
  }

  update(time: number) {
    const quiet = this.#held.size ? 0 : time - this.#lastRelease
    const elapsed = Math.max(0, time - this.#last)
    this.#last = time
    if (this.#sunrise === undefined) {
      this.#passage = Math.max(0, this.#passage + (quiet > GAP ? -3 : 1) * elapsed)
      if (this.#passage < PASSAGE || !this.#held.size || time < this.#readyAt) return
      this.#sunrise = time
    }
    const age = time - this.#sunrise
    if (this.#return === undefined && (age >= STAY || (age >= RISE && quiet >= QUIET))) this.#return = time
    const light = this.#return === undefined ? smooth(0, RISE, age) : 1 - smooth(0, RETURN, time - this.#return)
    this.light = light
    this.colour = blend(blend(MOONLIGHT, SILVER, smooth(0, .48, light)), SUNLIGHT, smooth(.35, 1, light))
    if (this.#return !== undefined && light === 0) {
      this.#sunrise = this.#return = undefined
      this.#passage = 0
      this.#readyAt = time + REST
    }
  }
}

// Display colours, like the room before the glare pass.
const MOONLIGHT: Tint = [.47, .73, 1]
const SILVER: Tint = [.91, .94, 1]
const SUNLIGHT: Tint = [1, .69, .36]

// Centres at the back of the key tops, in mm from the left edge of each C.
// Sharps on the grand are offset to leave room for the narrower natural keys.
const OCTAVE = [8.04, 21.90, 35.34, 48.77, 62.63, 78.71, 92.32, 105.06, 117.80, 130.18, 142.56, 156.72]
/** Each key's centre, top and the half width of its Stem. */
const KEYS = (() => {
  const keys = []
  for (let note = LOWEST_NOTE; note <= HIGHEST_NOTE; note++) {
    const sharp = isSharp(note)
    const mm = (Math.floor(note / 12) - 5) * 164.9 - 70.67 + OCTAVE[note % 12]!
    const x = note === LOWEST_NOTE ? -.601 : note === HIGHEST_NOTE ? .601 : mm / 1000
    keys.push(x, sharp ? .719 : .707, sharp ? .0068 : .0099)
  }
  return new Float32Array(keys)
})()
