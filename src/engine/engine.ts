import { MAX_TRANSPOSE, MIN_TRANSPOSE, isPlayingKey, noteFor, onPiano } from "./keymap"

export type Control =
  | "sustain"
  | "transposeUp"
  | "transposeDown"
  | "volumeUp"
  | "volumeDown"
  | "stray"
  | "sheetBack"
  | "sheetForward"

export type Bindings = Record<Control, string>

export const DEFAULT_BINDINGS: Bindings = {
  sustain: "Space",
  transposeUp: "ArrowUp",
  transposeDown: "ArrowDown",
  volumeUp: "ArrowRight",
  volumeDown: "ArrowLeft",
  stray: "Backquote",
  sheetBack: "PageUp",
  sheetForward: "PageDown",
}

export interface PlayingSettings {
  transpose: number
  /** 0 to MAX_VOLUME, where 1 is 100% */
  volume: number
  sustainMode: "hold" | "toggle"
  bindings: Bindings
}

export const DEFAULT_PLAYING_SETTINGS: PlayingSettings = {
  transpose: 0,
  volume: 0.8,
  sustainMode: "hold",
  bindings: DEFAULT_BINDINGS,
}

/** The parts of a KeyboardEvent the engine reads. */
export interface KeyInput {
  code: string
  shiftKey: boolean
  ctrlKey: boolean
  altKey: boolean
  metaKey: boolean
  repeat: boolean
  timeStamp: number
}

/** `time` is always the timestamp of the input event that caused it. */
export type PlayingEvent =
  /** A key went down: strike the string and start a stem. `id` is unique to this press. */
  | { type: "start"; id: number; note: number; velocity: number; time: number }
  /** That key came up: end its stem. `lifted` is true when nothing else holds the note. */
  | { type: "stop"; id: number; note: number; lifted: boolean; time: number }
  /** The string should go quiet: its key is up and the sustain pedal does not hold it. */
  | { type: "damp"; note: number; time: number }
  | { type: "sustain"; on: boolean; time: number }
  /** The player wants another part of the Sheet: 1 is onwards, -1 is back. */
  | { type: "page"; direction: 1 | -1 }
  /** The player changed a setting from the keyboard. */
  | { type: "settings"; change: Partial<PlayingSettings> }

/** Until velocity input exists, every press is as hard as the recorded layer, 10 of 16. */
const VELOCITY = 80
const VOLUME_STEP = 0.05
/** Above 100%, big chords lean on the limiter. */
export const MAX_VOLUME = 2

type SustainSource = "screen" | PlayingSettings["sustainMode"] | null

interface Press {
  id: number
  note: number
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** A key can be bound to a control if it doesn't play notes or mean something to the browser. */
export function canBind(code: string) {
  return (
    code !== "" &&
    !isPlayingKey(code) &&
    !/^(Escape|Tab|Enter|F\d+|(Shift|Control|Alt|Meta|OS)(Left|Right)?)$/.test(code)
  )
}

/** Binds a control to a key, swapping if another control already uses it. */
export function rebind(bindings: Bindings, control: Control, code: string): Bindings {
  const next = { ...bindings, [control]: code }
  for (const other of Object.keys(bindings) as Control[]) {
    if (other !== control && bindings[other] === code) next[other] = bindings[control]
  }
  return next
}

/**
 * Turns input into playing events. It holds every playing rule; sound, graphics and the
 * overlay piano only follow its events.
 */
export class PlayingEngine {
  #settings: PlayingSettings
  #enabled = false
  #nextId = 1
  /** What is physically held, by key code or pointer. */
  #presses = new Map<string, Press>()
  /** How many presses hold each note. */
  #holders = new Map<number, number>()
  /** Notes kept ringing by the pedal alone. */
  #sustained = new Set<number>()
  #sustainSource: SustainSource = null
  #strayHeld = false
  #listeners = new Set<(event: PlayingEvent) => void>()

  constructor(settings: Partial<PlayingSettings> = {}) {
    this.#settings = { ...DEFAULT_PLAYING_SETTINGS, ...settings }
  }

  get sustain() {
    return this.#sustainSource !== null
  }

  /** Listeners run in the order they were added. */
  on(listener: (event: PlayingEvent) => void) {
    this.#listeners.add(listener)
    return () => void this.#listeners.delete(listener)
  }

