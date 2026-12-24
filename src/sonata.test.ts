import { Show, createEffect, createRoot, flush } from "solid-js"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { Moment } from "./audio/ambience"
import { SOUNDFONTS, type SoundfontId } from "./audio/soundfonts"
import type { FromWorker, ToWorker } from "./graphics/protocol"
import { createSonata } from "./sonata"
import { createFilled } from "./ui/piano/filled"
import { lightKeys } from "./ui/piano/lit-keys"

// Node gets Solid's server build, where nothing reacts. The game runs on this one.
vi.mock("solid-js", () => vi.importActual("../node_modules/solid-js/dist/solid.js"))

/** Remembers the level it was last sent to. */
class Param {
  constructor(public value = 0) {}
  setValueAtTime(value: number) {
    this.value = value
    return this
  }
  linearRampToValueAtTime = this.setValueAtTime
  exponentialRampToValueAtTime = this.setValueAtTime
  setTargetAtTime = this.setValueAtTime
  cancelScheduledValues() {
    return this
  }
}

/** Every sound level and filter, in the order they were made. */
let params: Param[]
let context: FakeContext
let workers: FakeWorker[]

class FakeNode {
  gain: Param
  frequency: Param
  pan: Param
  buffer: unknown
  port = { postMessage() {} }
  constructor(_context: unknown, options: { gain?: number; frequency?: number; pan?: number; buffer?: unknown } = {}) {
    this.gain = new Param(options.gain)
    this.frequency = new Param(options.frequency)
    this.pan = new Param(options.pan)
    params.push(this.gain, this.frequency, this.pan)
    this.buffer = options.buffer
  }
  connect(to: unknown) {
    return to
  }
  disconnect() {}
  start() {}
  stop() {}
}

class FakeBuffer {
  length: number
  sampleRate: number
  numberOfChannels: number
  #channels: Float32Array[]
  constructor({ length, sampleRate, numberOfChannels = 1 }: AudioBufferOptions) {
    this.length = length
    this.sampleRate = sampleRate
    this.numberOfChannels = numberOfChannels
    this.#channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
  }
  get duration() {
    return this.length / this.sampleRate
  }
  getChannelData(channel: number) {
    return this.#channels[channel]!
  }
}

class FakeContext {
  currentTime = 0
  /** Low, so the ambience's recordings are quick to make. */
  sampleRate = 100
  state = "running"
  destination = {}
  audioWorklet = { addModule: async () => {} }
  constructor() {
    context = this
  }
  async resume() {}
}

class FakeWorker {
  onmessage: ((event: { data: FromWorker }) => void) | null = null
  constructor() {
    workers.push(this)
  }
  /** The Scenes it was asked for. */
  turns: number[] = []
  postMessage(message: ToWorker) {
    if (message.type === "scene") this.turns.push(message.turn)
  }
  terminate() {}
  /** Something happens in the Scene this worker draws. */
  send(moment: Moment) {
    this.onmessage!({ data: { type: "moment", turn: this.turns.at(-1)!, moment } })
  }
}

/** Settles every download of a Soundfont that isn't the first one. */
let downloads: PromiseWithResolvers<void>

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] })
  vi.spyOn(Math, "random").mockReturnValue(0.5)
  params = []
  workers = []
  downloads = Promise.withResolvers()
  downloads.promise.catch(() => {})
  class Element {
    style = {}
    addEventListener() {}
    append() {}
    remove() {}
    transferControlToOffscreen() {}
  }
  const nodes = [
    "AudioBufferSourceNode", "AudioWorkletNode", "BiquadFilterNode", "ChannelSplitterNode", "ConvolverNode", "GainNode",
    "OscillatorNode", "PannerNode", "StereoPannerNode",
  ]
  const globals = {
    ...Object.fromEntries(nodes.map((name) => [name, FakeNode])),
    AudioBuffer: FakeBuffer,
    AudioContext: FakeContext,
    OfflineAudioContext: class {
      decodeAudioData = async () => new FakeBuffer({ length: 100, sampleRate: 100 })
    },
    Worker: FakeWorker,
    HTMLCanvasElement: Element,
    addEventListener() {},
    devicePixelRatio: 1,
    document: { createElement: () => new Element(), addEventListener() {} },
    fetch: async (url: string, { signal }: { signal: AbortSignal }) => {
      if (!url.includes(SOUNDFONTS.grand.manifest.path)) {
        const aborted = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)))
        await Promise.race([downloads.promise, aborted])
      }
      return new Response("flac")
    },
    innerHeight: 800,
    innerWidth: 1200,
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => ({ matches: false }),
    screen: { width: 1200, height: 800 },
  }
  for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value)
  vi.stubGlobal("window", globalThis)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** A player who has pressed Play, on the default settings. */
