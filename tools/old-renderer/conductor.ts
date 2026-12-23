import { Group, Vector3 } from "three"
import type { Moment } from "../../src/audio/ambience"
import { MAX_LAMPS, MAX_RINGS, MUSIC, SAPS } from "../../src/graphics/music"
import { GOLD, ICE, IRIS, PEARL, ROSE, between, blend, clamp01, jitter, linear, mix, smooth, type Tint } from "../../src/graphics/palette"
import { fuseRoute, koiRoute, noteRoute, ribbonRoute, Routes, strings, whaleRoute, type Route } from "./routes"
import { RIBBONS, Silk, THREADS, type Cloth } from "./silk"
import { GLOW, Sparks, STAR } from "./sparks"
import { girth, SHOAL, Spirits, type Spirit } from "./spirits"
import { SAKURA, at, crown, inTree } from "./stage"
import type { Surroundings } from "./translucent"

// Decides what the music sets loose. A note is a thread of silk. A run weaves a ribbon. When the
// music has gone on long enough, a ribbon dives into the roots: the tree ignites, night bursts
// outward from it across the water, and what lived underneath comes up.

const RIBBON_ROW = THREADS, KOI_ROW = RIBBON_ROW + RIBBONS, WHALE_ROW = KOI_ROW + SHOAL
const ROOT = new Vector3(SAKURA[0], 0, SAKURA[1]), HEART = new Vector3(SAKURA[0], 4, SAKURA[1])

/** Metres per second at which a note leaves the strings. */
const LEAVING = 6.5
/** The quickest tap still draws this many seconds of silk. */
const SHORTEST = .42
/** A run: this many notes within this many seconds, at most this often. */
const RUN = { notes: 9, within: 1.7, rest: 18 }
/** A chord: this many notes within this many seconds. */
const CHORD = { notes: 3, within: .07 }
/** Seconds of steady playing before the tree may wake, and how long it rests afterwards. */
const LONG_PASSAGE = 30, REST = 45
/** Seconds the fuse takes to reach the roots. */
const FUSE = 5.2
/** How long the night stays at least and at most, and the silence that lets it go. */
const NIGHT = { least: 26, most: 65, silence: 2.5 }
/** Metres at which a front has passed everything the eye can tell apart. */
const FAR = 430

interface Note extends Cloth {
  route: Route; place: number; press: number; release: number
  /** Distances already dusted and lit, and sparks still owed. */
  dusted: number; lamped: number; cinders: number
}
interface Lamp { p: Vector3; reach: number; tint: Tint; start: number; out: number; owner?: Note }
interface Ring { x: number; z: number; start: number; power: number; tint: Tint; speed: number }
interface Ribbon extends Cloth { route: Route; start: number; fuse: boolean; dusted: number; lamped: number; landed: boolean }
interface Being extends Spirit {
  route: Route; whale: boolean; start: number; speed: number; burnAt: number; surfaced: boolean; left: boolean; lamped: number
}

// Low notes are violet and the middle of the piano is gold, so silk stands out against the crown.
// High notes are blue, then ice.
const COLOURS: [place: number, tail: Tint, head: Tint][] = [
  [0, [.44, .34, .98], [.62, .50, 1]], [.27, [.92, .40, .86], [.72, .56, 1]], [.42, [1, .58, .34], [1, .74, .52]],
  [.52, [1, .74, .42], [1, .84, .62]], [.64, [.46, .42, 1], [.40, .74, 1]], [.82, [.36, .66, 1], [.50, .88, 1]], [1, [.50, .90, 1], [.82, .96, 1]],
]
function colours(place: number): [Tint, Tint] {
  const x = clamp01(place + jitter(.05)), i = Math.max(1, COLOURS.findIndex(([stop]) => stop >= x))
  const a = COLOURS[i - 1]!, b = COLOURS[i]!, t = smooth(.25, .75, (x - a[0]) / (b[0] - a[0]))
  return [blend(a[1], b[1], t), blend(a[2], b[2], t)]
}
/** Light for the blossom, in linear colour. Plain gold turns olive on pink petals, so warm light leans to peach. */
const light = (c: Tint, power: number): Tint => {
  const [r, g, b] = linear(blend(c, [1, .46, .46], .75 * smooth(0, .4, c[0] - c[2])))
  return [r * power, g * power, b * power]
}

