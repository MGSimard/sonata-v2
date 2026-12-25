import { isSharp, middles } from "./grand.mjs"

// Decides which hand and which finger plays each note, only from the notes that have come so far. Every way to share a chord
// between the hands is priced in metres of travel, and the cheapest wins. A hand that is where it needs to be pays nothing to
// stay, so the same chord always gets the same fingers.
//
// Pricing each fingering and discouraging the same finger twice in a row follow Zhu, Ramakrishnan, Hamann and Neff, "A system for
// automatic animation of piano performances", 2012, doi.org/10.1002/cav.1477. So do the thumb passing under the fingers and the
// fingers passing over the thumb, which in their system also cost extra. How far a hand goes as it crosses was measured from real pianists.

export interface Hand {
  /** Where its middle fingertip goes, along the keyboard. */
  at: number
  /** The key under each finger from the thumb, or -1. */
  holds: number[]
  /** The keys each finger played in the last chord, or -1. */
  keys: number[]
  /** The finger that played last, on which key, and when. */
  last: number
  key: number
  struck: number
  /** How much it had been playing when it last struck. It gains one with each chord and forgets within a second or so. */
  busy: number
  /** The finger the hand is crossing at, which stays on or over its key `around` until the hand has passed, or -1. */
  turn: number
  around: number
  /** The thumb gets ready to pass under. */
  tuck: boolean
  /** It just played the same key again. */
  repeat: boolean
}
type Choice = Pick<Hand, "at" | "holds" | "turn"> & { cost: number }
/** A key a hand could play or already holds, with its price on every finger and its price left out. `nth` is its place in the chord, or -1. */
interface Item { key: number; nth: number; x: number; on: number[]; out: number }

/** Notes this close together are one chord, however unevenly they land: from the note before, and from the first. */
const NEXT = .06, WHOLE = .1
/** How far each finger reaches from its place in the hand, towards the thumb's side and towards the little finger's. */
const INWARD = [.062, .022, .018, .02, .016], OUTWARD = [.03, .016, .018, .022, .032]
/** How much each finger minds reaching, which finger it would rather be, and what a sharp adds. */
const STRAIN = [40, 120, 120, 120, 100], FINGER = [.003, 0, 0, .003, .006], ON_SHARP = [.05, 0, 0, 0, .012]
/** To play a new key with the finger that just played another, to change fingers on a held key, to give up the finger a key had in
 * the last chord, and to let go of a key early. */
const AGAIN = .06, SWAP = .04, HABIT = .03, LET_GO = .4, LET_GO_PEDAL = .1
/** To cross at each finger, how far a crossing reaches, and how far the thumb goes under the hand. */
const CROSS = [.004, .02, 0, .004], CROSS_REACH = .075, UNDER = .042
/** What the little finger costs when a run could go on past it. */
const LAST_FINGER = .11
/** Prices closer than this may only differ by rounding. */
const ROUNDING = 1e-9
/** The room two hands need side by side, and how far past the middle of the piano a hand can cross. */
const APART = .125, ACROSS = .62

/** What it costs to move a hand. A leap is a leap, however far, but a hand in the middle of something is needed where it is. */
const travel = (d: number, busy: number) => .3 * (1 - Math.exp(-Math.abs(d) / .3)) + busy * .22 * (1 - Math.exp(-((d / .25) ** 2)))
/** Hands that share a place are in each other's way. Fully crossed is easier than on top of each other. */
const crowded = (gap: number) => gap >= APART ? 0 : gap > 0 ? .25 * (1 - gap / APART) : .08 + .17 * Math.max(0, 1 + gap / .15)

/** The keys that one hand is given, and the least they can cost it from each one on: by the first finger that is still free, and while none has a key yet. */
interface Share { items: Item[]; least: number[][]; open: number[] }

