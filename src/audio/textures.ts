// Recordings made from numbers: the raw material of the ambience.

const between = (a: number, b: number) => a + (b - a) * Math.random()

const stereo = (context: BaseAudioContext, seconds: number) =>
  new AudioBuffer({ numberOfChannels: 2, length: Math.round(seconds * context.sampleRate), sampleRate: context.sampleRate })

/** Soft noise, different in each ear, that loops without a seam. Its level is about 0.1. */
export function pink(context: BaseAudioContext, seconds: number) {
  const buffer = stereo(context, seconds), overlap = Math.round(context.sampleRate / 2)
  for (const side of [0, 1]) {
    const out = buffer.getChannelData(side), length = out.length
    const noise = new Float32Array(length + overlap)
    let a = 0, b = 0, c = 0
    for (let i = 0; i < noise.length; i++) {
      const white = Math.random() * 2 - 1
      a = 0.99765 * a + white * 0.099046
      b = 0.963 * b + white * 0.2965164
      c = 0.57 * c + white * 1.0526913
      noise[i] = (a + b + c + white * 0.1848) * 0.06
    }
    out.set(noise.subarray(0, length))
    for (let i = 0; i < overlap; i++) {
      const t = i / overlap
      out[i] = noise[i]! * Math.sqrt(t) + noise[length + i]! * Math.sqrt(1 - t)
    }
  }
  return buffer
}

/** Leaves and blossom touching: thousands of separate tiny brushes, so it never turns into hiss. Loops without a seam. */
export function rustle(context: BaseAudioContext, seconds: number) {
  const buffer = stereo(context, seconds), rate = context.sampleRate
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1), length = left.length
  for (let twig = 0; twig < seconds * 20; twig++) {
    // Leaves on one twig move together.
    const start = Math.random() * length, pan = between(-1, 1), spread = between(0.05, 0.4), leaves = between(4, 22)
    const pitch = between(1700, 4200)
    for (let leaf = 0; leaf < leaves; leaf++) {
      const at = Math.floor(start + Math.random() * spread * rate)
      const size = Math.random() ** 1.6 * 0.3 + 0.05, decay = between(0.003, 0.014) * rate, attack = between(0.001, 0.004) * rate
      const side = Math.min(1, Math.max(-1, pan + between(-0.25, 0.25)))
      const toLeft = Math.cos((side + 1) * Math.PI / 4) * size, toRight = Math.sin((side + 1) * Math.PI / 4) * size
      // A resonant filter shapes each brush to its own leaf.
      const w = 2 * Math.PI * pitch * between(0.75, 1.5) / rate, r = 1 - w * 0.28
      const k1 = 2 * r * Math.cos(w), k2 = -r * r, gain = (1 - r) * 1.6
      const fade = Math.exp(-1 / decay)
      let y1 = 0, y2 = 0, strength = 0
      for (let i = 0, end = Math.floor(attack + decay * 6); i < end; i++) {
        strength = i < attack ? i / attack : strength * fade
        const y = (Math.random() * 2 - 1) * strength * gain + k1 * y1 + k2 * y2
        y2 = y1
        y1 = y
        const spot = at + i < length ? at + i : at + i - length
        left[spot]! += y * toLeft
        right[spot]! += y * toRight
      }
    }
  }
  return buffer
}

/** A pocket of air closing in water. It rings, and rises as it closes. */
export function bubble(context: BaseAudioContext, { pitch, decay, rise, attack }: { pitch: number; decay: number; rise: number; attack: number }) {
  const rate = context.sampleRate, length = Math.round(rate * (attack + decay * 8))
  const buffer = new AudioBuffer({ length, sampleRate: rate })
  const out = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    const t = i / rate, opening = Math.min(1, t / attack)
    out[i] = Math.sin(2 * Math.PI * pitch * (t + rise * t * t / (2 * decay))) * Math.exp(-t / decay) * opening * opening * (3 - 2 * opening) * (1 - i / length)
  }
  return buffer
}

/** The echo of somewhere without walls: it blooms late, darkens, and is gone in about five seconds. */
export function openSpace(context: BaseAudioContext) {
  const buffer = stereo(context, 5.5), rate = context.sampleRate
  for (const side of [0, 1]) {
    const out = buffer.getChannelData(side)
    let smoothed = 0, rumble = 0, energy = 0
    for (let i = 0; i < out.length; i++) {
      const t = i / rate - 0.035
      if (t < 0) continue
      const dark = 0.06 + 0.4 * Math.exp(-t / 0.9)
      smoothed += (Math.random() * 2 - 1 - smoothed) * dark
      rumble += (smoothed - rumble) * 0.025
      out[i] = (smoothed - rumble) * (1 - Math.exp(-t / 0.09)) * Math.exp(-t / 1.15) * Math.min(1, (out.length - i) / rate)
      energy += out[i]! ** 2
    }
    const level = 0.8 / Math.sqrt(energy)
    for (let i = 0; i < out.length; i++) out[i]! *= level
  }
  return buffer
}
