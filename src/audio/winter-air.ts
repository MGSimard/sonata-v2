import { hear, type Ears } from "./hearing"

const clips = ["spruce-a", "spruce-b", "owl"] as const
type Clip = typeof clips[number]
export type WinterSound = Clip | "flakes" | "snow" | "floor"
const bands = {
  floor: [.61, 130, 530, .014],
  snow: [1.07, 3400, 8100, .011],
} as const

const random = (low: number, high: number) => low + Math.random() * (high - low)

function holdGain(gain: AudioParam, now: number) {
  if (gain.cancelAndHoldAtTime) return gain.cancelAndHoldAtTime(now)
  const current = gain.value
  return gain.cancelScheduledValues(now).setValueAtTime(current, now)
}

/** The air stays the same under moonlight and aurora. Only isolated sounds wait for calm. */
export class WinterAir {
  #context: BaseAudioContext
  #noise: AudioBuffer
  #output: AudioNode
  #bus: GainNode
  #snow: GainNode
  #floor: GainNode
  calm = true
  #on = false
  #next = Infinity
  #owl = Infinity
  #brush = Infinity
  #samples = new Map<Clip, AudioBuffer>()
  #loading = new Map<Clip, Promise<void>>()
  ears: Ears = { x: 0, y: 1.5, z: 1, yaw: 0 }

  constructor(context: BaseAudioContext, output: AudioNode, noise: AudioBuffer) {
    this.#context = context
    this.#noise = noise
    this.#output = output
    this.#bus = new GainNode(context, { gain: 0 })
    // Different speeds and offsets keep the stereo textures from moving together.
    this.#floor = this.#band("floor")
    this.#snow = this.#band("snow")
  }

