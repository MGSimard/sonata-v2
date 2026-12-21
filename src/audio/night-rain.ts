import timber from "../graphics/timber.json"
import windowPlan from "../graphics/window.json"
import type { Ears } from "./hearing"
import { EARS } from "./room"

// Rain on the window behind the bench, and now and then thunder far away. Both are recordings, shaped and set by
// measuring the hotel and cabin references. The raw rain was recorded at an open window. See docs/scenes/after-hours/sound.md.
// The rain comes from the glass. Each of its two channels plays from its own side of the pane through a head-related
// panner, and the listener follows the camera, so the window stays where it is as the player turns. The room rings
// with it. Like every Scene sound, it holds no pitch of its own and gives way while the piano plays.

/** The glass, in metres: its two sides, the height of its middle, and its depth behind the curtain wall. */
const PANE = {
  left: windowPlan.left,
  right: windowPlan.right,
  y: (windowPlan.sill + windowPlan.head) / 2,
  z: timber.walls.curtains + windowPlan.recess,
}
/**
 * Rain strikes the whole pane at once, out of step, so up close it does not grow as fast as one small source would.
 * This is the radius of a disc as large as the pane.
 */
const SPREAD = Math.sqrt((PANE.right - PANE.left) * (windowPlan.head - windowPlan.sill) / Math.PI)
/** The loop in `rain.mp3`, in seconds. Half a second of the loop pads each side, so a decoder that shifts the samples can't break the seam. */
const LOOP = [0.5, 49] as const
/** The rumbles in `thunder.mp3`: start and length, in seconds. */
const RUMBLES = [[0.25, 5.99], [6.49, 6.756], [13.496, 12.692], [26.438, 25.08], [51.768, 6.549], [58.568, 12.831], [71.649, 6.963], [78.861, 5.41]] as const
/** The drops in `drops.mp3`: start and length, in seconds. All twelve last the same. */
const DROPS = { starts: [0.05, 0.246, 0.442, 0.638, 0.8339, 1.0299, 1.2259, 1.4219, 1.6179, 1.8139, 2.0099, 2.2059], length: 0.146 }
/** The rain at the bench. */
const RAIN = 0.0048
/**
 * A rumble played this much louder than the rain rises as far above it as the median rumble in the references:
 * 13 dB in the lowest octaves. That is a strike `typical` kilometres away; each lies between `near` and `far`, most of
 * them far. Gain falls with distance, and the air keeps less above `brightness` hertz-kilometres, so farther ones lose
 * their crack. Each also varies from 4 dB softer to 3 dB louder.
 */
const THUNDER = { gain: 1.115, typical: 5, near: 3, far: 10, brightness: 9000, softer: 4, louder: 3 }
/** Seconds between rumbles in usual rain: never fewer than `least`, then at random, `mean` on average beyond that. */
const GAP = { least: 4, mean: 26 }
/**
 * Single drops knocking on the glass, on top of the rain: how often, how loud against it, and how much softer some are.
 * The rain recording smooths into a hiss in the room, and the references have a distinct knock every 2.5 to 5 seconds.
 */
const KNOCKS = { perSecond: 0.4, level: 1.6, softer: 2 }
/** How much of the rain the room sends back. */
const ECHO = 1.55
/**
 * How hard it rains swells and eases over minutes, never in step with the loop, between `least` and 1. The rain's
 * level, how often drops knock and how often thunder rolls were all set at `usual`.
 */
const RAINFALL = { least: 0.5, usual: 0.75 }
/** While the piano plays, the rain gives way by this much. Thunder waits for quiet. */
const GIVE_WAY = 0.55
/** Seconds the rain takes to come in, and to go. */
const ARRIVAL = 4, LEAVING = 0.15
/** How far ahead knocks are scheduled. Updates come a few times a second. */
const AHEAD = 0.6
/** Seconds over which the window follows the camera. */
const FOLLOW = 0.05

const random = (low: number, high: number) => low + Math.random() * (high - low)
const BENCH = Math.hypot(PANE.left / 2 + PANE.right / 2 - EARS[0], PANE.y - EARS[1], PANE.z - EARS[2])
/** How loud the pane is from `distance` metres, against the bench. */
const reach = (distance: number) => Math.sqrt(Math.log1p((SPREAD / Math.max(distance, 0.1)) ** 2) / Math.log1p((SPREAD / BENCH) ** 2))

