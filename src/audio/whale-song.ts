// The voice of the whale in Answering Hills. It sings the player's own last notes, very low, on the strings of
// the piano they were played on. One string is held without fading, and its pitch slides from note to note. A throat
// opens and closes around it, and breath runs through the same throat.

/** A recorded string, and the note it sounds at its own speed. */
export interface Strung { buffer: AudioBuffer; note: number }

/** Semitones above the voice at which its string was recorded. The further, the slower it runs. */
const SLOWED = 14
/** The same string again: cents apart, seconds behind, from the left or right, and how loud. */
const BODIES = [[0, 0, 0, 1], [-1200, .03, 0, .42], [-7, .05, -.5, .4], [1206, .09, .5, .14]] as const
/** How rough the throat is, how hard it is pushed, how much air runs through it, and its size: smaller numbers are larger throats. */
const GROWL = .24, PUSH = 1.5, AIR = .2, THROAT = .84
const LEVEL = .36

/** Seconds it breathes in, then sings. `render/print/music.ts` opens the picture to it at the same pace. */
export const INHALE = 1.3, VOICE = 8
/** Seconds the last note takes of that, and each slide. */
const LAST = 4.3, SLIDE = .62
/** The note it sings around, about 120 Hz. Any lower and nobody recognises their own tune, so its size comes from the octave below. */
const MIDDLE = 47

const smooth = (a: number, b: number, x: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** A string that never fades: its decay is taken out, and its end runs into its beginning. */
export function held({ buffer, note }: Strung): Strung {
  const rate = buffer.sampleRate, start = Math.round(.3 * rate), over = Math.round(1.2 * rate), length = Math.min(Math.round(7 * rate), buffer.length - start - over)
  const sides = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)), block = 2048, level = new Float32Array(Math.ceil((length + over) / block) + 2)
  const at = (i: number) => sides.reduce((sum, side) => sum + side[start + i]!, 0) / sides.length
  for (let k = 0; k < level.length; k++) {
    let sum = 0, count = 0
    for (let i = Math.max(0, (k - 2) * block); i < Math.min(length + over, (k + 2) * block); i += 5, count++) sum += at(i) ** 2
    level[k] = count ? Math.sqrt(sum / count) : level[k - 1]!
  }
  const even = (i: number) => { const k = i / block, j = Math.floor(k); return .1 * at(i) / Math.max(1e-5, lerp(level[j]!, level[j + 1]!, k - j)) }
  const out = new AudioBuffer({ length, sampleRate: rate }), samples = out.getChannelData(0)
  for (let i = 0; i < length; i++) samples[i] = even(i)
  for (let i = 0; i < over; i++) { const t = i / over; samples[i] = samples[i]! * Math.sqrt(t) + even(length + i) * Math.sqrt(1 - t) }
  return { buffer: out, note }
}

/** Notes struck so far, as [second, note]. What a listener would hum back: the top of the last few chords, without the hand below. */
export function tune(played: readonly (readonly [at: number, note: number])[]) {
  const chords: [at: number, note: number][] = []
  for (const [at, note] of played) {
    const last = chords.at(-1)
    if (last && at - last[0] < .09) last[1] = Math.max(last[1], note)
    else chords.push([at, note])
  }
  const line = chords.filter(([at, note]) => chords.every(([other, above]) => Math.abs(other - at) > .7 || above - note < 9)).map(([, note]) => note)
  return line.filter((note, i) => note !== line[i - 1]).slice(-3)
}

/** The same tune where the whale sings: whole octaves down, so it is still the tune. */
function lowered(tune: readonly number[]) {
  const middle = tune.reduce((sum, note) => sum + note, 0) / tune.length, down = 12 * Math.round((MIDDLE - middle) / 12)
  const notes = tune.map(note => note + down).map(note => note > MIDDLE + 10 ? note - 12 : note < MIDDLE - 11 ? note + 12 : note)
  return notes.length > 1 ? notes : [notes[0]!, notes[0]!]
}