/** Prices the best that five fingers could do with `items` from `from` up to `to`, if the hand could be everywhere at once. */
function cheapest(items: Item[], from: number, to: number, rows?: number[][]) {
  let after = [0, 0, 0, 0, 0, 0]
  for (let i = to - 1; i >= from; i--) {
    const { on, out } = items[i]!, row = [0, 0, 0, 0, 0, out + after[5]!]
    for (let f = 4; f >= 0; f--) row[f] = Math.min(out + after[f]!, on[f]! + after[f + 1]!, row[f + 1]!)
    after = row
    if (rows) rows[i] = row
  }
  return after[0]!
}

function shareOf(items: Item[], span: number): Share {
  const { length } = items, least: number[][] = Array(length + 1).fill([0, 0, 0, 0, 0, 0]), open: number[] = Array(length + 1).fill(0)
  cheapest(items, 0, length, least)
  // Past the span of a hand from the first key it takes, everything is left out.
  for (let i = length - 1, to = length, beyond = 0; i >= 0; i--) {
    while (items[to - 1]!.x > items[i]!.x + span) beyond += items[--to]!.out
    open[i] = Math.min(items[i]!.out + open[i + 1]!, cheapest(items, i, to) + beyond)
  }
  return { items, least, open }
}

export class Fingering {
  readonly left: Hand
  readonly right: Hand
  /** The hand on top when they cross. */
  over: "left" | "right" = "left"
  #heard = -Infinity
  /** The chord being played: its keys, when it began and both hands before it. */
  #chord = { keys: [] as number[], began: -Infinity, latest: -Infinity, left: null as Hand | null, right: null as Hand | null }
  /** The last single note, and which way single notes are running. */
  #single = -1
  #run = 0

  /** `left` and `right` are where the fingertips rest along the keyboard, from the thumb. */
  constructor(left: number[], right: number[]) {
    const hand = (tips: number[]) => ({ at: tips[2]!, holds: tips.map(() => -1), keys: tips.map(() => -1), last: 2, key: -1, struck: -Infinity, busy: 0, turn: -1, around: -1, tuck: false, repeat: false })
    this.left = hand(left)
    this.right = hand(right)
    const places = this.#places = { left: left.map(x => left[2]! - x), right: right.map(x => x - right[2]!) }
    this.#span = Math.max(...Object.values(places).map(places => Math.max(...places.map((x, f) => x + OUTWARD[f]!)) - Math.min(...places.map((x, f) => x - INWARD[f]!)))) + ROUNDING
  }
  readonly #places
  /** How far apart the keys can be that one hand holds. */
  readonly #span

