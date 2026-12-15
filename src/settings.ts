import {
  DEFAULT_PLAYING_SETTINGS, MAX_VOLUME, canBind, type Bindings, type Control, type PlayingSettings,
} from "./engine/engine"
import { MAX_TRANSPOSE, MIN_TRANSPOSE } from "./engine/keymap"
import type { Quality } from "./graphics/protocol"
import { LAYOUTS, type Layout } from "./input/layouts"

export interface Settings extends PlayingSettings {
  layout: Layout | "auto"
  quality: Quality
  overlay: boolean
  readout: boolean
}

const STORAGE_KEY = "sonata"
const QUALITIES: Quality[] = ["low", "medium", "high"]

export const defaultSettings = (phone: boolean): Settings => ({
  ...DEFAULT_PLAYING_SETTINGS,
  layout: "auto",
  quality: phone ? "medium" : "high",
  overlay: true,
  readout: false,
})

function validBindings(value: unknown): value is Bindings {
  if (typeof value !== "object" || value === null) return false
  const controls = Object.keys(DEFAULT_PLAYING_SETTINGS.bindings) as Control[]
  const codes = controls.map((control) => (value as Record<string, unknown>)[control])
  return codes.every((code) => typeof code === "string" && canBind(code)) && new Set(codes).size === codes.length
}

const within = (value: unknown, min: number, max: number) =>
  typeof value === "number" && value >= min && value <= max
const oneOf = (options: readonly string[]) => (value: unknown) => options.includes(value as string)
const isBoolean = (value: unknown) => typeof value === "boolean"

const VALID: Record<keyof Settings, (value: unknown) => boolean> = {
  transpose: (value) => Number.isInteger(value) && within(value, MIN_TRANSPOSE, MAX_TRANSPOSE),
  volume: (value) => within(value, 0, MAX_VOLUME),
  sustainMode: oneOf(["hold", "toggle"]),
  bindings: validBindings,
  layout: oneOf(["auto", ...LAYOUTS]),
  quality: oneOf(QUALITIES),
  overlay: isBoolean,
  readout: isBoolean,
}

/** Reads saved settings, falling back to the default for anything missing or damaged. */
export function parseSettings(saved: string | null, defaults: Settings): Settings {
  let values: unknown
  try {
    values = JSON.parse(saved ?? "{}")
  } catch {
    return defaults
  }
  if (typeof values !== "object" || values === null) return defaults
  const valid = Object.entries(values).filter(([key, value]) => VALID[key as keyof Settings]?.(value))
  return { ...defaults, ...Object.fromEntries(valid) }
}

export function loadSettings(defaults: Settings): Settings {
  try {
    return parseSettings(localStorage.getItem(STORAGE_KEY), defaults)
  } catch {
    return defaults // storage is blocked
  }
}

let pending: Settings | undefined
let timer: ReturnType<typeof setTimeout> | undefined

function write() {
  clearTimeout(timer)
  if (!pending) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pending))
  } catch {
    // Storage is blocked or full; the settings still apply until the page closes.
  }
  pending = undefined
}

/** Saves a little later, so holding a volume key doesn't write on every step. */
export function saveSettings(settings: Settings) {
  if (!pending) addEventListener("pagehide", write, { once: true })
  pending = settings
  clearTimeout(timer)
  timer = setTimeout(write, 400)
}
