import type { PlayingEvent } from "../engine/engine"
import { Ambience } from "./ambience"
import limiterUrl from "./limiter.worklet.js?url&no-inline"
import { Room } from "./room"
import { leastAudible, measureEnvelope, type Envelope, type RingingVoice } from "./voices"
import { SOUNDFONTS, type SoundfontId, type Variant } from "./soundfonts"

/** Decoded recordings never go above this rate, or high-end outputs would multiply memory use. */
const MAX_SAMPLE_RATE = 48000
/** Silence left in front of each trimmed recording, part of the delay a player hears. */
const LEAD_IN_MS = 1.6
/** Fade speeds: seconds for a voice to fall to about a third. */
const DAMP = 0.08
const CUT = 0.03
/** Seconds a volume change takes, enough to avoid a click. */
const VOLUME_RAMP = 0.03

interface Recording {
  buffer: AudioBuffer
  envelope: Envelope
}

interface Voice extends RingingVoice {
  source: AudioBufferSourceNode
  output: GainNode
}

export interface AudioReadout {
  /** Estimated key-to-sound delay of recent notes, in ms. Null until a note is played. */
  delay: { last: number; p95: number } | null
  /** False when the browser does not report its output delay, so the real one is longer. */
  delayComplete: boolean
  voices: number
  memoryBytes: number
  /** Highest level since the last readout, in dB. Above 0, the limiter had to act. */
  peakDb: number
}

const fromDb = (db: number) => 10 ** (db / 20)

export class Audio {
  /** Every note passes through the Scene's room, if it has one, on its way to the volume. */
  readonly room: Room
  #context: AudioContext
  #master: GainNode
  #piano: GainNode
  #limiter: AudioWorkletNode | undefined
  #variant: Variant
  #soundfont: SoundfontId = "grand"
  #recordings = new Map<number, Recording>()
  #loading: AbortController | undefined
  /** Voices still ringing, by note. Ones fading out are no longer tracked. */
  #voices = new Map<number, Voice>()
  #maxVoices: number
  #reactions: number[] = []
  #volumeRamp: { from: number; to: number; start: number }
  #peak = 0