export interface Song {
  end: number
  /** The player has begun again, so it stops to listen. */
  hush(now: number): void
}
interface Stage {
  noise: AudioBuffer
  string(note: number): Strung | undefined
  /** What reaches the player straight, and what the mountains send back. */
  near: AudioNode; far: AudioNode
}

export function sing(context: BaseAudioContext, { noise, string, near, far }: Stage, played: readonly number[], now: number): Song | undefined {
  const notes = lowered(played), found = string(Math.round(notes.at(-1)! + SLOWED))
  if (!found) return
  const start = now + INHALE, end = start + VOICE, each = (VOICE - LAST) / (notes.length - 1), begins = notes.map((_, i) => i * each)
  const steps = Math.round(VOICE * 60), curve = (at: (t: number) => number) => Float32Array.from({ length: steps }, (_, i) => at(i / (steps - 1) * VOICE))
  const which = (t: number) => Math.min(notes.length - 1, Math.floor(t / each))
  /** How far into its note it is, from 0 to 1. */
  const within = (t: number) => { const i = which(t); return (t - begins[i]!) / (i === notes.length - 1 ? LAST : each) }

  // It leans into the first note from below, slides to the next, sways once it holds one, and lets the last one fall.
  const pitch = curve(t => {
    let note = notes[0]! - 5 * (1 - smooth(0, 1.1, t))
    for (let i = 1; i < notes.length; i++) note += (notes[i]! - notes[i - 1]!) * smooth(begins[i]! - SLIDE * .35, begins[i]! + SLIDE * .65, t) - (notes[i] === notes[i - 1] ? 1.6 * Math.exp(-(((t - begins[i]!) / .3) ** 2)) : 0)
    const last = t - begins.at(-1)!
    return note + .34 * Math.sin(2 * Math.PI * (2.5 * last + .14 * last * last)) * smooth(.8, 2.4, last) + .05 * Math.sin(t * 5.1) - 9 * smooth(VOICE - 1.9, VOICE, t) ** 1.6
  })
  const loud = curve(t => smooth(0, 1.2, t) * (1 - smooth(VOICE - 2.5, VOICE - .05, t)) * (.62 + .38 * Math.sin(Math.PI * Math.min(1, within(t) * 1.05)) ** .8))
  const wide = curve(t => { const x = Math.sin(Math.PI * Math.min(1, within(t))); return x ** 1.4 * (.75 + .25 * smooth(begins.at(-1)!, begins.at(-1)! + 1, t)) })

  const out = new GainNode(context, { gain: LEVEL }), parts: AudioScheduledSourceNode[] = []
  out.connect(new BiquadFilterNode(context, { type: "lowpass", frequency: 1700, Q: .3 })).connect(new GainNode(context, { gain: .62 })).connect(near)
  out.connect(far)
  const from = <T extends AudioScheduledSourceNode>(source: T, at: number, until: number, offset?: number) => {
    if (source instanceof AudioBufferSourceNode) source.start(at, offset ?? 0)
    else source.start(at)
    source.stop(until)
    parts.push(source)
    return source
  }

  // The throat. Its hollow parts let through what a mouth this size would: "oo" when closed, "ah" when open.
  const mouth = new GainNode(context), level = new GainNode(context, { gain: 0 }), flutter = new GainNode(context), throats: AudioNode[] = []
  for (const [shut, open, narrow, gain] of [[270, 610, 3.2, 1.5], [640, 1080, 5, .95], [2100, 2380, 6, .32]] as const) {
    const hollow = new BiquadFilterNode(context, { type: "bandpass", frequency: shut * THROAT, Q: narrow })
    hollow.frequency.setValueCurveAtTime(wide.map(x => lerp(shut, open, x) * THROAT), start, VOICE)
    hollow.connect(new GainNode(context, { gain })).connect(flutter)
    throats.push(hollow)
  }
  const chest = new BiquadFilterNode(context, { type: "lowpass", frequency: 210, Q: .4 })
  chest.connect(new GainNode(context, { gain: .95 })).connect(flutter)
  const pushed = new WaveShaperNode(context, { curve: Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return Math.tanh(x * 6 * PUSH) / (6 * PUSH) ** .85 }), oversample: "2x" })
  mouth.connect(pushed)
  for (const part of [...throats, chest]) pushed.connect(part)
  level.gain.setValueCurveAtTime(loud, start, VOICE)
  flutter.connect(level).connect(out)

  // Folds this heavy flap a few times a second when the breath starts, and again as it runs out.
  const folds = new OscillatorNode(context, { type: "triangle", frequency: 19 }), rough = new GainNode(context, { gain: 0 })
  folds.frequency.setValueCurveAtTime(curve(t => 23 - 9 * smooth(0, VOICE, t) + 2.5 * Math.sin(t * 3.7)), start, VOICE)
  rough.gain.setValueCurveAtTime(curve(t => GROWL * (.18 + Math.exp(-t / .8) + 1.1 * smooth(VOICE - 2.4, VOICE - .6, t))), start, VOICE)
  from(folds, start, end).connect(rough).connect(flutter.gain)

  const steady = held(found)
  for (const [cents, late, pan, gain] of BODIES) {
    const source = new AudioBufferSourceNode(context, { buffer: steady.buffer, loop: true })
    source.playbackRate.setValueCurveAtTime(pitch.map(note => 2 ** ((note + cents / 100 - steady.note) / 12)), start + late, VOICE)
    from(source, start + late, end + late, Math.random() * 3).connect(new GainNode(context, { gain })).connect(new StereoPannerNode(context, { pan })).connect(mouth)
  }

  // Air: in through the mouth first, then out with the voice.
  const air = from(new AudioBufferSourceNode(context, { buffer: noise, loop: true }), now, end, Math.random() * 8), through = new GainNode(context, { gain: 0 })
  through.gain.setValueCurveAtTime(loud.map((x, i) => AIR * (.1 + .3 * x * x + .35 * smooth(steps * .7, steps * .95, i))), start, VOICE)
  air.connect(through)
  for (const part of throats) through.connect(part)
  const inhaled = new GainNode(context, { gain: 0 }), lips = new BiquadFilterNode(context, { type: "bandpass", frequency: 260, Q: .8 })
  inhaled.gain.setValueAtTime(0, now).linearRampToValueAtTime(.16 + .3 * AIR, now + INHALE * .72).linearRampToValueAtTime(0, now + INHALE * .98)
  lips.frequency.setValueAtTime(230, now).exponentialRampToValueAtTime(720, now + INHALE * .9)
  air.connect(lips).connect(inhaled).connect(out)

  // The player's own strings tremble along, at the pitch they were played, without being struck.
  const trembling: GainNode[] = []
  played.forEach((note, i) => {
    const own = string(note)
    if (!own) return
    const at = start + (played.length > 1 ? begins[i]! : 0) + .35, last = i === played.length - 1, stays = last ? 3.2 : 1.5
    const source = new AudioBufferSourceNode(context, { buffer: own.buffer, playbackRate: 2 ** ((note - own.note) / 12) }), swell = new GainNode(context, { gain: 0 })
    swell.gain.setValueAtTime(0, at).linearRampToValueAtTime(.085, at + stays * .5).setTargetAtTime(0, at + stays * .6, .8)
    from(source, at, at + stays + 4, .25).connect(new BiquadFilterNode(context, { type: "lowpass", frequency: 2600, Q: .3 })).connect(swell).connect(far)
    swell.connect(new GainNode(context, { gain: .25 })).connect(near)
    trembling.push(swell)
  })

  return {
    end,
    hush(at) {
      out.gain.setTargetAtTime(0, at, .22)
      for (const swell of trembling) swell.gain.cancelScheduledValues(at).setTargetAtTime(0, at, .22)
      for (const part of parts) try { part.stop(at + 2) } catch { /* It has already ended. */ }
    },
  }
}