  /** Takes in what was pressed and let go since the last call. */
  follow(time: number, presses: Float32Array) {
    for (const hand of [this.left, this.right])
      for (const [f, key] of hand.holds.entries()) if (key >= 0 && time > presses[3 * key + 1]! + .05) hand.holds[f] = -1
    const fresh: number[] = []
    for (let i = 0; i < 88; i++) if (presses[3 * i + 2]! > 0 && presses[3 * i]! > this.#heard && presses[3 * i]! <= time) fresh.push(i)
    fresh.sort((p, q) => presses[3 * p]! - presses[3 * q]!)
    // Once the finger it crossed at is free, the hand opens over its new place.
    for (const hand of [this.left, this.right]) if (hand.turn >= 0 && time - hand.struck > .14 && this.#passed(hand)) {
      hand.at = this.#open(hand)
      hand.turn = -1
    }
    const pedal = presses[264]! > 0
    for (const key of fresh) {
      this.#hear(key, presses[3 * key]!, pedal)
      this.#heard = presses[3 * key]!
    }
    // A hand that has crossed goes home when it has nothing left to do there.
    const crossed = this[this.over], under = this.over === "left" ? this.right : this.left
    if (this.right.at < this.left.at && crossed.holds.every(key => key < 0) && time - crossed.struck > .55)
      crossed.at = under.at + (this.over === "left" ? -APART : APART) * 1.2
  }

  #passed = (hand: Hand) => hand.turn >= 0 && hand.holds[hand.turn]! < 0
  /** Where a hand that has crossed goes, with the finger that played last in its own place. */
  #open = (hand: Hand) => middles[hand.key]! - (hand === this.right ? this.#places.right[hand.last]! : -this.#places.left[hand.last]!)

  #hear(key: number, at: number, pedal: boolean) {
    const chord = this.#chord
    if (at - chord.latest > NEXT || at - chord.began > WHOLE || !chord.left || !chord.right) {
      // The next note is planned as if a hand that has crossed were open already.
      const before = (hand: Hand) => ({ ...hand, holds: [...hand.holds], at: this.#passed(hand) ? this.#open(hand) : hand.at })
      const only = chord.keys.length === 1 ? chord.keys[0]! : -1
      const step = only >= 0 && this.#single >= 0 ? only - this.#single : 0
      this.#run = Math.abs(step) <= 4 ? Math.sign(step) : 0
      this.#single = only
      Object.assign(chord, { keys: [], began: at, left: before(this.left), right: before(this.right) })
    }
    chord.latest = at
    if (!chord.keys.includes(key)) chord.keys.push(key)
    chord.keys.sort((p, q) => p - q)
    this.#plan(at, pedal)
  }

  #lately = (hand: Hand) => hand.busy * Math.exp(-(this.#chord.began - hand.struck) / .6)

  /** Shares the whole chord out again from where the hands were before it. */
  #plan(at: number, pedal: boolean) {
    const { keys, left, right } = this.#chord as { keys: number[], left: Hand, right: Hand }
    // A held key that was let go or struck again since is no longer held.
    let best: { left: Choice, right: Choice, cost: number, rank: number } | undefined
    const run = keys.length === 1 && Math.sign(keys[0]! - this.#single) === this.#run ? this.#run : 0
    const forLeft = this.#price("left", left, keys, pedal, run), forRight = this.#price("right", right, keys, pedal, run)
    // Every way to share them, the most promising first. The left hand takes the keys below the `s`th, or those above it if the hands cross.
    const low = (all: Item[], s: number) => shareOf(all.filter(({ nth }) => nth < s), this.#span), high = (all: Item[], s: number) => shareOf(all.filter(({ nth }) => nth < 0 || nth >= s), this.#span)
    // Crossing over the thumb has prices of its own, which are never below 0.
    const floor = ({ open }: Share) => keys.length > 1 ? open[0]! : Math.min(0, open[0]!)
    const ways = keys.flatMap((_, s) => s ? [[low(forLeft, s), high(forRight, s)], [high(forLeft, s), low(forRight, s)]] : [[low(forLeft, 0), high(forRight, 0)]])
      .concat([[low(forLeft, keys.length), high(forRight, keys.length)]]).map(([l, r], rank) => ({ l: l!, r: r!, rank, least: floor(l!) + floor(r!) })).sort((p, q) => p.least - q.least)
    for (const { l: mine, r: other, rank, least } of ways) {
      const most = (best?.cost ?? Infinity) + ROUNDING
      if (least > most) break
      const l = this.#fit("left", left, mine, keys, run, most - floor(other))
      if (l.cost + floor(other) > most) continue
      const r = this.#fit("right", right, other, keys, run, most - l.cost)
      let cost = l.cost + r.cost
      const idle = [l, r].map(hand => hand.holds.every(key => key < 0)), gap = r.at - l.at
      if (idle[0] || idle[1]) {
        // A hand with nothing to do makes room.
        const room = Math.max(0, APART - Math.abs(gap)), way = gap < 0 ? -1 : 1
        if (idle[0]) l.at -= way * room
        else r.at += way * room
        cost += .3 * room + (gap < 0 ? .08 : 0)
      } else cost += crowded(gap)
      if (!best || cost < best.cost || cost === best.cost && rank < best.rank) best = { left: l, right: r, cost, rank }
    }
    // Whichever hand travels furthest to cross goes over.
    if (best!.right.at < best!.left.at + APART && right.at >= left.at + APART * .9)
      this.over = Math.abs(best!.left.at - left.at) >= Math.abs(best!.right.at - right.at) ? "left" : "right"
    for (const side of ["left", "right"] as const) {
      const hand = this[side], before = this.#chord[side]!, plan = best![side]
      hand.at = plan.at
      hand.holds = plan.holds
      const played = plan.holds.flatMap((key, f) => keys.includes(key) ? [f] : [])
      if (played.length) {
        hand.turn = plan.turn
        hand.around = plan.turn < 0 ? -1 : before.key
      }
      hand.keys = plan.holds.map(key => keys.includes(key) ? key : -1)
      hand.last = played.length ? played[Math.floor(played.length / 2)]! : before.last
      hand.key = played.length ? plan.holds[hand.last]! : before.key
      hand.repeat = played.length > 0 && hand.key === before.key && at - before.struck < .6
      hand.struck = played.length ? at : before.struck
      hand.busy = played.length ? this.#lately(before) + 1 : before.busy
      hand.tuck = run * (side === "right" ? 1 : -1) > 0 && played.length === 1 && hand.last > 0 && hand.last < 4
    }
  }

  /** What a hand could play of the chord and what it already holds, from its thumb's side. */
  #price(side: "left" | "right", hand: Hand, chord: number[], pedal: boolean, run: number): Item[] {
    const way = side === "right" ? 1 : -1, alone = chord.length === 1 && this.#single >= 0 && this.#lately(hand) > .3
    return [...chord.map((key, nth) => ({ key, nth, held: -1 })), ...hand.holds.flatMap((key, held) => key >= 0 && !chord.includes(key) ? [{ key, nth: -1, held }] : [])]
      .sort((p, q) => way * (p.key - q.key)).map(({ key, nth, held }) => {
        const sharp = isSharp(key), again = held < 0 && alone && this.#single !== key
        return {
          key, nth, x: way * middles[key]!,
          on: FINGER.map((price, f) => price + (sharp ? ON_SHARP[f]! : 0) + (held >= 0 && held !== f ? SWAP : 0) + (again && hand.last === f ? AGAIN : 0) + (f === 4 && run * way > 0 && hand.last < 4 && !sharp ? LAST_FINGER : 0) - (hand.keys[f] === key ? HABIT : 0)),
          // The top and the bottom of a chord matter most.
          out: held >= 0 ? run ? .02 : pedal ? LET_GO_PEDAL : LET_GO : key === chord.at(-1) ? 1.1 : key === chord[0] ? 1 : .7,
        }
      })
  }

  /** The best one hand can do with its share, `items`. Lengths run from its thumb to its little finger. Whatever costs more than `most` is no use, so it stops looking there. */
  #fit(side: "left" | "right", hand: Hand, { items, least, open }: Share, chord: number[], run: number, most: number): Choice {
    const way = side === "right" ? 1 : -1, places = this.#places[side], from = way * hand.at, busy = this.#lately(hand), reach = places[4]! + OUTWARD[4]! + ROUNDING
    const best: Choice = { at: hand.at, holds: places.map(() => -1), turn: -1, cost: Infinity }, holds = places.map(() => -1)
    /** `strain` is what the fingers chosen so far cost wherever the hand goes, which more fingers only add to. `weight` and `mean` carry it on. */
    const visit = (i: number, next: number, low: number, high: number, cost: number, weight: number, mean: number, strain: number) => {
      while (i < items.length && (next > 4 || items[i]!.x > high + reach)) cost += items[i++]!.out
      if (cost + strain + (weight ? least[i]![next]! : open[i]!) > Math.min(best.cost + ROUNDING, most)) return
      if (i === items.length) return this.#place(best, holds, places, way, from, busy, low, high, cost, run)
      const { key, x, on, out } = items[i]!
      for (let f = next; f < 5; f++) {
        const place = x - places[f]!, l = Math.max(low, place - OUTWARD[f]!), h = Math.min(high, place + INWARD[f]!)
        if (l > h) continue
        const all = weight + STRAIN[f]!, off = place - mean
        holds[f] = key
        visit(i + 1, f + 1, l, h, cost + on[f]!, all, mean + off * STRAIN[f]! / all, strain + off * off * weight * STRAIN[f]! / all)
        holds[f] = -1
      }
      visit(i + 1, next, low, high, cost + out, weight, mean, strain)
    }
    visit(0, 0, -ACROSS, Infinity, 0, 0, 0, 0)
    if (chord.length === 1 && items.some(({ nth }) => nth === 0)) this.#cross(best, hand, chord[0]!, places, way)
    return best
  }

  /** A line of single notes can turn at the thumb: it passes under the finger that just played, or a finger passes over it. */
  #cross(best: Choice, hand: Hand, key: number, places: number[], way: number) {
    const turn = hand.last, around = hand.key, x = way * middles[key]!
    if (around < 0 || turn > 3 || this.#chord.began - hand.struck > .8 || hand.holds.some((held, f) => held >= 0 && f !== turn)) return
    const step = x - way * middles[around]!
    if (Math.abs(step) > CROSS_REACH || (turn ? step <= 0 : step >= 0)) return
    // The hand only goes as far as the thumb can follow under it, and goes on once the thumb or the finger is free.
    const thumb = turn ? x : x - step
    for (const f of turn ? [0] : [1, 2, 3]) {
      const long = turn || f, place = Math.max((turn ? x - step : x) - places[long]!, thumb - places[0]! - UNDER)
      if (place < -ACROSS) continue
      const reach = place + places[long]! - (turn ? x - step : x)
      const price = CROSS[long]! + FINGER[f]! + (isSharp(key) ? ON_SHARP[f]! : 0) + travel(place - way * hand.at, 0) + 8 * reach ** 2 + .3 * Math.max(0, -place - .1)
      if (price < best.cost) Object.assign(best, { at: way * place, holds: places.map((_, g) => g === f ? key : g === turn ? hand.holds[g]! : -1), turn, cost: price })
    }
  }

  /** Finds the best place for a hand whose fingers are chosen, and keeps it if it beats `best`. */
  #place(best: Choice, holds: number[], places: number[], way: number, from: number, busy: number, low: number, high: number, cost: number, run: number) {
    let strain = 0, middle = 0, first = -1
    for (const [f, key] of holds.entries()) if (key >= 0) {
      strain += STRAIN[f]!
      middle += STRAIN[f]! * (way * middles[key]! - places[f]!)
      first = f
    }
    if (first < 0) {
      if (cost < best.cost) Object.assign(best, { at: way * from, holds: [...holds], turn: -1, cost })
      return
    }
    middle /= strain
    const slack = 1 / (2 * strain), clamp = (v: number) => Math.min(high, Math.max(low, v))
    for (const place of [clamp(middle), clamp(from), clamp(middle + Math.min(slack, Math.max(-slack, from - middle)))]) {
      let price = cost + travel(place - from, busy) + .3 * Math.max(0, -place - .1)
      for (const [f, key] of holds.entries()) if (key >= 0) price += STRAIN[f]! * (way * middles[key]! - places[f]! - place) ** 2
      // When a run makes the hand move, it moves far enough to have fingers left for what comes next.
      if (run && Math.abs(place - from) > .012) price += .4 / (1 + (run * way > 0 ? 4 - first : first))
      // Across the other hand, one note goes to a long finger.
      if (-place > .1 && first === 0 && holds.every((key, f) => f === 0 || key < 0)) price += .08
      if (price < best.cost) Object.assign(best, { at: way * place, holds: [...holds], turn: -1, cost: price })
    }
  }
}
