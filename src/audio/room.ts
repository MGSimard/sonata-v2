import nook from "../graphics/nook.json"
import timber from "../graphics/timber.json"

// The listening room of After Hours, heard from the bench. The floor sends each note back a few
// milliseconds after it starts, then the walls, then the room rings for about half a second.
// Sizes come from the room's plan. What each surface absorbs follows docs/research/after-hours-acoustics.md.

const { front, back, curtains, shelves } = timber.walls
/** Where the sound leaves the piano: the soundboard, under the raised lid. The keys face +z. */
const PIANO = [0.1, 0.8, -0.9] as const
/** The player's ears, as `SEAT` in `graphics/camera.ts`. They face the piano, toward -z. */
export const EARS = [0, 1.31, 0.55] as const

interface Absorbs { low: number; high: number }
/**
 * Of the sound arriving, the share each surface absorbs, below and above `SPLIT`. Low end of each axis first.
 * Octave-band coefficients from the research, averaged up to 1 kHz and above it, and weighted by area.
 */
const SURFACES: Record<"x" | "y" | "z", [Absorbs, Absorbs]> = {
  // Half plaster, half walnut slats; walnut panelling and the door, which absorb bass as thin panels do.
  x: [{ low: 0.07, high: 0.06 }, { low: 0.19, high: 0.105 }],
  // A third rug, two thirds walnut boards; walnut veneer, as panels again.
  y: [{ low: 0.2, high: 0.27 }, { low: 0.19, high: 0.105 }],
  // Records (no measured data, an estimate) and glass; a third velvet, two thirds plaster.
  z: [{ low: 0.16, high: 0.25 }, { low: 0.16, high: 0.25 }],
}
/**
 * The leather banquette and its cushions, the piano, the table and shade, and the player absorb as much as this
 * much open window, in m². Set so the room rings about 0.55 s low and 0.45 s high: furnished living rooms ring
 * shorter as the pitch rises.
 */
const FURNISHINGS: Absorbs = { low: 5.5, high: 11 }
/**
 * The raised lid catches sound leaving upward, the treble most, and throws it toward the player's right, where
 * the door wall sends it back. Of what leaves upward, the share it catches; and how much stronger the beam is.
 */
const LID = { caught: { low: 0.2, high: 0.65 }, beam: { low: 0.15, high: 0.6 } }
/** Hz between the two bands. */
const SPLIT = 1500

const SPEED = 343
/** Seconds of reflections traced one by one after the direct sound. Over the last `HANDOVER`, the ringing takes over. */
const EARLY = 0.05, HANDOVER = 0.025
/** Records and slats scatter what they send back, a little more at each bounce: spread in seconds. */
const SCATTER = 0.0003
/** Seconds the far ear hears a sound from one side later. */
const ACROSS_HEAD = 0.00062

const size = [front - back, nook.height, curtains - shelves] as const
const origin = [back, 0, shelves] as const
const axes = ["x", "y", "z"] as const
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Seconds for each band to fall by 60 dB, from Sabine's formula. */
export function ringing() {
  const [x, y, z] = size
  const areas = { x: y * z, y: x * z, z: x * y }
  const absorbed = (band: keyof Absorbs) =>
    axes.reduce((sum, axis) => sum + areas[axis] * (SURFACES[axis][0][band] + SURFACES[axis][1][band]), FURNISHINGS[band])
  return { low: 0.161 * x * y * z / absorbed("low"), high: 0.161 * x * y * z / absorbed("high") }
}

/**
 * What the player hears after the piano's own sound, in two ears, relative to it: a sound that reaches the ears
 * directly at strength 1 comes back at these strengths, later. `energy` sums the squares, averaged over the ears.
 */
