const LOWEST_SCALE = 0.5
const STEP_DOWN = 0.85
const STEP_UP = 1.1
/** Any display shows at least this many frames a second, so slower is always a missed target. */
export const SLOWEST_DISPLAY_MS = 1000 / 58
const FASTEST_DISPLAY_MS = 1000 / 500

/**
 * Lowers the 3D view's resolution while frames are missed, and carefully raises it again.
 * Feed it the average frame time of each second or so.
 */
export class AutoResolution {
  scale = 1
  /** Fastest frame time seen, taken as the display's refresh rate. */
  #target = SLOWEST_DISPLAY_MS
  /** Frame time before the last drop, to check that it helped. */
  #beforeDrop: number | null = null
  #calm = 0
  /** Calm periods needed before raising again. Doubles whenever raising turns out wrong. */
  #patience = 8
  #raised = false
  /** Periods left to ignore. Starts above 0 because loading always misses frames. */
  #wait = 3
  #slow = 0
  #smoothEnough: number

  /** Frames at or under `smoothEnough` milliseconds never cost sharpness, however fast the display is. */
  constructor(smoothEnough = 0) {
    this.#smoothEnough = smoothEnough
  }

  /** Returns true when `scale` changed. */
  update(frameMs: number): boolean {
    this.#target = Math.max(FASTEST_DISPLAY_MS, Math.min(this.#target, frameMs))
    if (this.#wait > 0) {
      this.#wait--
      return false
    }

    if (frameMs <= Math.max(this.#target * 1.12, this.#smoothEnough)) {
      this.#beforeDrop = null
      this.#raised = false
      this.#slow = 0
      if (this.scale === 1 || ++this.#calm < this.#patience) return false
      this.#calm = 0
      this.#raised = true
      return this.#set(this.scale * STEP_UP)
    }

    // One slow spell is a hiccup; two in a row is a pattern.
    if (++this.#slow < 2) return false
    this.#slow = 0
    this.#calm = 0
    if (this.#raised) this.#patience *= 2
    this.#raised = false
    // Fewer pixels didn't help, so something else limits the speed: keep the sharper picture.
    if (this.#beforeDrop !== null && frameMs > this.#beforeDrop * 0.95) {
      this.#beforeDrop = null
      this.#wait = 30
      return this.#set(this.scale / STEP_DOWN)
    }
    if (this.scale === LOWEST_SCALE) return false
    this.#beforeDrop = frameMs
    return this.#set(this.scale * STEP_DOWN)
  }

  #set(scale: number) {
    this.scale = Math.min(1, Math.max(LOWEST_SCALE, scale))
    return true
  }
}