async function playing() {
  const sonata = createSonata()
  sonata.begin()
  await vi.waitFor(() => expect(sonata.stage()).toBe("ready"))
  flush()
  await sonata.play({ fullscreen: false })
  flush()
  return sonata
}

it.each<[string, Moment["kind"][]]>([
  ["the hush before the night", ["fuse"]],
  ["the night", ["fuse", "wake"]],
])("starts the Scene with its daytime sound when the quality changes during %s", async (_, kinds) => {
  /** The level of everything in the world at rest, before and after the change. */
  const listen = async (moments: Moment["kind"][]) => {
    params = []
    const sonata = await playing()
    const world = [...params]
    const later = () => {
      context.currentTime += 5
      vi.advanceTimersByTime(400)
      return world.map(({ value }) => value)
    }
    for (const kind of moments) workers.at(-1)!.send({ kind } as Moment)
    const before = later()
    const { turns } = workers.at(-1)!, asked = turns.length
    sonata.change({ quality: "low" })
    expect(turns).toHaveLength(asked + 1)
    return { before, after: later() }
  }
  const day = await listen([])
  const night = await listen(kinds)
  expect(night.before).not.toEqual(day.before)
  expect(night.after).toEqual(day.after)
})

it("keeps a held key lit while the overlay piano is hidden and shown again, until its last release", async () => {
  const sonata = await playing()
  /** What each showing of a piano has lit. Every showing has new keys. */
  const showings: Set<number>[] = []
  const piano = () => {
    const lit = new Set<number>()
    showings.push(lit)
    const key = (note: number) => ({
      toggleAttribute: (_: string, on?: boolean) => (on ? lit.add(note) : lit.delete(note), Boolean(on)),
    })
    lightKeys(sonata, new Map([60, 64].map((note) => [note, key(note)])))
    return null
  }
  const close = createRoot((close) => {
    const shown = Show({
      get when() {
        return sonata.settings().overlay
      },
      // The overlay's keys, and the miniature's.
      get children() {
        return [piano(), piano()]
      },
    }) as unknown as () => unknown
    createEffect(shown, () => {})
    return close
  })
  const show = (overlay: boolean) => {
    sonata.change({ overlay })
    flush()
  }
  flush()
  const lit = () => showings.slice(-2).map((keys) => [...keys])

  sonata.press("one finger", 60, 1)
  sonata.press("another", 60, 2)
  expect(lit()).toEqual([[60], [60]])
  show(false)
  sonata.press("a third", 64, 3)
  sonata.release("a third", 4)
  show(true)
  expect(showings).toHaveLength(4)
  expect(lit()).toEqual([[60], [60]])
  sonata.release("one finger", 5)
  expect(lit()).toEqual([[60], [60]])
  sonata.release("another", 6)
  expect(lit()).toEqual([[], []])
  close()
})

it("fills the Soundfont's name only for a switch that worked", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  const sonata = await playing()
  const [filled, close] = createRoot((close) => [createFilled(sonata), close] as const)
  /** Every state the name goes through, so a flash of the animation counts too. */
  const states: boolean[] = []
  createRoot(() => createEffect(filled, (now) => void states.push(now)))
  flush()
  const choose = (id: SoundfontId) => {
    const done = sonata.chooseSoundfont(id)
    flush()
    return done
  }

  const cancelled = choose("felt")
  expect(sonata.switchingTo()).toBe("felt")
  await choose("grand")
  await cancelled
  flush()
  expect(sonata.switchingTo()).toBe(null)
  expect(sonata.settings().soundfont).toBe("grand")

  const failed = choose("felt")
  downloads.reject(new Error("offline"))
  await failed
  flush()
  expect(sonata.switchFailed()).toBe("felt")
  expect(states).toEqual([false])

  downloads = Promise.withResolvers()
  const worked = choose("felt")
  downloads.resolve()
  await worked
  flush()
  expect(sonata.settings().soundfont).toBe("felt")
  expect(states).toEqual([false, true])
  close()
})