  /** A newly visible keyboard needs physical holds, including those that predate it. */
  onKeys(listener: (note: number, down: boolean) => void) {
    for (const note of this.#holders.keys()) listener(note, true)
    return this.on((event) => {
      if (event.type === "start") listener(event.note, true)
      else if (event.type === "stop" && event.lifted) listener(event.note, false)
    })
  }

  configure(change: Partial<PlayingSettings>) {
    this.#settings = { ...this.#settings, ...change }
  }

  /** While disabled, input is dropped rather than saved for later. */
  setEnabled(enabled: boolean, time: number) {
    if (!enabled) this.releaseAll(time)
    this.#enabled = enabled
  }

  /** Returns true when the key belongs to the piano, so the browser must not act on it. */
  keyDown(key: KeyInput): boolean {
    if (!this.#enabled) return false
    // Cmd hides key releases on macOS, so anything held would get stuck.
    if (key.metaKey) {
      this.releaseAll(key.timeStamp)
      return false
    }
    if (key.altKey) return false
    if (isPlayingKey(key.code)) {
      if (!key.repeat) this.#playKey(key)
      return true
    }
    const control = this.#controlFor(key.code)
    if (!control) return false
    this.#controlDown(control, key)
    return true
  }

  keyUp(key: Pick<KeyInput, "code" | "timeStamp">) {
    this.#release(key.code, key.timeStamp)
    const control = this.#controlFor(key.code)
    if (control === "stray") this.#strayHeld = false
    if (control === "sustain" && this.#sustainSource === "hold") this.setSustain(false, key.timeStamp)
  }

  /** Plays a note directly, from a click or touch. `source` identifies the pointer. */
  pointerDown(source: string, note: number, time: number) {
    if (this.#enabled && onPiano(note)) this.#press(source, note, time)
  }

  pointerUp(source: string, time: number) {
    this.#release(source, time)
  }

  setSustain(on: boolean, time: number) {
    this.#setPedal(on ? "screen" : null, time)
  }

  #setPedal(source: SustainSource, time: number) {
    const on = source !== null
    if (on && !this.#enabled) return
    const changed = on !== this.sustain
    this.#sustainSource = source
    if (!changed) return
    this.#emit({ type: "sustain", on, time })
    if (on) return
    for (const note of this.#sustained) this.#emit({ type: "damp", note, time })
    this.#sustained.clear()
  }

  /** Release physical inputs on focus loss, preserving toggled sustain. */
  releaseAll(time: number) {
    for (const source of [...this.#presses.keys()]) this.#release(source, time)
    this.#strayHeld = false
    if (this.#sustainSource === "hold") this.setSustain(false, time)
  }

  #playKey(key: KeyInput) {
    const note = noteFor(key.code, {
      sharp: key.shiftKey,
      stray: key.ctrlKey || this.#strayHeld,
      transpose: this.#settings.transpose,
    })
    if (note !== null) this.#press(key.code, note, key.timeStamp)
  }

  #press(source: string, note: number, time: number) {
    // A fresh press of something still held means its release was never reported.
    this.#release(source, time)
    const id = this.#nextId++
    this.#presses.set(source, { id, note })
    this.#holders.set(note, (this.#holders.get(note) ?? 0) + 1)
    this.#sustained.delete(note)
    this.#emit({ type: "start", id, note, velocity: VELOCITY, time })
  }

  #release(source: string, time: number) {
    const press = this.#presses.get(source)
    if (!press) return
    const { id, note } = press
    this.#presses.delete(source)
    const holders = this.#holders.get(note)! - 1
    if (holders) this.#holders.set(note, holders)
    else this.#holders.delete(note)
    const lifted = holders === 0
    this.#emit({ type: "stop", id, note, lifted, time })
    if (!lifted) return
    if (this.sustain) this.#sustained.add(note)
    else this.#emit({ type: "damp", note, time })
  }

  #controlFor(code: string): Control | undefined {
    const { bindings } = this.#settings
    for (const control in bindings) if (bindings[control as Control] === code) return control as Control
    return undefined
  }

  #controlDown(control: Control, { repeat, timeStamp }: KeyInput) {
    const { transpose, volume, sustainMode } = this.#settings
    if (control === "volumeUp" || control === "volumeDown") {
      const next = volume + (control === "volumeUp" ? VOLUME_STEP : -VOLUME_STEP)
      return this.#change({ volume: clamp(Math.round(next * 100) / 100, 0, MAX_VOLUME) })
    }
    if (control === "sheetBack" || control === "sheetForward") {
      return this.#emit({ type: "page", direction: control === "sheetForward" ? 1 : -1 })
    }
    if (repeat) return
    if (control === "stray") this.#strayHeld = true
    else if (control === "sustain") {
      if (sustainMode === "toggle") this.#setPedal(this.sustain ? null : "toggle", timeStamp)
      else if (this.#sustainSource !== "screen") this.#setPedal("hold", timeStamp)
    } else {
      const next = transpose + (control === "transposeUp" ? 1 : -1)
      this.#change({ transpose: clamp(next, MIN_TRANSPOSE, MAX_TRANSPOSE) })
    }
  }

  #change(change: Partial<PlayingSettings>) {
    this.configure(change)
    this.#emit({ type: "settings", change })
  }

  #emit(event: PlayingEvent) {
    for (const listener of this.#listeners) listener(event)
  }
}