  constructor(variant: Variant, volume: number) {
    this.#variant = variant
    this.#maxVoices = variant === "small" ? 40 : 88
    // Not in TypeScript's DOM types yet; browsers without it ignore it.
    const options: AudioContextOptions & { renderSizeHint: number } = { latencyHint: 0, renderSizeHint: 64 }
    this.#context = new AudioContext(options)
    this.#master = new GainNode(this.#context, { gain: volume ** 2 })
    this.#volumeRamp = { from: volume ** 2, to: volume ** 2, start: 0 }
    this.#piano = new GainNode(this.#context)
    this.room = new Room(this.#context, this.#piano, this.#master)
  }

  /**
   * Downloads and decodes a Soundfont, then plays from it. `onProgress` goes from 0 to 1.
   * Until then, and if this fails, the current one stays. Loading another, or `cancelLoad`, rejects this.
   */
  async load(soundfont: SoundfontId, onProgress: (done: number) => void) {
    this.#loading?.abort()
    const loading = (this.#loading = new AbortController())
    const { signal } = loading
    try {
      const [recordings] = await Promise.all([this.#download(soundfont, signal, onProgress), this.#addLimiter()])
      signal.throwIfAborted()
      for (const [note, voice] of this.#voices) this.#fade(note, voice, DAMP)
      this.#soundfont = soundfont
      this.#recordings = recordings
    } finally {
      // Once one recording fails, the others are no use.
      loading.abort()
    }
  }

  /** The sounds of the Scene itself. They share the piano's volume. */
  ambience() {
    return new Ambience(this.#context, this.#master, { string: (note) => this.#string(note) })
  }

  cancelLoad() {
    this.#loading?.abort()
  }

  async #download(soundfont: SoundfontId, signal: AbortSignal, onProgress: (done: number) => void) {
    const { path, variants } = SOUNDFONTS[soundfont].manifest
    const { bytes } = variants[this.#variant]
    const recordings = new Map<number, Recording>()
    const files = Object.entries(bytes)
    const total = files.reduce((sum, [, size]) => sum + size, 0)
    let downloaded = 0
    let decoded = 0
    const report = () => {
      if (!signal.aborted) onProgress((downloaded / total) * 0.85 + (decoded / files.length) * 0.15)
    }
    const decoder = new OfflineAudioContext(1, 1, Math.min(this.#context.sampleRate, MAX_SAMPLE_RATE))

    const loadRecording = async (note: string) => {
      const response = await fetch(`${import.meta.env.BASE_URL}${path}/${this.#variant}/${note}.flac`, { signal })
      if (!response.ok || !response.body) throw new Error(`Could not download note ${note} (${response.status})`)
      const counted = response.body.pipeThrough(
        new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
          transform(chunk, controller) {
            downloaded += chunk.length
            report()
            controller.enqueue(chunk)
          },
        }),
      )
      const buffer = await decoder.decodeAudioData(await new Response(counted).arrayBuffer())
      signal.throwIfAborted()
      const envelope = measureEnvelope(buffer.getChannelData(0), buffer.sampleRate)
      recordings.set(Number(note), { buffer, envelope })
      decoded++
      report()
    }

    await Promise.all(files.map(([note]) => loadRecording(note)))
    return recordings
  }

  /** Must be called from a click or tap; browsers keep pages silent until then. */
  unlock() {
    // Without this, iPhones mute the piano along with the ringer.
    const { audioSession } = navigator as Navigator & { audioSession?: { type: string } }
    if (audioSession) audioSession.type = "playback"
    return this.#context.resume()
  }

  handle(event: PlayingEvent) {
    if (event.type === "start") {
      this.#strike(event.note)
      this.#reactions.push(performance.now() - event.time)
      if (this.#reactions.length > 100) this.#reactions.shift()
    } else if (event.type === "damp") {
      const voice = this.#voices.get(event.note)
      const { release = DAMP } = SOUNDFONTS[this.#soundfont] as { release?: number }
      if (voice) this.#fade(event.note, voice, release)
    }
  }

  setVolume(volume: number) {
    // A ramp has a fixed end. Chrome pauses setTargetAtTime in silence, then plays it out over the next note.
    const start = this.#context.currentTime
    const before = this.#volumeRamp
    const done = Math.min(1, (start - before.start) / VOLUME_RAMP)
    const from = before.from + (before.to - before.from) * done
    this.#volumeRamp = { from, to: volume ** 2, start }
    this.#master.gain
      .cancelScheduledValues(start)
      .setValueAtTime(from, start)
      .linearRampToValueAtTime(volume ** 2, start + VOLUME_RAMP)
  }

  /** The limiter only reports its levels while this is on. */
  setMeasuring(on: boolean) {
    this.#limiter?.port.postMessage(on)
  }

  readout(): AudioReadout {
    const { baseLatency = 0, outputLatency } = this.#context
    const fixed = (baseLatency + (outputLatency || 0)) * 1000 + LEAD_IN_MS
    const sorted = [...this.#reactions].sort((a, b) => a - b)
    let memoryBytes = 0
    for (const { buffer } of this.#recordings.values()) memoryBytes += buffer.length * buffer.numberOfChannels * 4
    const peakDb = 20 * Math.log10(this.#peak)
    this.#peak = 0
    return {
      delay: sorted.length
        ? { last: this.#reactions.at(-1)! + fixed, p95: sorted[Math.floor((sorted.length - 1) * 0.95)]! + fixed }
        : null,
      delayComplete: Boolean(outputLatency),
      voices: this.#voices.size,
      memoryBytes,
      peakDb,
    }
  }

  async #addLimiter() {
    await this.#context.audioWorklet.addModule(limiterUrl)
    if (this.#limiter) return
    const limiter = new AudioWorkletNode(this.#context, "limiter", { outputChannelCount: [2] })
    limiter.port.onmessage = ({ data: [peak] }: MessageEvent<[number, number]>) => {
      this.#peak = Math.max(this.#peak, peak)
    }
    this.#limiter = limiter
    this.#master.connect(limiter).connect(this.#context.destination)
  }

  /** The recording a note is played from, and the note it sounds at its own speed. */
  #string(note: number) {
    const [from, cents] = SOUNDFONTS[this.#soundfont].manifest.keys[Math.round(note)] as [number, number, number]
    const recording = this.#recordings.get(from)
    return recording && { buffer: recording.buffer, note: from - cents / 100 }
  }

  #strike(note: number) {
    const { keys, variants } = SOUNDFONTS[this.#soundfont].manifest
    const [from, cents, db] = keys[note] as [number, number, number]
    const recording = this.#recordings.get(from)
    if (!recording) return
    // Calls and unplugged headphones can pause sound; the next note brings it back.
    if (this.#context.state !== "running") void this.#context.resume()

    const rate = 2 ** ((note - from + cents / 100) / 12)
    const gain = fromDb(variants[this.#variant].gainDb + db)
    const source = new AudioBufferSourceNode(this.#context, { buffer: recording.buffer, playbackRate: rate })
    const output = new GainNode(this.#context, { gain })
    source.connect(output).connect(this.#piano)
    source.start()

    const previous = this.#voices.get(note)
    if (previous) this.#fade(note, previous, CUT)
    else if (this.#voices.size >= this.#maxVoices) this.#steal()

    const startedAt = this.#context.currentTime
    const voice: Voice = { source, output, envelope: recording.envelope, gain, rate, startedAt }
    this.#voices.set(note, voice)
    source.onended = () => {
      output.disconnect()
      if (this.#voices.get(note) === voice) this.#voices.delete(note)
    }
  }

  #steal() {
    const voice = leastAudible(this.#voices.values(), this.#context.currentTime)
    for (const [note, other] of this.#voices) if (other === voice) this.#fade(note, voice, CUT)
  }

  #fade(note: number, voice: Voice, speed: number) {
    const now = this.#context.currentTime
    voice.output.gain.setTargetAtTime(0, now, speed)
    voice.source.stop(now + speed * 8)
    this.#voices.delete(note)
  }
}