  #band(name: keyof typeof bands, preview?: GainNode) {
    const [rate, low, high, level] = bands[name]
    const ctx = this.#context
    const source = new AudioBufferSourceNode(ctx, { buffer: this.#noise, loop: true, playbackRate: rate })
    const volume = new GainNode(ctx, { gain: preview ? level : 0 })
    source.connect(new BiquadFilterNode(ctx, { type: "highpass", frequency: low, Q: 0 }))
      .connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: high, Q: 0 }))
      .connect(volume).connect(preview ?? this.#bus)
    source.start(0, random(0, this.#noise.duration))
    if (preview) source.stop(ctx.currentTime + 8)
    return volume
  }

  setOn(on: boolean) {
    if (on === this.#on) return
    this.#on = on
    if (on) {
      this.#bus.connect(this.#output)
      const now = this.#context.currentTime
      this.#next = now + random(30, 80)
      this.#owl = now + random(240, 480)
      this.#brush = now + random(5, 18)
      for (const clip of clips) void this.#load(clip)
    } else {
      setTimeout(() => { if (!this.#on) this.#bus.disconnect() }, 400)
    }
    const now = this.#context.currentTime
    holdGain(this.#bus.gain, now).linearRampToValueAtTime(on ? 1 : 0, now + (on ? 3 : .15))
  }

  update(playing: boolean) {
    if (!this.#on) return
    const now = this.#context.currentTime
    const room = playing ? .56 : 1
    const drift = .72 + .16 * Math.sin(now * .17) + .12 * Math.sin(now * .29)
    this.#floor.gain.setTargetAtTime(bands.floor[3] * room, now, 2)
    this.#snow.gain.setTargetAtTime(bands.snow[3] * drift * room, now, 1.5)
    const quiet = !playing && this.calm
    if (now >= this.#brush) {
      this.#brush = now + random(9, 35)
      if (quiet) this.#flakes(now)
    }
    // Skip missed opportunities entirely. Never queue a sound for the end of a phrase.
    if (now >= this.#owl) {
      this.#owl = now + random(240, 480)
      if (quiet && Math.random() < .65) {
        this.#distant("owl")
        this.#next = now + random(45, 100)
      }
    }
    if (now >= this.#next) {
      this.#next = now + random(48, 125)
      // Leave half the opportunities silent to keep the creaks sparse.
      if (quiet && this.#owl - now > 25 && Math.random() < .5) {
        this.#distant(Math.random() < .5 ? "spruce-a" : "spruce-b")
      }
    }
  }

  #load(clip: Clip) {
    if (this.#samples.has(clip)) return
    const pending = this.#loading.get(clip) ?? this.#download(clip)
    this.#loading.set(clip, pending)
    return pending
  }

  async #download(clip: Clip) {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}winter/${clip}.mp3`)
      if (!response.ok) throw Error(String(response.status))
      this.#samples.set(clip, await this.#context.decodeAudioData(await response.arrayBuffer()))
    } catch (error) {
      console.warn("Winter sound unavailable", clip, error)
    } finally {
      this.#loading.delete(clip)
    }
  }

  #distant(clip: Clip, output = this.#bus) {
    const buffer = this.#samples.get(clip)
    if (!buffer) return
    const ctx = this.#context
    const owl = clip === "owl"
    const radius = owl ? 85 : 42
    const angle = random(0, 2 * Math.PI)
    const place = hear(this.ears, radius * Math.sin(angle), radius * Math.cos(angle), radius)
    const playbackRate = owl ? .97 : random(.8, 1.06)
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate })
    const gain = place.gain * (owl ? .016 : .026) * random(.75, 1)
    source.connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 1650 * place.clear }))
      .connect(new StereoPannerNode(ctx, { pan: place.pan * .7 }))
      .connect(new GainNode(ctx, { gain })).connect(output)
    source.start()
    return buffer.duration / source.playbackRate.value
  }

  // A handful of soft, overlapping grains, each taken from a different part of the noise.
  #flakes(now: number, output = this.#bus) {
    const ctx = this.#context
    const band = new BiquadFilterNode(ctx, { type: "bandpass", frequency: random(3800, 6300), Q: .8 })
    band.connect(new StereoPannerNode(ctx, { pan: random(-.6, .6) })).connect(output)
    for (let i = 0; i < 14; i++) {
      const start = now + random(0, .85), length = random(.045, .18)
      const source = new AudioBufferSourceNode(ctx, { buffer: this.#noise })
      const grain = new GainNode(ctx, { gain: 0 })
      grain.gain.setValueAtTime(0, start).linearRampToValueAtTime(random(.002, .008), start + length * .4)
        .linearRampToValueAtTime(0, start + length)
      source.connect(grain).connect(band)
      source.start(start, random(0, this.#noise.duration - length), length)
    }
  }

  // Audition one sound through the master volume without changing the scene clock or mix.
  async audition(sound: WinterSound, boost: boolean, signal: AbortSignal) {
    if (!import.meta.env.DEV) return
    const bed = sound === "snow" || sound === "floor"
    if (!bed && sound !== "flakes") await this.#load(sound)
    if (signal.aborted) return
    const ctx = this.#context, now = ctx.currentTime
    const out = new GainNode(ctx, { gain: 0 })
    out.connect(this.#output)
    let seconds = 8
    if (bed) this.#band(sound, out)
    else if (sound === "flakes") {
      this.#flakes(now, out)
      seconds = 1.1
    } else seconds = this.#distant(sound, out) ?? 0
    if (!seconds) {
      out.disconnect()
      throw Error("Recording unavailable")
    }
    const level = boost ? 10 ** (28 / 20) : 1
    out.gain.setValueAtTime(0, now).linearRampToValueAtTime(level, now + (bed ? .3 : .02))
      .setValueAtTime(level, now + seconds - .2).linearRampToValueAtTime(0, now + seconds)
    const end = setTimeout(() => out.disconnect(), seconds * 1000 + 30)
    signal.addEventListener("abort", () => {
      clearTimeout(end)
      holdGain(out.gain, ctx.currentTime).linearRampToValueAtTime(0, ctx.currentTime + .03)
      setTimeout(() => out.disconnect(), 50)
    }, { once: true })
    return seconds
  }
}
