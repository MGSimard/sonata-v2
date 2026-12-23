// What the music does to the Winter Clearing. Nothing shows while a passage builds. When it has gone on long enough, a strong
// moment sets it off: the moon dims and the snow hangs still, then the aurora opens down the valley and follows the playing.
// It leaves when the music does, and the moon comes back.

/** How the sky stands: each from 0 to 1. `moon` is its light, `open` how far the aurora has appeared, `active` how far it has broken from quiet arcs into folds and rays. */
export interface SkyState { moon: number; open: number; active: number }
/** A wave of brightness that notes send through the aurora: when it set out, where on the piano from 0 to 1 they lie, and its strength. */
export interface Pulse { start: number; place: number; power: number }
/** How many waves can run through it at once. */
export const PULSES = 5

/** Seconds of steady playing before it may begin, how long it then waits for a strong moment, and how long it rests afterwards. */
const PASSAGE = 30, PATIENCE = 8, REST = 45
/** A gap this long between notes still counts as playing on. */
const GAP = 2
/** A strong moment: this many notes at once, or this many within a couple of seconds. */
const STRONG = { chord: 3, run: 8 }
/** Seconds the moon takes to dim, the hush until the first light, and how long the aurora takes to cross the sky. */
const DIM = 6, HUSH = 7.5, OPENING = 20
/** How long it stays at least and at most, and the silence that lets it go. */
const STAY = { least: 35, most: 170, silence: 4.5 }
/** Seconds it takes to leave, and when in that the moon starts to return. */
const LEAVE = 15, MOONRISE = 7

/** Seconds between waves in the aurora, and how long each lasts. Notes closer together swell the same wave, so fast playing never flickers. */
const APART = 1.2, LASTS = 5
interface Wave extends Pulse { toward: number; wanted: number }

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export class WinterMusic {
  #held = new Set<number>()
  #recent: number[] = []
  #passage = 0
  #lastPress = -100
  /** The last time a key went down or came up. */
  #lastNote = -100
  #last = -1
  /** When the hush began, or undefined while the night is calm. */
  #began?: number
  /** When the aurora began to leave, and how it stood then. */
  #leaving?: { at: number; open: number; active: number }
  #restedAt = -1000
  #active = 0
  #fall = 0
  #pulses: Wave[] = []
  readonly #wait: number

  /** `wait` is how many seconds of playing it takes. */
  constructor(wait = PASSAGE) {
    this.#wait = wait
  }

  get hushed() {
    return this.#began !== undefined && this.#last < this.#began + HUSH
  }

  press(id: number, place: number, time: number) {
    this.#held.add(id)
    this.#recent = [...this.#recent.filter(t => time - t < 2), time]
    const together = this.#recent.filter(t => time - t < .07).length
    if (this.#held.size > 1 || time - this.#lastNote < GAP) this.#passage += time - this.#lastPress
    this.#lastPress = this.#lastNote = time
    if (this.#began !== undefined) {
      if (time < this.#began + HUSH) return
      const wave = this.#pulses.at(-1)
      if (wave && time - wave.start < APART) {
        wave.wanted += (1 - wave.wanted) * .16
        wave.toward += (place - wave.toward) * .3
      } else if (this.#pulses.length < PULSES) this.#pulses.push({ start: time, place, toward: place, power: 0, wanted: .45 })
      return
    }
    if (this.#passage < this.#wait || time - this.#restedAt < REST) return
    if (together >= STRONG.chord || this.#recent.length >= STRONG.run || this.#passage > this.#wait + PATIENCE) this.#began = time
  }

  release(id: number, time: number) {
    if (this.#held.delete(id)) this.#lastNote = Math.max(this.#lastNote, time)
  }

  /** The sky at this moment, and a clock for the falling snow, which can stand still. */
  update(time: number): SkyState & { fall: number; pulses: Pulse[] } {
    const step = this.#last < 0 ? 0 : Math.min(.1, time - this.#last)
    this.#last = time
    // A held note is still music.
    const silent = this.#held.size ? 0 : time - this.#lastNote
    this.#recent = this.#recent.filter(t => time - t < 2)
    if (this.#began === undefined) {
      if (silent > GAP) this.#passage = Math.max(0, this.#passage - step * 3)
      this.#fall += step
      return { moon: 1, open: 0, active: 0, fall: this.#fall, pulses: [] }
    }

    const t = time - this.#began, shown = t - HUSH
    let moon = 1 - smooth(0, DIM, t)
    let open = .6 * smooth(0, OPENING * .55, shown) + .4 * smooth(OPENING * .45, OPENING, shown)
    // It breaks from a quiet arc into folds and rays as the playing grows, slowly enough that the sky never jumps.
    const lively = clamp01(this.#recent.length / 13), wanted = silent > 2 ? .1 : .22 + .78 * lively
    const toward = Math.min(wanted, smooth(OPENING * .35, OPENING * 1.1, shown))
    this.#active += (toward - this.#active) * (1 - Math.exp(-step / (toward > this.#active ? 4 : 7)))
    if (!this.#leaving && shown > 0 && ((shown > STAY.least && silent > STAY.silence) || shown > STAY.most)) {
      this.#leaving = { at: time, open, active: this.#active }
    }
    let active = this.#active
    // The snow slows until it hangs, then sinks again as the sky opens.
    let speed = 1 - .97 * smooth(.5, 4.5, t) + .5 * smooth(3, OPENING, shown)
    if (this.#leaving) {
      const gone = time - this.#leaving.at
      open = this.#leaving.open * (1 - smooth(1, LEAVE, gone))
      active = this.#active = this.#leaving.active * (1 - smooth(0, LEAVE * .6, gone))
      moon = smooth(MOONRISE, LEAVE + 4, gone)
      speed += (1 - speed) * smooth(0, LEAVE, gone)
      if (gone > LEAVE + 4) {
        this.#began = this.#leaving = undefined
        this.#restedAt = time
        this.#passage = this.#active = 0
        this.#pulses = []
      }
    }
    this.#fall += step * speed
    const ease = 1 - Math.exp(-step / .5)
    for (const wave of this.#pulses) {
      wave.power += (wave.wanted - wave.power) * ease
      wave.place += (wave.toward - wave.place) * ease
    }
    this.#pulses = this.#pulses.filter(wave => time - wave.start < LASTS)
    return { moon, open, active, fall: this.#fall, pulses: this.#pulses }
  }
}