export function roomResponse(rate: number) {
  const times = ringing()
  const length = Math.round(rate * times.low * 1.2)
  const bands = { low: [new Float32Array(length), new Float32Array(length)], high: [new Float32Array(length), new Float32Array(length)] }
  const direct = Math.hypot(...axes.map((_, i) => PIANO[i]! - EARS[i]!))
  const furthest = direct + EARLY * SPEED
  /** Energy of the traced reflections over the handover, unfaded, so the ringing can start level with them. */
  const handover = { low: 0, high: 0 }
  const handoverFrom = EARLY - HANDOVER
  const fade = (t: number) => t < handoverFrom ? 1 : Math.cos(Math.min(1, (t - handoverFrom) / HANDOVER) * Math.PI / 2)

  // Every reflection comes from a mirror image of the piano. Along one axis, image n has bounced |n| times.
  const images = axes.map((axis, i) => {
    const L = size[i]!, at = PIANO[i]! - origin[i]!, ears = EARS[i]! - origin[i]!
    const [near, far] = SURFACES[axis]
    const reach = Math.ceil(furthest / L) + 1
    /** `leaves` turns the way the sound arrives into the way it left the piano: odd images are mirrored. */
    const list: { offset: number; low: number; high: number; bounces: number; leaves: number }[] = []
    for (let n = -reach; n <= reach; n++) {
      const place = n % 2 === 0 ? n * L + at : (n + 1) * L - at
      const odd = Math.abs(n % 2)
      const atFar = n >= 0 ? (n + odd) / 2 : (-n - odd) / 2
      const atNear = Math.abs(n) - atFar
      const keep = (band: keyof Absorbs) => Math.sqrt(1 - near[band]) ** atNear * Math.sqrt(1 - far[band]) ** atFar
      list.push({ offset: place - ears, low: keep("low"), high: keep("high"), bounces: Math.abs(n), leaves: odd ? 1 : -1 })
    }
    return list
  })

  for (const x of images[0]!) for (const y of images[1]!) for (const z of images[2]!) {
    const bounces = x.bounces + y.bounces + z.bounces
    if (!bounces) continue
    const distance = Math.hypot(x.offset, y.offset, z.offset)
    if (distance > furthest) continue
    const t = (distance - direct) / SPEED
    const strength = direct / distance
    let low = strength * x.low * y.low * z.low, high = strength * x.high * y.high * z.high
    const up = y.leaves * y.offset / distance, right = x.leaves * x.offset / distance
    const caught = smooth(0.2, 0.6, up), beam = smooth(0.3, 0.8, right) * (1 - smooth(0.2, 0.6, Math.abs(up)))
    low *= (1 - LID.caught.low * caught) * (1 + LID.beam.low * beam)
    high *= (1 - LID.caught.high * caught) * (1 + LID.beam.high * beam)
    // Facing -z, right is +x. Overhead and underfoot sounds land between the ears.
    const side = x.offset / distance
    const behind = Math.max(0, z.offset / distance)
    const ears = [Math.sqrt(1 - side * 0.8), Math.sqrt(1 + side * 0.8)]
    const late = [Math.max(0, side) * ACROSS_HEAD, Math.max(0, -side) * ACROSS_HEAD]
    if (t >= handoverFrom) {
      handover.low += low * low
      handover.high += high * high * (1 - 0.3 * behind) ** 2
    }
    const kept = fade(t)
    if (!kept) continue
    for (const ear of [0, 1]) {
      const at = t + late[ear]!
      add(bands.low[ear]!, at * rate, low * kept * ears[ear]!)
      // The head shades what comes from behind. Scattering smears the highs and leaves the lows whole.
      const spread = SCATTER * bounces, share = high * kept * ears[ear]! * (1 - 0.3 * behind) / Math.sqrt(3)
      for (const shift of [-spread, 0, spread]) add(bands.high[ear]!, (at + shift * Math.random()) * rate, share)
    }
  }

  for (const band of ["low", "high"] as const) {
    // Noise that dies away at the band's own rate, as strong over the handover as the reflections it replaces.
    const decay = 6.91 / times[band]
    let window = 0
    for (let i = Math.floor(handoverFrom * rate); i < EARLY * rate; i++) window += Math.exp(-2 * decay * i / rate) / 3
    const level = Math.sqrt(handover[band] / window)
    for (const ear of [0, 1]) {
      const out = bands[band][ear]!
      for (let i = Math.floor(handoverFrom * rate); i < length; i++) {
        const t = i / rate
        const fadeIn = Math.sin(Math.min(1, (t - handoverFrom) / HANDOVER) * Math.PI / 2)
        out[i]! += (Math.random() * 2 - 1) * level * Math.exp(-decay * t) * fadeIn * Math.min(1, (length - i) / (rate * 0.05))
      }
    }
  }

  // Keep the lows of one band and the highs of the other. Where both are equal, the sum passes unchanged.
  const smoothing = 1 - Math.exp(-2 * Math.PI * SPLIT / rate)
  const channels = [0, 1].map((ear) => {
    const out = new Float32Array(length), low = bands.low[ear]!, high = bands.high[ear]!
    let a = 0, b = 0
    for (let i = 0; i < length; i++) {
      a += (low[i]! - a) * smoothing
      b += (high[i]! - b) * smoothing
      out[i] = a + high[i]! - b
    }
    return out
  }) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>]
  let energy = 0
  for (const channel of channels) for (const sample of channel) energy += sample * sample
  return { channels, energy: energy / 2 }
}

