/** Moves towards something, faster on the way up than down. */
const toward = (value: number, goal: number, elapsed: number, up: number, down: number) => value + (goal - value) * (1 - Math.exp(-elapsed * (goal > value ? up : down)))

const smooth = (a: number, b: number, x: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
/** Seconds of playing before the hill first moves, before the fish wakes, and of silence before it sleeps again. */
const STIRS = 20, WAKES = 30, SLEEPS = 5
/**
 * Seconds after the last note before it answers, a whole bar of a slow song, and after the last key is let go.
 * Keys still held after `FORGOTTEN` don't stop it.
 */
const LISTENS = 4, LIFTED = 2, FORGOTTEN = 10
/** Seconds of playing it wants to hear before it answers again, and after waking before it can. */
const HEARD = 6, READY = 5
/** Seconds it breathes in, then sings, as `audio/whale-song.ts` does. */
const INHALE = 1.3, VOICE = 8
/** Seconds between its breaths. */
const BREATHS = 12.6
/** How full its lungs are, that long after it began to breathe in. */
const breath = (t: number) => smooth(0, 3.6, t) * (1 - smooth(4.2, 9.2, t))

/** What the playing does to the picture. */
export class PrintMusic {
  /** How much of the colour has run in, how far it has spread in units, and how stirred the fish is. */
  amount = 0
  spread = 0
  stir = 0
  /** How far the pigment has travelled. It never stops, and music hurries it. */
  run = 0
  /** How far the fish has risen, how open its eye is, how far it has looked down at the player, and how far the loud inks have spread from it. */
  rise = 0
  open = 0
  look = 0
  reach = 0
  /** How full its lungs are, how loud it sings, and how far its song has travelled in units. */
  lungs = 0
  voice = 0
  travelled = 0
  /** It breathes in, begins to sing, or lets everything out before it sinks. */
  onLife: (kind: "breath" | "song" | "blow") => void = () => {}
  #breathed = 0
  #sings: number | undefined
  /** Seconds of playing since it last answered. */
  #owed = 0
  /** Seconds since the last note, and since every key was up. */
  #rested = 0
  #lifted = 0
  /** Seconds of music so far in this passage. The rests in a slow song belong to it, and only a real stop takes from it. */
  #passage = 0
  #rest = 0
  #silent = 0
  #woken: number | undefined
  /** How much is sounding. Each note adds one, which dies away. */
  #sound = 0
  readonly #held = new Set<number>()

  get played() { return this.#passage }
  get stirring() { return this.#passage > STIRS || this.#woken !== undefined }
  get asleep() { return this.#silent > SLEEPS }
  /** How hard the piano was just played. */
  get struck() { return Math.min(1, this.#sound) }
  press(id: number) {
    this.#held.add(id)
    this.#sound++
    this.#rested = 0
    if (this.#rest < LISTENS) {
      this.#passage += this.#rest
      this.#owed += this.#rest
    }
    this.#rest = 0
    this.#sings = undefined
  }
  release(id: number) { this.#held.delete(id) }

  update(time: number, elapsed: number) {
    this.#sound *= Math.exp(-elapsed * .9)
    const heard = Math.min(this.#held.size, 4) * .3 + this.#sound
    const busy = Math.min(1, heard / 3.2), playing = busy > .15
    this.amount = toward(this.amount, busy, elapsed, .55, .28)
    this.spread = toward(this.spread, playing ? 1500 : 0, elapsed, .32, .2)
    this.stir = toward(this.stir, this.amount, elapsed, .5, .5)
    const ready = this.#woken !== undefined && this.#owed > HEARD
    this.#silent = playing || this.#sings !== undefined || ready ? 0 : this.#silent + elapsed
    if (playing) this.#owed += elapsed
    this.#rested += elapsed
    this.#lifted = this.#held.size ? 0 : this.#lifted + elapsed
    this.#sing(time, elapsed, ready)
    this.#rest = playing ? this.#rest : this.#rest + elapsed
    this.#passage = Math.min(WAKES, Math.max(0, this.#passage + elapsed * (playing ? 1 : this.#rest < LISTENS ? 0 : -.75)))
    if (this.#passage >= WAKES) this.#woken ??= time
    if (this.#woken !== undefined && this.#silent > SLEEPS) {
      this.onLife("blow")
      this.#woken = undefined
      this.#passage = 0
    }
    this.rise = toward(this.rise, this.#woken === undefined ? smooth(STIRS, WAKES, this.#passage) : 1, elapsed, 1.6, .13)
    if (this.#woken === undefined) {
      this.open = toward(this.open, 0, elapsed, 1, 1.1)
      this.look = toward(this.look, 0, elapsed, 1, .5)
      this.reach = toward(this.reach, 0, elapsed, 1, .4)
    } else {
      // The lids part, fall shut again, then open. The colour bursts out once the eye has found the player.
      const since = time - this.#woken, blink = since > 8 ? 1 - Math.exp(-((((since % 7.3) - 1) / .1) ** 2)) : 1
      this.open = (since < 1.3 ? .34 * Math.sin(Math.PI * since / 1.3) : smooth(1.3, 3.4, since)) * blink * (1 - .34 * this.voice)
      this.look = smooth(3.6, 4.7, since)
      this.reach = Math.min(900, Math.max(0, since - 4.2) * 300)
    }
    this.run += elapsed * (.35 + 2.1 * this.amount + .5 * busy + .9 * this.voice)
  }

  /** It answers once the player has stopped, and breathes the rest of the time. */
  #sing(time: number, elapsed: number, ready: boolean) {
    if (this.#sings === undefined && ready && this.#rested > LISTENS && (this.#lifted > LIFTED || this.#rested > FORGOTTEN) && time - this.#woken! > READY) {
      this.#sings = time
      this.#owed = 0
      this.travelled = 0
      this.onLife("song")
    }
    const since = this.#sings === undefined ? -1 : time - this.#sings
    if (since > INHALE + VOICE + 1.2) this.#sings = undefined
    const singing = since >= 0, loud = singing ? smooth(INHALE, INHALE + 1.6, since) * (1 - smooth(INHALE + VOICE - 1.5, INHALE + VOICE + 1, since)) : 0
    this.voice = singing ? toward(this.voice, loud, elapsed, 9, 9) : toward(this.voice, 0, elapsed, 1, 1.6)
    if (since > INHALE) this.travelled += elapsed * 330
    else if (this.voice < .01) this.travelled = 0
    if (singing) {
      this.lungs = toward(this.lungs, 1.5 * smooth(0, INHALE, since) * (1 - smooth(INHALE + .4, INHALE + VOICE, since)), elapsed, 6, 6)
      this.#breathed = time + 2.5 - BREATHS
      return
    }
    if (time - this.#breathed > BREATHS) {
      this.#breathed = time
      this.onLife("breath")
    }
    this.lungs = toward(this.lungs, breath(time - this.#breathed), elapsed, 4, 4)
  }
}
