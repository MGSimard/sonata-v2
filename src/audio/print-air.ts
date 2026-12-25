import { sing, tune, type Song, type Strung } from "./whale-song"

// Answering Hills. The world all but disappears while the piano plays and waits in the pauses, a little fuller
// for every colour printed. Under the clouds something breathes. Once it has risen it answers with the player's own notes.

export type PrintMoment =
  /** How much of each colour is on the paper, and how far the whale has risen. */
  | { kind: "printed"; blue: number; green: number; warm: number; rise: number }
  /** The whale breathes in, sings, or lets everything out before it sinks. */
  | { kind: "breath" } | { kind: "song" } | { kind: "blow" }
  /** The sky's ink runs out from here, -1 at the left edge and 1 at the right. */
  | { kind: "sky"; from: number }

/** The piano's strings, for the voice to sing on. The piano itself is never changed. */
export interface Piano { string(note: number): Strung | undefined }

/** How much of the world is left while the piano plays, and seconds of pause before it returns. */
const UNDER = .1, RETURNS = 1.1
/** Seconds of notes it remembers. */
const MEMORY = 9

const between = (a: number, b: number) => a + (b - a) * Math.random()

/** Seconds until each cliff answers, how loudly, and in which ear. */
const CLIFFS = [[.58, 2.6, 1], [1.12, 1.9, 0], [1.93, 1.4, 1]] as const

/** What a valley of cloud and rock sends back: three far cliffs, one after another, and a long dark tail. */
function valley(context: BaseAudioContext) {
  const rate = context.sampleRate, buffer = new AudioBuffer({ numberOfChannels: 2, length: Math.round(7.5 * rate), sampleRate: rate }), first = Math.ceil(.05 * rate)
  // Each decay is multiplied along, because working it out for every sample takes five times as long.
  const over = (seconds: number) => Math.exp(-1 / (seconds * rate)), [closes, swells, fades, answers, dies] = [over(.7), over(.16), over(1.5), over(2.2), over(.055)]
  for (const side of [0, 1]) {
    const out = buffer.getChannelData(side), cliffs = new Float32Array(out.length)
    for (const [at, size, where] of CLIFFS) for (let i = Math.ceil(at * rate), start = i, left = size * (where === side ? 1 : .35); left > 1e-6; i++, left *= dies) cliffs[first + i]! += left * Math.min(1, (i - start) / (.012 * rate))
    let dark = 0, low = 0, energy = 0, open = .34, quiet = 1, tail = 1, answer = 1
    for (let i = first; i < out.length; i++) {
      dark += (Math.random() * 2 - 1 - dark) * (.045 + open)
      low += (dark - low) * .012
      const value = out[i] = (dark - low) * ((1 - quiet) * tail + cliffs[i]! * answer) * Math.min(1, (out.length - i) / rate)
      energy += value * value
      open *= closes; quiet *= swells; tail *= fades; answer *= answers
    }
    const level = .9 / Math.sqrt(energy)
    for (let i = first; i < out.length; i++) out[i]! *= level
  }
  return buffer
}

interface World {
  bus: GainNode; near: GainNode; far: GainNode
  wind: GainNode; tone: BiquadFilterNode; falls: GainNode; pines: GainNode; needles: BiquadFilterNode; clouds: GainNode; deep: GainNode
}

export class PrintAir {
  #context: BaseAudioContext
  #output: AudioNode
  #noise: AudioBuffer
  #piano: Piano
  #world: World | undefined
  #on = false
  #printed = { blue: 0, green: 0, warm: 0, rise: 0 }
  #played: [at: number, note: number][] = []
  #song: Song | undefined
  #last = -1e4
  #room = 1

  constructor(context: BaseAudioContext, output: AudioNode, noise: AudioBuffer, piano: Piano) {
    this.#context = context
    this.#output = output
    this.#noise = noise
    this.#piano = piano
  }