function add(out: Float32Array, at: number, value: number) {
  const i = Math.round(at)
  if (i >= 0 && i < out.length) out[i]! += value
}

/** Seconds to bring the room in or out without a click. */
const RAMP = 0.05

/**
 * Sends the piano through the room on its way to the volume. Off, the piano passes straight through.
 * The room is as loud against the piano as a player at the bench would hear it.
 */
export class Room {
  /** Sounds from outside the room. They ring in it, but reach the player directly by their own way. */
  readonly outside: GainNode
  #context: BaseAudioContext
  #input: AudioNode
  #output: AudioNode
  #dry: GainNode
  #wet: { node: ConvolverNode; gain: GainNode; energy: number } | undefined
  #on = false
  #listening = false
  #stop: ReturnType<typeof setTimeout> | undefined

  constructor(context: BaseAudioContext, input: AudioNode, output: AudioNode) {
    this.#context = context
    this.#input = input
    this.#output = output
    this.#dry = new GainNode(context)
    input.connect(this.#dry).connect(output)
    this.outside = new GainNode(context)
  }

  /** After Hours is the only Scene with walls. */
  setOn(on: boolean) {
    if (on === this.#on) return
    this.#on = on
    const now = this.#context.currentTime
    const wet = this.#wet ?? (this.#wet = this.#build())
    clearTimeout(this.#stop)
    if (on) {
      if (!this.#listening) {
        this.#input.connect(wet.node)
        this.outside.connect(wet.node)
      }
      this.#listening = true
      // The room adds its own energy to the piano's, so both give way until the sum matches the dry piano.
      const share = 1 / Math.sqrt(1 + wet.energy)
      glide(wet.gain.gain, share, now)
      glide(this.#dry.gain, share, now)
      return
    }
    glide(wet.gain.gain, 0, now)
    glide(this.#dry.gain, 1, now)
    // Let the last notes ring out in the room before it stops listening.
    this.#stop = setTimeout(() => {
      if (this.#listening) {
        this.#input.disconnect(wet.node)
        this.outside.disconnect(wet.node)
      }
      this.#listening = false
    }, (wet.node.buffer!.duration + RAMP) * 1000 + 100)
  }

  #build() {
    const { sampleRate } = this.#context
    const { channels, energy } = roomResponse(sampleRate)
    const buffer = new AudioBuffer({ numberOfChannels: 2, length: channels[0].length, sampleRate })
    channels.forEach((channel, ear) => buffer.copyToChannel(channel, ear))
    // One mono source in the room. The response places each reflection in the player's two ears.
    const node = new ConvolverNode(this.#context, { buffer, disableNormalization: true, channelCount: 1, channelCountMode: "explicit" })
    const gain = new GainNode(this.#context, { gain: 0 })
    node.connect(gain).connect(this.#output)
    return { node, gain, energy }
  }
}

/** A ramp has a fixed end. Chrome pauses `setTargetAtTime` in silence. */
function glide(param: AudioParam, to: number, now: number) {
  param.cancelScheduledValues(now).setValueAtTime(param.value, now).linearRampToValueAtTime(to, now + RAMP)
}
