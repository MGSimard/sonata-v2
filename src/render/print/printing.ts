import { BODY, PIANO, STAGE, WHALE } from "./drawing"
import { INKS, type Ink } from "./inks"
import { BLOCKS, DROPS, STREAMS } from "./pipelines"
import type { Block, Spot } from "./survey"

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** The sky changes the picture most, so it never waits longer than this many blocks. */
const SKY = 3
/** The colours come back one after another, each by this second of playing, however many notes there are. Blue is first and has every ink not named here. */
const WAVES: readonly (readonly [until: number, ...inks: Ink[]])[] = [[8], [14, "pine"], [20, "stone", "bark", "blush", "keyWarm"], [27, "red"]]
/** Seconds a held key goes on pouring, and between the drops it sends meanwhile. */
const HELD = 6, AGAIN = .8
/** Seconds the ink takes to leave the paper, for the first block and the last. The last colour to come is the first to go. */
const LIFTS = [9, 24] as const
const LIMB = 10
/** Where streams leave the open lid: so many places, from the middle this far to either side. */
const PLACES = 9, LID = 705, WIDE = 64
/** Half the width of a stream. */
const THIN = 4.6

interface Flight { slot: number; block: number; spot: Spot; key: number; place: number; lands: number; until: number; from: number; way: number; leaves: number }

/** Prints the picture, one block for one note. The ink leaves the piano in a stream, lands somewhere on a block and spreads through it. */
export class Printing {
  /** For every stream: when it left, how long it flies, when the key was let go and its own chance, then where it lands, on what and in which ink, then where it starts, how wide it is and how far to the side it leans. */
  readonly streams = new Float32Array(STREAMS * 12)
  /** For every block: where its ink landed, how far it has spread from there, and how much ink was there already, plus 2 while drops still move in it. */
  readonly blocks = new Float32Array(BLOCKS * 4)
  /** For every drop: when and where it landed, then the block, plus a fraction for how wide it spreads. */
  readonly drops = new Float32Array(DROPS * 4)
  readonly #blocks: Block[]
  readonly #whale = WHALE
  /** From the largest to the smallest, without the paper, the piano and the fish. */
  readonly #order: number[]
  readonly #wave: number[]
  /** Whether a block has its ink, or ink on the way. */
  readonly #taken: boolean[]
  readonly #ink: number[]
  readonly #start: number[]
  readonly #stirred: number[]
  #flights: Flight[] = []
  #slot = 0
  #drop = 0
  #view: [left: number, right: number, foot: number] = [0, 1600, 740]
  #awake = false
  #time = 0

  /** The sky has begun to take its ink, from here on the sheet. */
  onSky: (x: number) => void = () => {}

  constructor(blocks: Block[]) {
    this.#blocks = blocks
    this.#order = blocks.map((_, id) => id).filter(id => id > PIANO && id !== this.#whale && blocks[id]!.size > 3).sort((a, b) => blocks[b]!.size - blocks[a]!.size)
    this.#wave = blocks.map(({ ink }, id) => id === this.#whale ? WAVES.length - 1 : Math.max(0, WAVES.findIndex(([, ...inks]) => inks.includes(INKS[ink]!))))
    this.#taken = blocks.map((_, id) => !id)
    this.#ink = blocks.map((_, id) => id ? 0 : 1)
    this.#start = blocks.map(() => -1)
    this.#stirred = blocks.map(() => -99)
  }