function glide(param: AudioParam, to: number, now: number, seconds: number) {
  param.cancelScheduledValues(now).setValueAtTime(param.value, now).linearRampToValueAtTime(to, now + seconds)
}

export class NightRain {
  #context: BaseAudioContext
  #output: AudioNode
  #ears: Ears = { x: EARS[0], y: EARS[1], z: EARS[2], yaw: 0 }
  /** Rain, drops and thunder together. */
  #weather: GainNode
  /** Drifts, and gives way to the piano. */
  #calm: GainNode
  /** The Scene's switch. */
  #bus: GainNode
  /** The sound straight from the glass, by distance. */
  #near: GainNode
  #echo: GainNode
  /** Where the glass reaches the player's ears. */
  #out: GainNode
  #thunder: AudioBuffer | undefined
  #drops: AudioBuffer | undefined
  #nextRumble = Infinity
  /** Drops and rumbles scheduled but perhaps not yet heard. */
  #pending = new Set<AudioBufferSourceNode>()
  /** Where this visit starts in the rainfall's slow cycle. */
  #phase = Math.random() * 1000
  #nextKnock = Infinity
  #loading: Promise<void> | undefined
  #on = false
  #intensity = 1

  constructor(context: BaseAudioContext, output: AudioNode) {
    this.#context = context
    this.#output = output
    this.#weather = new GainNode(context, { gain: RAIN, channelCount: 2, channelCountMode: "explicit" })
    this.#calm = new GainNode(context)
    this.#bus = new GainNode(context, { gain: 0 })
    this.#near = new GainNode(context)
    this.#echo = new GainNode(context, { gain: ECHO })
    this.#out = new GainNode(context)
    this.#weather.connect(this.#calm).connect(this.#bus)
    this.#bus.connect(this.#near)
    this.#bus.connect(this.#echo)
    const sides = new ChannelSplitterNode(context, { numberOfOutputs: 2 })
    this.#near.connect(sides)
    for (const [channel, x] of [[0, PANE.left * 0.75 + PANE.right * 0.25], [1, PANE.left * 0.25 + PANE.right * 0.75]] as const) {
      const panner = new PannerNode(context, {
        panningModel: "HRTF", distanceModel: "linear", rolloffFactor: 0,
        positionX: x, positionY: PANE.y, positionZ: PANE.z,
        channelCount: 1, channelCountMode: "explicit",
      })
      sides.connect(panner, channel).connect(this.#out)
    }
  }

  /** Where the player's eye is now. The window stays put around it. */
  set ears(ears: Ears) {
    this.#ears = ears
    if (this.#on) this.#listen()
  }

  /** Fade the whole storm, including thunder already rolling and the feed to the room. */
  set intensity(amount: number) {
    this.#intensity = amount
    glide(this.#weather.gain, RAIN * amount, this.#context.currentTime, .18)
  }

  /** Lets the rain ring in the room around the player. */
  echo(room: AudioNode) {
    this.#echo.connect(room)
  }

  setOn(on: boolean) {
    if (on === this.#on) return
    this.#on = on
    const now = this.#context.currentTime
    if (on) {
      this.#loading ??= this.#load()
      this.#out.connect(this.#output)
      this.#listen()
      this.#nextRumble = now + random(6, 20)
      this.#nextKnock = now + random(1, 4)
    } else {
      // Leaving the Scene cancels drops and thunder still waiting to start.
      for (const source of this.#pending) source.stop(now + LEAVING)
      this.#pending.clear()
      setTimeout(() => { if (!this.#on) this.#out.disconnect(this.#output) }, (LEAVING * 2 + 0.1) * 1000)
    }
    glide(this.#bus.gain, on ? 1 : 0, now, on ? ARRIVAL : LEAVING)
  }

  /** Runs a few times a second. */
  update(playing: boolean) {
    if (!this.#on) return
    const now = this.#context.currentTime
    const rainfall = this.#rainfall(now)
    glide(this.#calm.gain, (playing ? GIVE_WAY : 1) * rainfall / RAINFALL.usual, now, playing ? 0.6 : 2.5)
    // A hidden tab stops updates. Don't make up for the missed knocks all at once.
    if (this.#nextKnock < now - 1) this.#nextKnock = now + random(1, 4)
    while (this.#nextKnock < now + AHEAD) {
      const at = this.#nextKnock
      this.#nextKnock += -Math.log(1 - Math.random()) / (KNOCKS.perSecond * rainfall / RAINFALL.usual)
      if (!playing && this.#intensity > .35 && at >= now) this.#knock(at)
    }
    if (!this.#thunder || now < this.#nextRumble) return
    // Skip a rumble that would come while the piano plays, rather than save it for the end of the phrase.
    this.#nextRumble = now + GAP.least - Math.log(1 - Math.random()) * GAP.mean * RAINFALL.usual / rainfall
    if (!playing && this.#intensity > .85) this.#rumble(now + 0.05)
  }

  /** From `RAINFALL.least` to 1. Three slow swells, the longest about four and a half minutes. */
  #rainfall(now: number) {
    const t = now + this.#phase
    const swell = 0.5 * Math.sin(t * 0.023) + 0.3 * Math.sin(t * 0.061 + 1) + 0.2 * Math.sin(t * 0.149 + 2)
    return RAINFALL.least + (1 - RAINFALL.least) * (0.5 + 0.5 * swell)
  }

  #play(source: AudioBufferSourceNode, at: number, offset: number, length: number) {
    source.start(at, offset, length)
    this.#pending.add(source)
    source.onended = () => this.#pending.delete(source)
  }

  #rumble(at: number) {
    const ctx = this.#context
    const [offset, length] = RUMBLES[Math.floor(Math.random() * RUMBLES.length)]!
    const source = new AudioBufferSourceNode(ctx, { buffer: this.#thunder, playbackRate: random(0.92, 1.06) })
    const distance = THUNDER.near + (THUNDER.far - THUNDER.near) * Math.sqrt(Math.random())
    const gain = THUNDER.gain * THUNDER.typical / distance * 10 ** (random(-THUNDER.softer, THUNDER.louder) / 20)
    const air = new BiquadFilterNode(ctx, { type: "lowpass", frequency: THUNDER.brightness / distance, Q: 0.5 })
    source.connect(air).connect(new GainNode(ctx, { gain })).connect(this.#weather)
    this.#play(source, at, offset, length)
  }

  #knock(at: number) {
    if (!this.#drops) return
    const ctx = this.#context
    const source = new AudioBufferSourceNode(ctx, { buffer: this.#drops, playbackRate: random(0.85, 1.15) })
    const gain = KNOCKS.level * 10 ** (-random(0, KNOCKS.softer) / 20)
    // Anywhere on the pane: each side of the stereo rain plays from its own side of the glass.
    source.connect(new GainNode(ctx, { gain })).connect(new StereoPannerNode(ctx, { pan: random(-1, 1) })).connect(this.#weather)
    this.#play(source, at, DROPS.starts[Math.floor(Math.random() * DROPS.starts.length)]!, DROPS.length)
  }

  #listen() {
    const { listener, currentTime: now } = this.#context
    const { x, y, z, yaw } = this.#ears
    const forward = [Math.sin(yaw), 0, -Math.cos(yaw)] as const
    glide(this.#near.gain, reach(Math.hypot(PANE.left / 2 + PANE.right / 2 - x, PANE.y - y, PANE.z - z)), now, FOLLOW)
    // Firefox moves the listener only through the older methods.
    if (!listener.positionX) {
      listener.setPosition(x, y, z)
      listener.setOrientation(...forward, 0, 1, 0)
      return
    }
    const to = [[listener.positionX, x], [listener.positionY, y], [listener.positionZ, z],
      [listener.forwardX, forward[0]], [listener.forwardY, forward[1]], [listener.forwardZ, forward[2]]] as const
    for (const [param, value] of to) glide(param, value, now, FOLLOW)
  }

  async #load() {
    const ctx = this.#context
    const fetchClip = async (name: string) => {
      const response = await fetch(`${import.meta.env.BASE_URL}after-hours/${name}.mp3`)
      if (!response.ok) throw Error(`${name}: ${response.status}`)
      return ctx.decodeAudioData(await response.arrayBuffer())
    }
    try {
      const [rain, thunder, drops] = await Promise.all([fetchClip("rain"), fetchClip("thunder"), fetchClip("drops")])
      const source = new AudioBufferSourceNode(ctx, { buffer: rain, loop: true, loopStart: LOOP[0], loopEnd: LOOP[1] })
      source.connect(this.#weather)
      source.start(0, random(...LOOP))
      this.#thunder = thunder
      this.#drops = drops
    } catch (error) {
      this.#loading = undefined
      console.warn("Night rain unavailable", error)
    }
  }
}
