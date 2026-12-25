import type { Tint } from "../graphics/palette"
import { hear, type Ears } from "./hearing"
import { NightRain } from "./night-rain"
import { PrintAir, type Piano, type PrintMoment } from "./print-air"
import { bubble, openSpace, pink, rustle } from "./textures"
import { WinterAir } from "./winter-air"

// The air and water of Infinite Horizon. Two rules come from the piano: nothing here holds a pitch
// of its own, because it would clash with some keys, and nothing may cover a soft note. The only
// steady tones are notes the player just played, which the water gives back once they stop.

/** Something that happened in the Scene. Places are in metres, on the water. */
export type Moment =
  | { kind: "after-hours"; rain: number; stems: Tint }
  | { kind: "winter"; calm: boolean }
  | { kind: "print"; moment: PrintMoment }
  | { kind: "fuse" } | { kind: "wake" } | { kind: "dawn" }
  | (Place & { kind: "surface" })
  | (Place & { kind: "leave" })
interface Place { whale: boolean; x: number; z: number }

/** How much of each layer reaches the open space around it. */
const LAYERS = {
  breeze: 0.15,
  air: 0.9,
  leaves: 0.3,
  water: 0.45,
  droplets: 0.9,
  // A pure tone comes out of the echo far louder at some pitches than others, so little of it goes in.
  afterglow: 0.15,
  awakening: 0.6,
}
type Layer = keyof typeof LAYERS

/** Seconds over which the world fades in. */
const ARRIVAL = 7
/** How far ahead sounds are scheduled, and how often. */
const AHEAD = 1.2, EVERY = 400
/** While the piano plays, everything gives way by this much. */
const GIVE_WAY = 0.55
/** Seconds after the last note between which the water may give one back. Later than that, it would come from nowhere. */
const IDLE = 4, MEMORY = 14
/** Where the sakura stands, as in `graphics/stage.ts`. */
const TREE = [-1.8, -8.8] as const

const between = (a: number, b: number) => a + (b - a) * Math.random()
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

interface Sound { at: number; rate: number; gain: number; pan?: number; dark?: number }

export class Ambience {
  readonly winter: WinterAir
  readonly rain: NightRain
  readonly print: PrintAir
  #context: BaseAudioContext
  #out: GainNode
  /** The player's own switch. */
  #switch: { gain: GainNode; to: AudioNode; on: boolean }
  /** Everything but the awakening. It holds its breath just before the tree ignites. */
  #world: { near: GainNode; far: GainNode }
  #layers = {} as Record<Layer, GainNode>

  #pink: AudioBuffer
  #glug: AudioBuffer
  #drop: AudioBuffer

  #breeze: { gain: GainNode; high: GainNode; tone: BiquadFilterNode }
  #air: { gain: GainNode; low: BiquadFilterNode; high: BiquadFilterNode }
  #leaves: { few: GainNode; many: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode }
  #tones = new Set<GainNode>()

  #ears: Ears = { x: 0, y: 1.5, z: 1, yaw: 0 }
  #started = false
  #gust = { start: 0, rise: 1, hold: 0, fall: 1, power: 0 }
  #nextGust = 0
  #nextRipple = 0
  #nextStir = 0
  #nextDrop = 0
  #nextTone = 0
  #lastNote = -1e4
  #played: number[] = []
  #night = false