  /** What the screen shows of the sheet. Ink never flies out of view. */
  look(left: number, right: number, foot: number) { this.#view = [left, right, foot] }

  /** `played` is how many seconds of music there have been, and `stirring` whether the fish has begun to rise. */
  press(key: number, place: number, time: number, played: number, stirring: boolean) {
    if (!this.#taken[PIANO]) this.#land(PIANO, [STAGE[0], STAGE[1] - 60, 0, 0], time, place)
    this.#stirred[PIANO] = time
    const open = this.#order.filter(id => this.#spots(id).length), left = open.filter(id => !this.#taken[id])
    this.#fill(open, Math.min(WAVES.length, ...left.map(id => this.#wave[id]!)), time)
    if (stirring && Math.random() < (this.#taken[this.#whale] ? .45 : .8)) return this.#send(this.#whale, key, place, time)
    // Slow playing sends each note further, so that any piece prints the picture in the same time.
    let due = left.length - open.length, since = 0
    WAVES.forEach(([until], wave) => {
      due += open.filter(id => this.#wave[id] === wave).length * clamp((played + 1 - since) / (until - since))
      since = until
    })
    const many = Math.min(left.length, clamp(Math.ceil(due), 0, 5)), sky = this.#order[0]!
    for (let i = 0; i < many; i++) {
      const wave = Math.min(...left.map(id => this.#wave[id]!))
      const id = left.includes(sky) && open.length - left.length >= SKY ? sky : this.#pick(left.filter(id => this.#wave[id] === wave), place)
      left.splice(left.indexOf(id), 1)
      this.#send(id, key, place, time)
    }
    if (many) return
    // Ahead of time, a note stirs what is printed already.
    const done = open.filter(id => this.#taken[id])
    if (done.length) this.#send(this.#pick(done, place), key, place, time)
  }

  /** What shows too little for a stream to land on takes its ink by itself, once the rest of its colour is on the paper. */
  #fill(open: number[], wave: number, time: number) {
    for (let id = PIANO + 1; id < this.#blocks.length; id++) {
      if (id === this.#whale || this.#taken[id] || this.#wave[id]! >= wave || open.includes(id)) continue
      const [left, top, right, foot] = this.#blocks[id]!.reach
      this.#taken[id] = true
      this.#start[id] = time + 2.5 * Math.random()
      this.blocks.set([this.#along(id, (left + right) / 2), (top + foot) / 2], id * 4)
    }
  }

  release(key: number, time: number) {
    for (const flight of this.#flights) if (flight.key === key && flight.until > time) {
      flight.until = time
      this.streams[flight.slot * 12 + 2] = time
    }
  }

  #spots(id: number) {
    const [left, right, foot] = this.#view
    return this.#blocks[id]![this.#awake ? "awake" : "asleep"].filter(([, , x, y]) => x > left && x < right && y < foot)
  }

  /** Low notes print the large shapes and high notes the small ones. What has just been stirred waits its turn. */
  #pick(from: number[], place: number) {
    const rank = clamp((place - .2) / .6)
    let best = from[0]!, least = Infinity
    for (const id of from) {
      const score = Math.abs(from.indexOf(id) / from.length - rank) + .3 * Math.random() + .5 * Math.exp(-Math.max(0, this.#time - this.#stirred[id]!) / 2.5)
      if (score < least) { least = score; best = id }
    }
    return best
  }

  #send(id: number, key: number, place: number, time: number) {
    const all = this.#spots(id), clear = all.filter(([, , x, y]) => y < 440 || x < 540 || x > 810), spots = clear.length ? clear : all, spot = spots[Math.floor(Math.random() * spots.length)]
    if (!spot) return
    const block = this.#blocks[id]!, y = STAGE[1] - 66 + 4 * Math.random(), way = clamp(Math.atan2(spot[2] - LID, y - spot[3]) / 1.9, -1, 1), from = this.#from(way, time), lean = from / (PLACES - 1) * 2 - 1, x = LID + WIDE * lean, far = Math.hypot(spot[2] - x, spot[3] - y)
    const slot = this.#slot++ % STREAMS, flies = .85 + far / 640 + .25 * Math.random()
    this.streams.set([time, flies, time + HELD, Math.random(), spot[0], spot[1], block.group + 16 * id, block.ink, x, y, THIN, lean], slot * 12)
    this.#flights = this.#flights.filter(flight => flight.slot !== slot || flight.lands > time)
    this.#flights.push({ slot, block: id, spot, key, place, lands: time + flies * .97, until: time + HELD, from, way, leaves: time + flies * .7 })
    this.#taken[id] = true
    this.#stirred[id] = time
  }

  /** Streams leave side by side in the order they fan out, so that none has to cross another. */
  #from(way: number, time: number) {
    const near = this.#flights.filter(({ until, leaves }) => Math.max(until, leaves) > time)
    let best = 0, least = Infinity
    for (let from = 0; from < PLACES; from++) {
      const score = near.reduce((sum, other) => sum + (other.from === from ? 3 : (from - other.from) * (way - other.way) < 0 ? 2 : 0), Math.abs(from - (way + 1) / 2 * (PLACES - 1)))
      if (score < least) { least = score; best = from }
    }
    return best
  }

  #land(id: number, [x, y]: Spot, time: number, place: number) {
    this.#taken[id] = true
    this.#stirred[id] = time
    const at = this.#along(id, x)
    if (this.#start[id]! < 0 && this.#ink[id]! < 1) {
      this.#start[id] = time
      this.blocks.set([at, y], id * 4)
      if (id === this.#order[0]) this.onSky(x)
    }
    this.drops.set([time, at, y, id + lerp(.105, .045, place)], this.#drop++ % DROPS * 4)
  }
  /** What lives along the fish is measured in units again. */
  #along(id: number, x: number) { return this.#blocks[id]!.group >= LIMB ? x * BODY : x }

  /** `silent` is how long nothing has been played for. */
  update(time: number, elapsed: number, awake: boolean, silent: boolean) {
    this.#time = time
    this.#awake = awake
    this.#flights = this.#flights.filter(flight => {
      if (time < flight.lands) return true
      this.#land(flight.block, flight.spot, time, flight.place)
      flight.lands += AGAIN
      return flight.lands < flight.until
    })
    for (let id = 1; id < this.#blocks.length; id++) {
      const { reach: [left, top, right, foot] } = this.#blocks[id]!, o = id * 4, start = this.#start[id]!
      let spread = 0
      if (start >= 0) {
        const x = this.blocks[o]!, y = this.blocks[o + 1]!, whole = id === PIANO ? 420 : Math.min(1500, Math.hypot(Math.max(x - this.#along(id, left), this.#along(id, right) - x), Math.max(y - top, foot - y))) * 1.1 + 90
        // The fish takes its time, because its ink washes the hills off it.
        const t = (time - start) / (.8 + whole / (id === WHALE ? 150 : 330))
        spread = whole * (1 - (1 - Math.min(1, t)) ** 1.8)
        if (t >= 1) {
          this.#start[id] = -1
          this.#ink[id] = 1
          spread = 0
        }
      } else if (silent && this.#ink[id]! > 0) {
        const ink = this.#ink[id] = Math.max(0, this.#ink[id]! - elapsed / lerp(...LIFTS, 1 - (this.#wave[id]! + id * .618 % 1) / WAVES.length))
        if (ink < .5) this.#taken[id] = false
      }
      this.blocks[o + 2] = spread
      this.blocks[o + 3] = this.#ink[id]! + (time - this.#stirred[id]! < 9 ? 2 : 0)
    }
    this.blocks[3] = 1
  }

  get wide() { return this.#view[1] - this.#view[0] }
  /** How much of what blue, green and the warm colours cover is printed. */
  colours() {
    const all = [0, 0, 0, 0], inked = [0, 0, 0, 0]
    for (const id of this.#order) {
      const wave = this.#wave[id]!, { size } = this.#blocks[id]!
      all[wave]! += size
      inked[wave]! += size * (this.#start[id]! >= 0 ? .5 : this.#ink[id]!)
    }
    return inked.map((size, wave) => size / all[wave]!) as [number, number, number, number]
  }

  /** How many streams there may be to draw. */
  get many() { return Math.min(STREAMS, this.#slot) }
}