  setOn(on: boolean) {
    if (on === this.#on) return
    this.#on = on
    const now = this.#context.currentTime, world = this.#world ??= this.#build()
    if (on) {
      world.bus.connect(this.#output)
      this.update()
    } else {
      this.#song?.hush(now)
      setTimeout(() => {
        if (!this.#on) world.bus.disconnect()
      }, 900)
    }
    world.bus.gain.cancelScheduledValues(now).setTargetAtTime(on ? 1 : 0, now, on ? 1.6 : .15)
  }

  /** A new picture has no ink on it yet, and nothing awake behind it. */
  reset() {
    this.#printed = { blue: 0, green: 0, warm: 0, rise: 0 }
    this.#played = []
    this.#song?.hush(this.#context.currentTime)
    this.#song = undefined
  }

  #build(): World {
    const context = this.#context, gain = (to: AudioNode, value = 0) => { const node = new GainNode(context, { gain: value }); node.connect(to); return node }
    const bus = new GainNode(context, { gain: 0 }), space = new ConvolverNode(context, { buffer: valley(context), disableNormalization: true })
    space.connect(bus)
    const near = gain(bus, 1), far = gain(space, 1)
    const noise = (speed: number, low: number, high: number, to: AudioNode) => {
      const source = new AudioBufferSourceNode(context, { buffer: this.#noise, loop: true, playbackRate: speed }), tone = new BiquadFilterNode(context, { type: "lowpass", frequency: high, Q: .3 })
      source.connect(new BiquadFilterNode(context, { type: "highpass", frequency: low, Q: .3 })).connect(tone).connect(to)
      source.start(0, Math.random() * this.#noise.duration)
      return tone
    }
    const from = (pan: number, wet: number) => { const place = new StereoPannerNode(context, { pan }); place.connect(near); place.connect(gain(far, wet)); return place }
    // High, thin wind first. The falls stand far to the right, the great pine close on the left.
    const wind = gain(from(0, .5)), falls = gain(from(.62, .8)), pines = gain(from(-.45, .25)), clouds = gain(from(0, .5)), deep = gain(near)
    const tone = noise(.83, 190, 420, wind)
    noise(1.21, 420, 1500, falls)
    // Needles sing in the wind rather than rustle: one long hush.
    const needles = noise(1.4, 900, 2400, pines)
    noise(.47, 55, 190, clouds)
    noise(.31, 34, 82, deep)
    return { bus, near, far, wind, tone, falls, pines, needles, clouds, deep }
  }

  play(frequency: number) {
    const now = this.#context.currentTime
    this.#last = now
    this.#played = [...this.#played.filter(([at]) => now - at < MEMORY), [now, 69 + 12 * Math.log2(frequency / 440)]]
    this.#song?.hush(now)
    this.#song = undefined
  }

  /** Runs a few times a second. */
  update() {
    const world = this.#world
    if (!this.#on || !world) return
    const now = this.#context.currentTime, since = now - this.#last
    const { blue, green, warm, rise } = this.#printed, singing = this.#song !== undefined && now < this.#song.end + 1, room = singing ? .22 : since < RETURNS ? UNDER : 1
    const slowly = (param: AudioParam, value: number, speed: number) => param.setTargetAtTime(value, now, speed)
    // It leaves at once and takes its time to come back.
    const pace = room < this.#room ? .45 : 1.5
    this.#room = room
    const gust = .5 + .5 * Math.sin(now * .19 + 1.3 * Math.sin(now * .071)), late = .5 + .5 * Math.sin((now - 1.6) * .19 + 1.3 * Math.sin((now - 1.6) * .071))
    slowly(world.wind.gain, room * (.004 + .025 * blue * (.45 + .55 * gust)), pace)
    slowly(world.tone.frequency, 330 + 260 * gust * blue, 1.5)
    slowly(world.falls.gain, room * .013 * blue ** 1.5 * (.86 + .14 * Math.sin(now * .9)), pace)
    slowly(world.pines.gain, room * .022 * green ** 1.3 * (.2 + .8 * late ** 1.6), pace)
    slowly(world.needles.frequency, 1700 + 1700 * late, 1.2)
    // A sea of clouds moves like one, only slower.
    slowly(world.clouds.gain, room * .04 * warm * (.35 + .65 * (.5 + .5 * Math.sin(now * .47)) ** 2), pace)
    // Something very large is moving behind the piano. It stays below nearly every note.
    slowly(world.deep.gain, .26 * 4 * rise * (1 - rise), .8)
  }

  handle(moment: PrintMoment) {
    if (moment.kind === "printed") return void (this.#printed = moment)
    if (!this.#on || !this.#world) return
    const now = this.#context.currentTime
    if (moment.kind === "breath") this.#breathe(now)
    else if (moment.kind === "song") this.#answer(now)
    else if (moment.kind === "blow") this.#gust(now, { rise: .6, fall: 1.6, gain: .13, tones: [240, 1250, 200], pan: .3, wet: .9 })
    else if (moment.kind === "sky") this.#sweep(now, moment.from)
  }

  /** Sings what was played last. */
  #answer(now: number) {
    const world = this.#world!, played = tune(this.#played)
    if (!played.length) return
    this.#song?.hush(now)
    this.#song = sing(this.#context, { noise: this.#noise, string: note => this.#piano.string(note), near: world.near, far: world.far }, played, now)
    this.update()
  }

  /** Slow enough to pass for wind, until something is seen to breathe. It gives way to the piano with everything else. */
  #breathe(now: number) {
    const size = this.#room * (.017 + .05 * this.#printed.rise)
    this.#gust(now, { rise: 3, fall: .5, gain: size * .55, tones: [170, 380, 260], pan: .2, wet: .5 })
    this.#gust(now + 4.2, { rise: 1.3, fall: 1.7, gain: size, tones: [420, 300, 110], pan: .2, wet: .7 })
  }

  /** Air that swells and is let go. */
  #gust(at: number, { rise, fall, gain, tones: [from, over, to], pan, wet }: { rise: number; fall: number; gain: number; tones: readonly [number, number, number]; pan: number; wet: number }) {
    const context = this.#context, world = this.#world!, source = new AudioBufferSourceNode(context, { buffer: this.#noise, loop: true })
    const tone = new BiquadFilterNode(context, { type: "lowpass", frequency: from, Q: .5 }), swell = new GainNode(context, { gain: 0 }), side = new StereoPannerNode(context, { pan })
    tone.frequency.setValueAtTime(from, at).exponentialRampToValueAtTime(over, at + rise).setTargetAtTime(to, at + rise, fall)
    swell.gain.setValueAtTime(0, at).setTargetAtTime(gain, at, rise / 2.2).setTargetAtTime(0, at + rise, fall)
    source.connect(new BiquadFilterNode(context, { type: "highpass", frequency: 70, Q: .3 })).connect(tone).connect(swell).connect(side)
    side.connect(world.near)
    side.connect(new GainNode(context, { gain: wet })).connect(world.far)
    source.start(at, Math.random() * 10)
    source.stop(at + rise + fall * 7)
    source.onended = () => side.disconnect()
  }

  /** One long stroke of a wide brush, from where the ink landed to the far edge. */
  #sweep(now: number, from: number) {
    const context = this.#context, world = this.#world!, lasts = 4.6, steps = 230, to = from > 0 ? -.85 : .85
    const source = new AudioBufferSourceNode(context, { buffer: this.#noise, loop: true, playbackRate: 1.3 }), band = new BiquadFilterNode(context, { type: "bandpass", frequency: 900, Q: .55 }), swell = new GainNode(context, { gain: 0 }), side = new StereoPannerNode(context)
    let hair = 0
    // Every hair of the brush drags a little differently, so it is never quite even.
    swell.gain.setValueCurveAtTime(Float32Array.from({ length: steps }, (_, i) => { const t = i / (steps - 1); hair += (between(-1, 1) - hair) * .45; return .04 * Math.sin(Math.PI * t ** .55) ** 1.5 * (1 + .55 * hair) }), now, lasts)
    band.frequency.setValueAtTime(700, now).exponentialRampToValueAtTime(2300, now + lasts * .3).exponentialRampToValueAtTime(620, now + lasts)
    side.pan.setValueAtTime(from * .6, now).linearRampToValueAtTime(to, now + lasts)
    source.connect(band).connect(swell).connect(side)
    side.connect(world.near)
    side.connect(new GainNode(context, { gain: .4 })).connect(world.far)
    source.start(now, Math.random() * 6)
    source.stop(now + lasts)
    source.onended = () => side.disconnect()
  }
}