const inCrown = (p: Vector3) => {
  const { across, up, toward } = inTree(p)
  return (across / 6.3) ** 2 + ((up - 4.9) / 3.1) ** 2 + (toward / 5.4) ** 2 < 1
}
const crownPoint = () => {
  const a = between(0, 6.283)
  return crown(Math.cos(a) * 5.6 * Math.sqrt(Math.random()), between(3.6, 7.6), 2.8 * Math.random() + .5)
}

export class Conductor {
  readonly group = new Group()
  /** Told when something happens that can be heard. */
  onMoment: (moment: Moment) => void = () => {}
  #routes = new Routes(WHALE_ROW + 1)
  #silk: Silk
  #sparks: Sparks
  #spirits: Spirits

  #notes: Note[] = []
  #held = new Map<number, Note>()
  #lamps: Lamp[] = []
  #rings: Ring[] = []
  #ribbons: Ribbon[] = []
  #beings: Being[] = []

  #recent: number[] = []
  #chordAt = -100
  #ribbonAt = -100
  /** Seconds of music so far in this passage. Nothing shows it. */
  #passage = 0
  #lastNote = -100
  /** When the tree caught light, or undefined while it sleeps. */
  #woke?: number
  #dawn?: number
  #restedAt = -1000
  #released = 0
  #last = 0
  #spill = 0