  constructor(context: BaseAudioContext, output: AudioNode, piano: Piano) {
    this.#context = context
    this.#out = new GainNode(context, { gain: 0 })
    this.#switch = { gain: new GainNode(context, { gain: 0 }), to: output, on: false }
    this.#out.connect(this.#switch.gain)
    // One echo serves everything, because it costs more than all the rest together.
    const space = new ConvolverNode(context, { buffer: openSpace(context), disableNormalization: true })
    space.connect(this.#out)
    this.#world = { near: new GainNode(context), far: new GainNode(context) }
    this.#world.near.connect(this.#out)
    this.#world.far.connect(space)
    for (const [name, send] of Object.entries(LAYERS) as [Layer, number][]) {
      const apart = name === "awakening"
      const layer = new GainNode(context)
      layer.connect(apart ? this.#out : this.#world.near)
      layer.connect(new GainNode(context, { gain: send })).connect(apart ? space : this.#world.far)
      this.#layers[name] = layer
    }

    this.#pink = pink(context, 13)
    this.winter = new WinterAir(context, output, this.#pink)
    this.rain = new NightRain(context, output)
    this.print = new PrintAir(context, output, this.#pink, piano)
    // Low bubbles swell into being; a drop's bubble rings at once, higher, and closes faster.
    this.#glug = bubble(context, { pitch: 340, decay: 0.055, rise: 0.16, attack: 0.016 })
    this.#drop = bubble(context, { pitch: 1000, decay: 0.03, rise: 0.12, attack: 0.0015 })

    const gain = new GainNode(context, { gain: 0 }), high = new GainNode(context, { gain: 0 })
    const tone = new BiquadFilterNode(context, { type: "lowpass", frequency: 240, Q: 0.3 })
    this.#loop(this.#pink, 1).connect(new BiquadFilterNode(context, { type: "highpass", frequency: 110, Q: 0.3 })).connect(tone).connect(gain)
    this.#loop(this.#pink, 0.83).connect(new BiquadFilterNode(context, { type: "bandpass", frequency: 1100, Q: 0.4 })).connect(high)
    gain.connect(this.#layers.breeze)
    high.connect(this.#layers.breeze)
    this.#breeze = { gain, high, tone }

    const far = this.#loop(this.#pink, 0.71)
    const body = new GainNode(context, { gain: 0 })
    const low = new BiquadFilterNode(context, { type: "bandpass", frequency: 520, Q: 3.5 })
    const sky = new BiquadFilterNode(context, { type: "bandpass", frequency: 1250, Q: 4 })
    far.connect(low).connect(body)
    far.connect(sky).connect(new GainNode(context, { gain: 0.5 })).connect(body)
    body.connect(this.#layers.air)
    this.#air = { gain: body, low, high: sky }

    const rustling = rustle(context, 15)
    const few = new GainNode(context, { gain: 0 }), many = new GainNode(context, { gain: 0 })
    const leafTone = new BiquadFilterNode(context, { type: "lowpass", frequency: 4000, Q: 0.3 })
    const pan = new StereoPannerNode(context)
    this.#loop(rustling, 0.9).connect(few).connect(leafTone)
    this.#loop(rustling, 1.13).connect(many).connect(leafTone)
    leafTone.connect(pan).connect(this.#layers.leaves)
    this.#leaves = { few, many, tone: leafTone, pan }
  }

  /** Lets the world in, from silence. */
  start() {
    if (this.#started) return
    this.#started = true
    const now = this.#context.currentTime
    this.#out.gain.setValueAtTime(0, now).linearRampToValueAtTime(0.4, now + ARRIVAL * 0.6).linearRampToValueAtTime(1, now + ARRIVAL * 1.6)
    this.#settle(now)
    this.update()
    if (this.#context instanceof AudioContext) setInterval(() => this.update(), EVERY)
  }

  /** While off, it is left out of the sound graph and costs nothing. */
  setOn(on: boolean) {
    const now = this.#context.currentTime, { gain, to } = this.#switch
    if (on === this.#switch.on) return
    this.#switch.on = on
    gain.gain.cancelScheduledValues(now).setTargetAtTime(on ? 1 : 0, now, on ? 0.8 : 0.25)
    if (on) {
      gain.connect(to)
      this.#hush(1, now, 0.1)
      this.#settle(now)
    } else setTimeout(() => this.#switch.on || gain.disconnect(), 2000)
  }

  /** A replacement scene starts in daylight or calm, even if the old one never sent dawn. */
  resetScene() {
    this.#night = false
    this.winter.calm = true
    this.print.reset()
    this.#hush(1, this.#context.currentTime, 0.1)
  }

  #settle(now: number) {
    this.#nextStir = now + 1
    this.#nextRipple = now + 4.5
    this.#nextDrop = now + 11
    this.#nextGust = now + 14
  }

  /** Where the player's eye is now. */
  move(ears: Ears) {
    this.winter.ears = ears
    this.rain.ears = ears
    this.#ears = ears
  }

  /** The player struck a note, at this frequency. */
  play(frequency: number) {
    const now = this.#context.currentTime
    this.#lastNote = now
    this.print.play(frequency)
    this.#played = [...this.#played.slice(-11), frequency]
    for (const tone of this.#tones) tone.gain.cancelScheduledValues(now).setTargetAtTime(0, now, 0.25)
    this.#tones.clear()
  }

  // ----- The world at rest ----------------------------------------------------

  /** Schedules what comes next. Runs a few times a second. */
  update() {
    const playing = this.#context.currentTime - this.#lastNote < 2.5
    this.winter.update(playing)
    this.rain.update(playing)
    this.print.update()
    if (!this.#switch.on) return
    const now = this.#context.currentTime, until = now + AHEAD
    const { y } = this.#ears
    const toTree = hear(this.#ears, ...TREE, 8)
    // Close to the surface there is mostly water; high above it, mostly air.
    const low = smooth(9, 1.2, y), high = smooth(1.5, 14, y)
    const since = now - this.#lastNote
    const room = since < 2.5 ? GIVE_WAY : 1

    if (now >= this.#nextGust) this.#breathe(now, this.#night ? between(0.15, 0.4) : between(0.45, 1))
    const breeze = this.#breezeAt(now)
    const slowly = (param: AudioParam, value: number, speed = 0.9) => param.setTargetAtTime(value, now, speed)
    // Only a little stronger than the calm: after near silence, even a modest gust sounds like a gale.
    const strength = (0.12 + 0.2 * breeze) * room * (this.#night ? 0.6 : 1) * (0.8 + 0.6 * high)
    slowly(this.#breeze.gain.gain, 0.125 * strength)
    slowly(this.#breeze.high.gain, 0.02 * strength * breeze)
    slowly(this.#breeze.tone.frequency, 200 + 110 * breeze)

    slowly(this.#air.gain.gain, 0.035 * room * (0.55 + 0.75 * high) * (this.#night ? 1.5 : 1), 2.5)
    slowly(this.#air.low.frequency, 520 + 90 * Math.sin(now * 0.11) + 50 * Math.sin(now * 0.071), 2)
    slowly(this.#air.high.frequency, 1250 + 220 * Math.sin(now * 0.083 + 2), 2)

    // The breeze crosses the water first, then the crown answers.
    const stirred = this.#breezeAt(now - 1.3) * (this.#night ? 0.7 : 1)
    const near = toTree.gain * room
    slowly(this.#leaves.few.gain, 0.035 * near * (0.13 + 0.87 * stirred ** 1.4))
    slowly(this.#leaves.many.gain, 0.012 * near * stirred ** 3)
    slowly(this.#leaves.tone.frequency, (2400 + 1600 * stirred) * toTree.clear)
    slowly(this.#leaves.pan.pan, toTree.pan * 0.75, 0.12)

    const wet = room * (0.35 + 0.65 * low)
    // The water never quite stops moving: one small, soft bubble at a time.
    while (this.#nextStir < until) {
      this.#sound("water", this.#glug, { at: this.#nextStir, rate: between(0.8, 1.7), gain: 0.011 * between(0.3, 1) * wet, pan: between(-0.9, 0.9), dark: 900 })
      this.#nextStir += 0.25 - Math.log(Math.random() + 1e-3) * 1.3
    }
    while (this.#nextRipple < until) {
      this.#ripple(this.#nextRipple, 0.034 * wet * between(0.55, 1))
      this.#nextRipple += between(6, 17)
    }
    while (this.#nextDrop < until) {
      const at = this.#nextDrop, rate = between(0.75, 1.5), pan = between(-0.8, 0.8), gain = 0.02 * wet * between(0.4, 1)
      this.#sound("droplets", this.#drop, { at, rate, gain, pan })
      if (Math.random() < 0.4) this.#sound("droplets", this.#drop, { at: at + between(0.11, 0.2), rate: rate * between(1.15, 1.4), gain: gain * 0.4, pan })
      this.#nextDrop += between(8, 24)
    }

    if (since > IDLE && since < MEMORY && this.#played.length && now >= this.#nextTone) {
      this.#remember(now, 1 - smooth(IDLE, MEMORY, since))
      this.#nextTone = now + between(6, 10)
    }
  }

  /** One slow breath of wind, then a long stillness. */
  #breathe(now: number, power: number) {
    const gust = (this.#gust = { start: now, rise: between(7, 11), hold: between(0.5, 3), fall: between(9, 14), power })
    this.#nextGust = now + gust.rise + gust.hold + gust.fall + between(5, 16)
  }

  #breezeAt(time: number) {
    const { start, rise, hold, fall, power } = this.#gust
    const t = time - start
    const flutter = 0.85 + 0.15 * Math.sin(time * 1.1) * Math.sin(time * 0.47 + 1)
    return power * smooth(0, rise, t) * smooth(rise + hold + fall, rise + hold, t) * flutter
  }

  /** A few bubbles under the player's feet, each softer and further apart. */
  #ripple(at: number, gain: number) {
    const pan = between(-0.45, 0.45), count = Math.floor(between(3, 7))
    let rate = between(0.8, 1.3)
    for (let i = 0; i < count; i++) {
      this.#sound("water", this.#glug, { at, rate, gain: gain * 0.72 ** i * between(0.7, 1), pan: pan + between(-0.25, 0.25), dark: 1400 })
      at += between(0.09, 0.2) * (1 + i * 0.35)
      rate *= between(0.9, 1.18)
    }
  }

  /** The water rings, faintly, with something the player just played. */
  #remember(now: number, strength: number) {
    const heard = this.#played.slice(-5)
    let pitch = heard[Math.floor(Math.random() * heard.length)]!
    while (pitch > 560) pitch /= 2
    while (pitch < 250) pitch *= 2
    const context = this.#context, length = between(7, 9)
    const tone = new GainNode(context, { gain: 0 })
    const pan = new StereoPannerNode(context, { pan: between(-0.6, 0.6) })
    tone.connect(pan).connect(this.#layers.afterglow)
    tone.gain.setValueAtTime(0, now).linearRampToValueAtTime(0.0018 * strength, now + length * 0.4).linearRampToValueAtTime(0, now + length)
    // One plain tone that barely sways. Two tones a hair apart beat like a singing bowl.
    const swaying = new GainNode(context)
    swaying.connect(tone)
    const sway = new OscillatorNode(context, { frequency: between(0.15, 0.3) })
    sway.connect(new GainNode(context, { gain: 0.12 })).connect(swaying.gain)
    const ring = new OscillatorNode(context, { frequency: pitch })
    ring.connect(swaying)
    for (const part of [sway, ring]) {
      part.start(now)
      part.stop(now + length + 0.1)
    }
    this.#tones.add(tone)
    sway.onended = () => {
      this.#tones.delete(tone)
      pan.disconnect()
    }
  }

  // ----- What the music sets loose ----------------------------------------------

  handle(moment: Moment) {
    if (moment.kind === "after-hours") {
      this.rain.intensity = moment.rain
      return
    }
    if (moment.kind === "print") return this.print.handle(moment.moment)
    if (moment.kind === "winter") {
      this.winter.calm = moment.calm
      return
    }
    if (!this.#started) return
    if (moment.kind === "wake" || moment.kind === "dawn") this.#night = moment.kind === "wake"
    if (!this.#switch.on) return
    const now = this.#context.currentTime
    if (moment.kind === "fuse") this.#holdBreath(now)
    else if (moment.kind === "wake") this.#awaken(now)
    else if (moment.kind === "dawn") {
      this.#hush(1, now, 1.5)
      this.#breathe(now + 1, 0.8)
    } else if (moment.kind === "surface") this.#surface(now, moment)
    else if (moment.kind === "leave") this.#trickle(now, moment, moment.whale ? 12 : 3, moment.whale ? 2.2 : 0.7, 0.6)
  }

  /** The ribbon dives for the roots, and the world goes quiet to listen. */
  #holdBreath(now: number) {
    this.#hush(0.04, now + 1.8, 0.9)
  }

  #hush(level: number, at: number, speed: number) {
    const now = this.#context.currentTime, { near, far } = this.#world
    near.gain.cancelScheduledValues(now).setTargetAtTime(level, at, speed)
    // The echo rings on for a moment, so it has to start fading sooner.
    far.gain.cancelScheduledValues(now).setTargetAtTime(level, level < 1 ? at - 1 : at, speed)
  }

  #awaken(now: number) {
    this.#hush(1, now + 4, 2.5)
    const context = this.#context, tree = hear(this.#ears, ...TREE, 14)

    // A soft push from below. It falls the whole way, so it never reads as a note.
    const push = new OscillatorNode(context), pushed = new GainNode(context, { gain: 0 })
    push.frequency.setValueAtTime(78, now).exponentialRampToValueAtTime(34, now + 2.4)
    pushed.gain.setValueAtTime(0, now).linearRampToValueAtTime(0.11, now + 0.22).setTargetAtTime(0, now + 0.3, 0.6)
    push.connect(pushed).connect(this.#layers.awakening)
    push.start(now)
    push.stop(now + 5)

    // The night goes by as a breath of air. It reaches the player about a second after the roots light up.
    this.#breath(now + 0.15, { rise: 1, fall: 1.5, gain: 0.07, from: 180, to: 620, pan: tree.pan })
    // Behind it the rings travel outward: small water sounds, wider and fainter all the way to the horizon.
    for (let i = 0; i < 46; i++) {
      const t = 0.25 + 7 * (i / 46) ** 1.5 + between(0, 0.12), away = t / 7.5
      const high = Math.random() < 0.3
      this.#sound("awakening", high ? this.#drop : this.#glug, {
        at: now + t, rate: between(0.7, 1.5), gain: (high ? 0.022 : 0.06) * (1 - away) ** 1.3 * between(0.4, 1),
        pan: tree.pan * (1 - away) + between(-1, 1) * Math.min(1, away * 2.2), dark: high ? undefined : 1800,
      })
    }
  }

  #surface(now: number, being: Place) {
    const { pan, gain, clear } = hear(this.#ears, being.x, being.z, being.whale ? 16 : 7)
    const { whale } = being
    // The skin of the water lifts and parts.
    this.#breath(now, whale
      ? { rise: 0.5, fall: 0.9, gain: 0.07 * gain, from: 140, to: 420, pan }
      : { rise: 0.07, fall: 0.14, gain: 0.028 * gain, from: 300, to: 900, pan })
    const count = whale ? 16 : 4
    for (let i = 0; i < count; i++) {
      this.#sound("awakening", this.#glug, {
        at: now + (whale ? between(0, 1.6) : i * between(0.03, 0.08)), rate: whale ? between(0.35, 0.9) : between(0.75, 1.5),
        gain: (whale ? 0.07 : 0.05) * gain * between(0.4, 1), pan: pan + between(-0.2, 0.2) * (whale ? 2 : 1), dark: 2600 * clear,
      })
    }
    this.#trickle(now + (whale ? 0.5 : 0.2), being, whale ? 52 : 10, whale ? 7 : 2.2, 1)
  }

  /** Water running off a creature and falling back, drop by drop. */
  #trickle(now: number, being: Place, count: number, seconds: number, power: number) {
    const { pan, gain, clear } = hear(this.#ears, being.x, being.z, being.whale ? 16 : 7)
    for (let i = 0; i < count; i++) {
      const t = Math.random() ** 1.7
      this.#sound("awakening", this.#drop, {
        at: now + t * seconds, rate: between(0.65, 1.9), gain: 0.03 * power * gain * (1 - 0.75 * t) * between(0.2, 1),
        pan: pan + between(-0.3, 0.3) * (being.whale ? 1.6 : 1), dark: 6000 * clear,
      })
    }
  }

  /** A swell of soft air or water that opens up and closes again. */
  #breath(at: number, { rise, fall, gain, from, to, pan }: { rise: number; fall: number; gain: number; from: number; to: number; pan: number }) {
    const context = this.#context
    const source = new AudioBufferSourceNode(context, { buffer: this.#pink, loop: true })
    const tone = new BiquadFilterNode(context, { type: "lowpass", frequency: from, Q: 0.3 })
    tone.frequency.setValueAtTime(from, at).exponentialRampToValueAtTime(to, at + rise).setTargetAtTime(from, at + rise, fall)
    const swell = new GainNode(context, { gain: 0 }), side = new StereoPannerNode(context, { pan: pan * 0.6 })
    swell.gain.setValueAtTime(0, at).setTargetAtTime(gain, at, rise / 2.5).setTargetAtTime(0, at + rise, fall)
    source.connect(tone).connect(swell).connect(side).connect(this.#layers.awakening)
    source.start(at, Math.random() * 10)
    source.stop(at + rise + fall * 7)
    source.onended = () => side.disconnect()
  }

  // ----- Building blocks ---------------------------------------------------------

  #loop(buffer: AudioBuffer, playbackRate: number) {
    const source = new AudioBufferSourceNode(this.#context, { buffer, loop: true, playbackRate })
    source.start(0, Math.random() * buffer.duration)
    return source
  }

  #sound(layer: Layer, buffer: AudioBuffer, { at, rate, gain, pan = 0, dark }: Sound) {
    const context = this.#context
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: rate })
    const level = new GainNode(context, { gain })
    const side = new StereoPannerNode(context, { pan: Math.max(-1, Math.min(1, pan)) })
    if (dark) source.connect(new BiquadFilterNode(context, { type: "lowpass", frequency: dark, Q: 0.3 })).connect(level)
    else source.connect(level)
    level.connect(side).connect(this.#layers[layer])
    source.start(at)
    source.onended = () => side.disconnect()
  }
}
