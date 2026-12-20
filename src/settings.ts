import {
  DEFAULT_PLAYING_SETTINGS, MAX_VOLUME, canBind, type Bindings, type Control, type PlayingSettings,
} from "./engine/engine"
import { MAX_TRANSPOSE, MIN_TRANSPOSE } from "./engine/keymap"
import { SOUNDFONT_IDS, type SoundfontId } from "./audio/soundfonts"
import { SCENE_IDS, type Quality, type SceneId } from "./graphics/protocol"
import { LAYOUTS, type Layout } from "./input/layouts"
import type { Box } from "./sheets/panel-box"

export interface Settings extends PlayingSettings {
  soundfont: SoundfontId
  layout: Layout | "auto"
  quality: Quality
  scene: SceneId
  overlay: boolean
  /** The sounds of the Scene itself, apart from the piano. */
  ambience: boolean
  readout: boolean
  sheetsOpen: boolean
  /** Where the player put the Sheet panel, or null until they move it. */
  sheetBox: Box | null
  /** How tall the panel is where it is docked, on phones. */
  sheetHeight: number | null
  /** Text size of every Sheet, in pixels. */
  sheetText: number
  /** The Sheet last opened. */
  sheet: string | null
  /** As many columns as fit, carrying on to the right, or one column that scrolls down. */
  sheetLayout: "auto" | "single"
}

export const MIN_SHEET_TEXT = 10
export const MAX_SHEET_TEXT = 32

const STORAGE_KEY = "sonata"
const QUALITIES: Quality[] = ["low", "medium", "high"]

export const defaultSettings = (phone: boolean): Settings => ({
  ...DEFAULT_PLAYING_SETTINGS,
  soundfont: "grand",
  layout: "auto",
  quality: phone ? "medium" : "high",
  scene: "horizon",
  overlay: true,
  ambience: true,
  readout: false,
  sheetsOpen: false,
  sheetBox: null,
  sheetHeight: null,
  sheetText: 16,
  sheet: null,
  sheetLayout: "auto",
})

/** For controls added after a player chose their own keys, when the usual one is taken. */
const SPARE_KEYS = ["BracketLeft", "BracketRight", "Home", "End", "Minus", "Equal"]

function withNewControls(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value
  const bindings = Object.fromEntries(
    Object.entries(value).filter(([key]) => Object.hasOwn(DEFAULT_PLAYING_SETTINGS.bindings, key)),
  )
  for (const [control, usual] of Object.entries(DEFAULT_PLAYING_SETTINGS.bindings)) {
    if (control in bindings) continue
    const taken = Object.values(bindings)
    bindings[control] = [usual, ...SPARE_KEYS].find((code) => !taken.includes(code))
  }
  return bindings
}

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
const isBox = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  ["x", "y", "width", "height"].every((side) => Number.isFinite((value as Record<string, unknown>)[side]))

const VALID: Record<keyof Settings, (value: unknown) => boolean> = {
  transpose: (value) => Number.isInteger(value) && within(value, MIN_TRANSPOSE, MAX_TRANSPOSE),
  volume: (value) => within(value, 0, MAX_VOLUME),
  sustainMode: oneOf(["hold", "toggle"]),
  bindings: validBindings,
  soundfont: oneOf(SOUNDFONT_IDS),
  layout: oneOf(["auto", ...LAYOUTS]),
  quality: oneOf(QUALITIES),
  scene: oneOf(SCENE_IDS),
  overlay: isBoolean,
  ambience: isBoolean,
  readout: isBoolean,
  sheetsOpen: isBoolean,
  sheetBox: (value) => value === null || isBox(value),
  sheetHeight: (value) => value === null || Number.isFinite(value),
  sheetText: (value) => Number.isInteger(value) && within(value, MIN_SHEET_TEXT, MAX_SHEET_TEXT),
  sheet: (value) => value === null || typeof value === "string",
  sheetLayout: oneOf(["auto", "single"]),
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
  const valid = Object.entries(values)
    .map(([key, value]) => [key, key === "bindings" ? withNewControls(value) : value] as const)
    .filter(([key, value]) => Object.hasOwn(VALID, key) && VALID[key as keyof Settings](value))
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