  constructor(around: Surroundings) {
    this.#silk = new Silk(this.#routes, around)
    this.#sparks = new Sparks(around)
    this.#spirits = new Spirits(this.#routes, around)
    this.group.add(this.#silk.group, this.#spirits.group, this.#sparks.mesh)
  }

  // ----- What the player does ------------------------------------------------

  press(id: number, place: number, time: number) {
    const taken = new Set(this.#notes.map(note => note.row))
    let row = 0
    while (taken.has(row)) row++
    if (row >= THREADS) {
      const oldest = this.#notes.find(note => note.release < Infinity) ?? this.#notes[0]!
      this.#forget(oldest)
      row = oldest.row
    }
    const route = this.#routes.write(row, noteRoute(place)), [from, to] = colours(place)
    const note: Note = {
      row, route, total: route.length, place, press: time, release: Infinity, from, to, head: 0, tail: 0,
      width: 0, alpha: 1, seed: Math.random(), burnt: 0, dusted: 0, lamped: 0, cinders: 0,
    }
    this.#notes.push(note)
    this.#held.set(id, note)

    this.#recent = [...this.#recent.filter(t => time - t < RUN.within), time]
    const together = this.#recent.filter(t => time - t < CHORD.within).length
    const crowd = 1 / (1 + this.#recent.length * .12)
    const p = strings(place)
    if (together === CHORD.notes && time - this.#chordAt > .3) {
      this.#chordAt = time
      for (let i = 0; i < 4; i++) this.#sparks.curl(strings(.5), new Vector3(jitter(.7), 1, jitter(.7)), 1.7, 46, blend(from, PEARL, .3), { petals: .12 })
    }
    this.#sparks.flash(p, .85, from, .6, .75 * crowd, GLOW)
    this.#sparks.flash(p, .55, blend(from, PEARL, .5), .5, mix(.4, 1, crowd))
    for (let i = 0; i < 3; i++) this.#sparks.curl(p, new Vector3(jitter(.5), 1, jitter(.5)), .9, Math.round(34 * crowd) + 8, from, { petals: 0, size: .8, life: 1.6 })

    if (time - this.#lastNote < 2) this.#passage += time - this.#lastNote
    this.#lastNote = time
    const ready = this.#asleep() && this.#passage > LONG_PASSAGE && time - this.#restedAt > REST
    // Wait for a strong moment in the music, but not forever.
    if (ready && (together >= CHORD.notes || this.#recent.length >= RUN.notes - 2 || this.#passage > LONG_PASSAGE + 8)) this.#weave(time, true)
    else if (this.#recent.length >= RUN.notes && together < CHORD.notes && time - this.#ribbonAt > RUN.rest) this.#weave(time, false)
  }

  release(id: number, time: number) {
    const note = this.#held.get(id)
    if (note) note.release = time
    this.#held.delete(id)
  }

  #asleep() {
    return this.#woke === undefined && !this.#ribbons.some(ribbon => ribbon.fuse)
  }

  // ----- Every frame ----------------------------------------------------------

  update(time: number) {
    const step = Math.min(.1, time - this.#last)
    this.#last = time
    if (time - this.#lastNote > NIGHT.silence) this.#passage = Math.max(0, this.#passage - step * 3)
    this.#sparks.begin(time)
    for (const note of [...this.#notes]) this.#moveNote(note, time, step)
    for (const ribbon of [...this.#ribbons]) this.#moveRibbon(ribbon, time, step)
    this.#awakening(time, step)
    for (const being of [...this.#beings]) this.#moveBeing(being, time, step)
    this.#silk.draw(this.#notes, this.#ribbons)
    this.#spirits.draw(this.#beings.filter(being => !being.whale), this.#beings.filter(being => being.whale))
    this.#sparks.end()
    this.#light(time)
  }

  #forget(note: Note) {
    this.#notes.splice(this.#notes.indexOf(note), 1)
  }

  #moveNote(note: Note, time: number, step: number) {
    const age = time - note.press, since = Math.max(0, time - note.release), L = note.total
    if (age < 0) return
    const reach = (t: number) => L * (1 - Math.exp(-LEAVING * Math.max(0, t) / L))
    const hold = Math.min(age, note.release - note.press)
    note.head = reach(age)
    note.tail = reach(age - Math.max(hold, SHORTEST))
    note.width = mix(.66, .42, note.place) * (.75 + .9 * smooth(0, 3.5, hold))
    const crowd = 1 / (1 + Math.max(0, this.#notes.length - 4) * .05)
    note.alpha = crowd * smooth(0, .25, age)
    const span = note.head - note.tail, burning = 1.5 + Math.min(2.4, span * .2)
    note.burnt = 1.22 * clamp01((since - .25) / burning) ** 1.15

    const p = new Vector3(), way = new Vector3(), sparks = this.#sparks
    const alive = smooth(1.22, .95, note.burnt)
    note.route.at(note.head, p)
    sparks.ride(p, .5, note.to, .8 * note.alpha * alive, GLOW)
    sparks.ride(p, .36, blend(note.to, PEARL, .6), alive * (.85 + .15 * Math.sin(time * 9 + note.seed * 60)), STAR)

    // Dust hangs where the head has passed.
    while (note.dusted < note.head) {
      note.dusted += .055 / crowd
      note.route.at(Math.min(note.dusted, note.head), p)
      sparks.dust(p, note.width * between(.4, 1.8), blend(note.from, note.to, Math.random()))
      if (Math.random() < .035) {
        note.route.way(note.head, way).negate().add(new Vector3(jitter(.6), jitter(.6) + .2, jitter(.6)))
        sparks.curl(p, way, .9, 26, note.to, { petals: .03, size: .85, wide: .22, life: 1.8 })
      }
    }
    // Blossom wakes wherever it brushes the crown.
    while (note.lamped + 1.25 < note.head) {
      note.lamped += 1.25
      note.route.at(note.lamped, p)
      if (!inCrown(p)) continue
      this.#lamp({ p: p.clone(), reach: between(1.45, 1.9), tint: light(blend(note.from, note.to, .35), 4.2 * mix(.6, 1, crowd)), start: time, out: time + 2.2, owner: note })
      sparks.curl(p, new Vector3(jitter(.6), -.4, jitter(.6)), 1, 7, note.to, { petals: .8, life: 4, rise: -.25 })
    }
    // It burns from the tail, and what comes loose curls away.
    if (note.burnt > 0 && note.burnt < 1.2) {
      note.cinders += step * span * mix(3.2, 4.6, clamp01(span / 12)) / burning * crowd
      const front = clamp01((note.burnt * 1.35 - .11) / 1.25)
      while (note.cinders > 1) {
        note.cinders--
        note.route.at(mix(note.tail, note.head, clamp01(front + jitter(.06))), p)
        note.route.way(mix(note.tail, note.head, front), way)
        sparks.curl(
          p.add(new Vector3(jitter(.15), jitter(.15), jitter(.15))), new Vector3(jitter(.7), .9, jitter(.7)).addScaledVector(way, -.4), between(.8, 1.7), 46,
          blend(note.to, PEARL, .15), { petals: .14, wide: .34, tail: blend(note.to, [1, .62, .70], .4), life: 2.8, rise: .18 })
      }
    }
    if (note.burnt < 1.2) return
    // What is left of it rises as stars.
    note.route.at(note.head, p)
    const lasting = Math.round(mix(16, 70, clamp01((note.release - note.press) / 3)) * crowd)
    sparks.ascend(p, p.clone().add(new Vector3(jitter(1.4), between(3.5, 6), jitter(1.4))), lasting, note.to, .9)
    this.#forget(note)
  }

  // ----- The ribbon -------------------------------------------------------------

  #weave(time: number, fuse: boolean) {
    if (this.#ribbons.length >= RIBBONS) this.#ribbons.shift()
    const row = this.#ribbons.some(ribbon => ribbon.row === RIBBON_ROW) ? RIBBON_ROW + 1 : RIBBON_ROW
    const route = this.#routes.write(row, fuse ? fuseRoute() : ribbonRoute())
    this.#ribbonAt = time
    if (fuse) this.onMoment({ kind: "fuse" })
    this.#ribbons.push({
      row, route, total: route.length, start: time, fuse, head: 0, tail: 0, from: GOLD, to: ICE, width: 1, alpha: .95,
      seed: Math.random(), burnt: 0, dusted: 0, lamped: 0, landed: false,
    })
    this.#ring(0, -.6, time, 1, [1, .72, .70], 3)
    this.#sparks.flash(strings(.5), 1.3, GOLD, 1.1, 1, GLOW)
    this.#sparks.flash(strings(.5), .9, PEARL, .9)
  }

  #moveRibbon(ribbon: Ribbon, time: number, step: number) {
    const age = time - ribbon.start, L = ribbon.total, sparks = this.#sparks, p = new Vector3()
    // The fuse gathers speed; the other slows as it reaches the open sky.
    const reach = ribbon.fuse
      ? (t: number) => L * clamp01(t / FUSE) ** 1.45
      : (t: number) => L * (1 - (1 - clamp01(t / 8)) ** 1.7)
    ribbon.head = reach(age)
    ribbon.tail = reach(age - (ribbon.fuse ? 2.1 : 3))
    ribbon.burnt = ribbon.fuse ? 0 : 1.22 * clamp01((age - 6.2) / 4.6)
    ribbon.width = ribbon.fuse ? mix(1, .62, smooth(.55, .85, ribbon.head / L)) : 1
    const span = ribbon.head - ribbon.tail
    const gone = clamp01((ribbon.burnt * 1.35 - .11) / 1.25)
    const colour = (s: number) => s < .5 ? blend(GOLD, ROSE, s * 2) : blend(ROSE, ICE, s * 2 - 1)

    if (!ribbon.landed) {
      ribbon.route.at(ribbon.head, p)
      sparks.ride(p, 1.5, blend(blend(GOLD, ROSE, .6), PEARL, .3), .7 * (1 - gone), GLOW)
      sparks.ride(p, .95, PEARL, 1 - gone, STAR)
    }
    // Every note of the run is a bright place on it.
    for (let i = 0; i < 20; i++) {
      const s = .04 + i / 20 * .92
      if (s < gone) continue
      ribbon.route.at(ribbon.tail + span * s, p)
      p.x += .35 * Math.sin(i * 2.4 + time); p.y += .35 * Math.cos(i * 1.7 + time * .8)
      const twinkle = p.y < .1 ? 0 : smooth(1.5, 6, span) * (.72 + .28 * Math.sin(time * 3 + i * 2))
      sparks.ride(p, .7, colour(s), .42 * twinkle, GLOW)
      sparks.ride(p, .55, blend(colour(s), PEARL, .4), twinkle, STAR)
    }
    while (ribbon.dusted < ribbon.head) {
      ribbon.dusted += .022
      ribbon.route.at(Math.min(ribbon.dusted, ribbon.head), p)
      sparks.dust(p, .4 + 1.3 * Math.random() ** 2, colour(Math.random()), 1.15, 3.6)
      if (Math.random() < .012) sparks.curl(p, new Vector3(jitter(), jitter(.6) + .5, jitter()), 1.7, 54, colour(Math.random()), { petals: .14, wide: .35 })
    }
    while (ribbon.lamped + 1.7 < ribbon.head) {
      ribbon.lamped += 1.7
      ribbon.route.at(ribbon.lamped, p)
      if (p.y > 1) this.#lamp({ p: p.clone(), reach: 2.4, tint: light(colour(ribbon.lamped / L), 2.6), start: time, out: time + (ribbon.fuse ? 2.6 : 3.2) })
    }
    if (ribbon.burnt > 0 && ribbon.burnt < 1.2 && Math.random() < step * 34) {
      ribbon.route.at(mix(ribbon.tail, ribbon.head, clamp01(gone + jitter(.05))), p)
      sparks.curl(
        p.add(new Vector3(jitter(.6), jitter(.6), jitter(.6))), new Vector3(jitter(.7), 1, jitter(.7)), between(1.2, 2.4), 70, colour(gone),
        { petals: .18, wide: .34, tail: [1, .72, .84], life: 3.4, rise: .25 })
      if (Math.random() < .25) sparks.ascend(p, p.clone().add(new Vector3(jitter(2), between(4, 7), jitter(2))), 34, colour(gone), 1.5)
    }
    if (ribbon.fuse && !ribbon.landed && age > FUSE * .985) {
      ribbon.landed = true
      this.#wake(time)
    }
    if (ribbon.burnt >= 1.2 || (ribbon.fuse && age > FUSE + 2.2)) this.#ribbons.splice(this.#ribbons.indexOf(ribbon), 1)
  }

  // ----- The long passage ---------------------------------------------------------

  #wake(time: number) {
    this.#woke = time
    this.onMoment({ kind: "wake" })
    this.#dawn = undefined
    this.#released = 0
    this.#passage = 0
    const foot = at(5, .3, 4.2), sparks = this.#sparks
    sparks.flash(foot, 5, [1, .70, .44], 1.5, 1, GLOW)
    sparks.flash(foot, 3.4, [1, .90, .78], 1.2)
    for (let i = 0; i < 3; i++) this.#ring(ROOT.x, ROOT.z, time + i * .35, 1.7 - i * .35, [1, .66, .50], 7 - i)
    for (let i = 0; i < 46; i++) {
      const a = between(0, 6.283), r = between(1.5, 4.5), out = new Vector3(Math.cos(a), between(.5, 1.6), Math.sin(a))
      sparks.curl(
        new Vector3(ROOT.x + Math.cos(a) * r, .1, ROOT.z + Math.sin(a) * r), out, between(1.8, 4.4), 60, [1, .74, .46],
        { tail: [1, .52, .70], petals: .08, wide: .24, life: 3, rate: 2.4, rise: .1 })
    }
  }

  /** How far the night has burst outward. It passes the pianist, then the eye, within a second and a half. */
  #burst(t: number) {
    return t <= 0 ? 0 : Math.min(FAR, 9 * t + 4 * t * t + 1.5 * t * t * t)
  }

  #awakening(time: number, step: number) {
    if (this.#woke === undefined) return
    const t = time - this.#woke, sparks = this.#sparks
    const playing = time - this.#lastNote < NIGHT.silence
    if (this.#dawn === undefined && t > NIGHT.least && (!playing || t > NIGHT.most)) {
      this.#dawn = time
      this.onMoment({ kind: "dawn" })
    }
    const d = this.#dawn === undefined ? -1 : time - this.#dawn

    // Light climbs the furrows, then bursts through the crown from its heart.
    const fading = d < 0 ? 1 : smooth(9, 4, d), surge = clamp01(t / 1.1)
    for (let i = 0; i < SAPS; i++) {
      const height = 4.4 * smooth(0, 1, (t - i * .07) / 1.1)
      MUSIC.uSap.value.set([i * .9, height, mix(1.2, 5, surge), (1.5 + 3.5 * Math.exp(-Math.max(0, t - .8) * 1.1)) * smooth(0, .15, t) * fading], i * 4)
      MUSIC.uSapTint.value.set(linear([1, .56, .42]), i * 3)
    }
    MUSIC.uSaps.value = SAPS
    const front = t < .7 ? 0 : 15 * (1 - (1 - clamp01((t - .7) / 2.8)) ** 1.7)
    MUSIC.uFront.value = d < 0 ? front : 15 * smooth(8.5, 2, d)
    MUSIC.uAwake.value = smooth(.6, 1, t) * smooth(9, 6.5, d)
    MUSIC.uNight.value = this.#burst(t - .35)
    MUSIC.uDawn.value = d < 0 ? 0 : Math.min(FAR, 4 * d + 1.2 * d * d + .3 * d * d * d)

    // The crown gives itself to the sky as the light passes through it.
    this.#spill += step * (t < .7 ? 0 : t < 3.6 ? 46 : d < 0 ? 2.6 : 0)
    while (this.#spill > 1) {
      this.#spill--
      const p = crownPoint()
      if (t < 3.6 && Math.abs(p.distanceTo(HEART) - front) > 2.2) continue
      const c = blend([1, .74, .50], [1, .56, .76], Math.random())
      sparks.curl(p, new Vector3(jitter(.6), 1, jitter(.6)), between(1.2, 2.8), 52, c, { petals: .25, wide: .3, tail: [1, .82, .86], life: 3.4, rise: .3 })
      if (Math.random() < (t < 3.6 ? .22 : .6)) sparks.ascend(p, p.clone().add(new Vector3(jitter(2), 8, jitter(2))), 54, [1, .78, .74], 1.6, 10)
    }
    // Along the edge, the water burns.
    for (const r of [MUSIC.uNight.value, MUSIC.uDawn.value]) if (r > 2 && r < 34) for (let i = 0; i < 3; i++) if (Math.random() < step * 40) {
      const a = between(0, 6.283), far = r + jitter(2) - 1.5
      sparks.curl(
        new Vector3(ROOT.x + Math.cos(a) * far, .04, ROOT.z + Math.sin(a) * far), new Vector3(Math.cos(a) * .4 + jitter(.4), 1, Math.sin(a) * .4 + jitter(.4)),
        between(.7, 1.7), 34, [1, .66, .48], { tail: [1, .50, .72], petals: 0, wide: .3, life: 2.2, rise: .2 })
    }

    // Once the night has passed the piano, whatever was under the water is free.
    const free = [2.8, 3.4, 3.9, 4.6, 5.2, 6, 8, 9.2, 10.4, 12, 14.2]
    while (this.#released < free.length && t > free[this.#released]!) {
      this.#koi(time, this.#released)
      if (this.#released++ === 4) this.#whale(time)
    }
    // While the music lasts, more keep coming.
    if (this.#released >= free.length && d < 0 && playing && t > 20 && Math.random() < step * .28) this.#koi(time, Math.floor(Math.random() * 5))

    if (MUSIC.uDawn.value >= FAR) {
      this.#woke = this.#dawn = undefined
      this.#restedAt = time
      this.#passage = 0
      MUSIC.uNight.value = MUSIC.uDawn.value = MUSIC.uAwake.value = MUSIC.uFront.value = MUSIC.uSaps.value = 0
    }
  }

  #koi(time: number, kind: number) {
    const taken = new Set(this.#beings.map(being => being.row))
    let row = KOI_ROW
    while (taken.has(row)) row++
    if (row >= WHALE_ROW) return
    const route = this.#routes.write(row, koiRoute(kind), .12)
    const coats: [Tint, Tint][] = [[PEARL, [1, .44, .38]], [[.82, .89, 1], [.44, .50, 1]], [PEARL, GOLD], [PEARL, ROSE], [[.82, .92, 1], [.36, .86, .95]]]
    const [from, to] = coats[Math.floor(Math.random() * coats.length)]!
    this.#beings.push({
      row, route, total: route.length, whale: false, start: time, speed: between(2.5, 3.2), nose: 0, length: between(1.7, 3.1), from, to,
      seed: Math.random() * 5, burnt: 0, alpha: 1, roll: jitter(.45), stroke: between(0, 6), burnAt: route.length * between(.66, .8),
      surfaced: false, left: false, lamped: 0,
    })
  }

  #whale(time: number) {
    if (this.#beings.some(being => being.whale)) return
    const route = this.#routes.write(WHALE_ROW, whaleRoute(), .06)
    this.#beings.push({
      row: WHALE_ROW, route, total: route.length, whale: true, start: time, speed: 3.5, nose: 14, length: 15.5, from: IRIS, to: [.62, .72, 1],
      seed: .31, burnt: 0, alpha: 1, roll: .42, stroke: 0, burnAt: 48, surfaced: false, left: false, lamped: 0,
    })
  }

  #moveBeing(being: Being, time: number, step: number) {
    const { whale, length: L, route } = being, sparks = this.#sparks, p = new Vector3()
    const age = time - being.start
    // A leap out of the water, then an easier pace.
    const speed = being.speed * (whale ? 1 + .55 * smooth(4.5, 1, age) : 1 + 1.1 * smooth(2.4, .3, age))
    being.nose += speed * step
    being.stroke += step * (whale ? 1.25 : 5.2 * speed / being.speed * (2.2 / L) ** .5)
    being.burnt = clamp01((being.nose - being.burnAt) / (whale ? 17 : 7)) * 1.02
    const tint = whale ? ICE : blend(being.to, PEARL, .4)
    /** Somewhere on its skin. */
    const skin = (v: number) => {
      const q = route.at(being.nose - v * L), r = L * girth[whale ? "whale" : "koi"](v) * between(1, 1.5), a = between(0, 6.283)
      return q.add(new Vector3(Math.sin(a) * r * .7, Math.cos(a) * r, Math.sin(a + 1) * r * .7))
    }

    route.at(being.nose, p)
    if (!being.surfaced && p.y > 0) {
      being.surfaced = true
      this.onMoment({ kind: "surface", whale, x: p.x, z: p.z })
      this.#ring(p.x, p.z, time, whale ? 1.6 : .9, whale ? [.66, .80, 1] : being.to, whale ? 3.6 : 2.2)
      if (whale) this.#ring(p.x, p.z, time + .6, 1.2, [.72, .66, 1], 3)
      for (let i = 0; i < (whale ? 60 : 9); i++) {
        const a = between(0, 6.283), r = (whale ? 1.5 : .22) * between(.5, 1.2)
        sparks.curl(
          new Vector3(p.x + Math.cos(a) * r, .05, p.z + Math.sin(a) * r), new Vector3(Math.cos(a) * .6, between(1, 2.2), Math.sin(a) * .6),
          whale ? between(1.6, 4.6) : between(.6, 1.5), whale ? 56 : 30, tint, { wide: .16, petals: 0, life: 2.2, rate: 2.6, rise: -.35, size: whale ? 1.2 : .9 })
      }
    }
    route.at(being.nose - L * 1.02, p)
    if (being.surfaced && !being.left && p.y > 0) {
      being.left = true
      this.onMoment({ kind: "leave", whale, x: p.x, z: p.z })
      this.#ring(p.x, p.z, time, whale ? 1.2 : .6, tint, 2.4)
    }
    if (being.surfaced) {
      // While it crosses the surface, and for a while after, water falls from it as light.
      const shed = whale ? 24 * smooth(12, 3, age) + 5 : 5
      if (Math.random() < step * shed) {
        const q = skin(between(.1, 1))
        if (q.y > .1) sparks.curl(q, new Vector3(jitter(.6), whale ? -.8 : .2, jitter(.6)), between(.6, whale ? 2.4 : 1), whale ? 48 : 20, tint, { petals: .05, wide: .3, rise: whale ? -.3 : .02, life: whale ? 2.8 : 1.8 })
      }
      if (whale) {
        for (let i = 0; i < 9; i++) { const q = skin(Math.random()); if (q.y > .05) sparks.dust(q, .3, blend(ICE, [.92, .76, 1], Math.random()), 1.4, 2.6) }
        if (Math.random() < step * 7) { const q = skin(between(0, .95)); if (q.y > .3) sparks.flash(q, between(.25, .7), blend(ICE, PEARL, .5), 1.4) }
      }
    }
    // Blossom lights up as it goes by.
    const apart = whale ? 2 : 1.4
    while (being.lamped + apart < being.nose) {
      being.lamped += apart
      route.at(being.lamped, p)
      if (whale) p.add(at(1, 1, 2.2).sub(at(0, 0, 0)))
      if (inCrown(p)) this.#lamp({ p: p.clone(), reach: whale ? 2.6 : 1.7, tint: whale ? light([.50, .60, 1], 3) : light(being.to, 4), start: time, out: time + 2 })
    }
    // Free: it comes apart from the tail, and its light goes up to be stars.
    if (being.burnt > 0 && Math.random() < step * (whale ? 34 : 15)) {
      const q = skin(clamp01((1.22 - being.burnt * 1.5) / 1.1 + jitter(.08)))
      sparks.curl(q, new Vector3(jitter(.8), .8, jitter(.8)), between(.8, whale ? 2.8 : 1.6), 64, tint, { petals: .14, tail: [1, .74, .88], life: 3.2, rise: .25 })
      if (Math.random() < .35) sparks.ascend(q, q.clone().add(new Vector3(jitter(2), between(4, 7), jitter(2))), 30, tint, whale ? 2 : 1)
    }
    if (being.burnt >= 1) this.#beings.splice(this.#beings.indexOf(being), 1)
  }

  // ----- Light on the tree and the water ---------------------------------------------

  #lamp(lamp: Lamp) {
    if (this.#lamps.length >= MAX_LAMPS) this.#lamps.shift()
    this.#lamps.push(lamp)
  }

  #ring(x: number, z: number, start: number, power: number, c: Tint, speed = 2.5) {
    if (this.#rings.length >= MAX_RINGS) {
      const strength = (ring: Ring) => ring.power * Math.exp(ring.start - start)
      const faintest = this.#rings.reduce((a, b) => strength(b) < strength(a) ? b : a)
      this.#rings.splice(this.#rings.indexOf(faintest), 1)
    }
    this.#rings.push({ x, z, start, power, tint: linear(c), speed })
  }

  #light(time: number) {
    const burning = 2.1
    this.#lamps = this.#lamps.filter(lamp => {
      // Blossom stays lit for as long as the key is held.
      if (lamp.owner?.release === Infinity) lamp.out = Math.max(lamp.out, time + .6)
      return time < lamp.out + burning
    })
    this.#lamps.forEach(({ p, reach, tint, start, out }, i) => {
      const lit = smooth(0, .45, time - start) * smooth(burning, burning * .6, time - out)
      MUSIC.uLamp.value.set([p.x, p.y, p.z, reach * mix(.7, 1, smooth(0, 1.2, time - start))], i * 4)
      MUSIC.uLampTint.value.set([tint[0] * lit, tint[1] * lit, tint[2] * lit, 1.2 * clamp01((time - out) / burning)], i * 4)
    })
    MUSIC.uLamps.value = this.#lamps.length
    this.#rings = this.#rings.filter(ring => time - ring.start < 5)
    this.#rings.forEach(({ x, z, start, power, tint, speed }, i) => {
      const age = Math.max(0, time - start)
      MUSIC.uRing.value.set([x, z, .25 + speed * age, power * smooth(0, .12, age) * (1 - age / 5) ** 2], i * 4)
      MUSIC.uRingTint.value.set(tint, i * 3)
    })
    MUSIC.uRings.value = this.#rings.length
  }
}
