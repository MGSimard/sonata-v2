/** How loud a recording is over time, one value per `STEP` seconds. */
export type Envelope = Float32Array

const STEP = 0.1

export interface RingingVoice {
  envelope: Envelope
  /** Volume the recording is played at. */
  gain: number
  /** Playback speed. Above 1, the recording runs out sooner. */
  rate: number
  startedAt: number
}

/** Measures loudness from a sparse set of samples, which is plenty to rank voices by. */
export function measureEnvelope(samples: Float32Array, sampleRate: number): Envelope {
  const block = Math.round(STEP * sampleRate)
  const envelope = new Float32Array(Math.ceil(samples.length / block))
  for (let i = 0; i < envelope.length; i++) {
    const end = Math.min(samples.length, (i + 1) * block)
    let sum = 0
    let count = 0
    for (let k = i * block; k < end; k += 16, count++) sum += samples[k]! * samples[k]!
    envelope[i] = Math.sqrt(sum / count)
  }
  return envelope
}

export function levelAt({ envelope, gain, rate, startedAt }: RingingVoice, now: number) {
  const index = Math.floor((Math.max(0, now - startedAt) * rate) / STEP)
  return (envelope[index] ?? 0) * gain
}

/** The voice a listener would miss least. */
export function leastAudible<V extends RingingVoice>(voices: Iterable<V>, now: number): V | undefined {
  let quietest: V | undefined
  let lowest = Infinity
  for (const voice of voices) {
    const level = levelAt(voice, now)
    if (level < lowest) {
      lowest = level
      quietest = voice
    }
  }
  return quietest
}
