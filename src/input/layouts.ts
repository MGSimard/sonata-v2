import { PLAYING_KEYS, type KeyPress } from "../engine/keymap"

// The piano follows key positions, so these only decide which letters are shown.

/** What each letter key prints, in QWERTY position order, then Backquote. */
const LETTERS = {
  QWERTY: "qwertyuiopasdfghjklzxcvbnm`",
  AZERTY: "azertyuiopqsdfghjklwxcvbn,²",
  QWERTZ: "qwertzuiopasdfghjklyxcvbnm^",
  Dvorak: "',.pyfgcrlaoeuidhtn;qjkxbm`",
  Colemak: "qwfpgjluy;arstdhneizxcvbkm`",
} as const

export type Layout = keyof typeof LETTERS
export const LAYOUTS = Object.keys(LETTERS) as Layout[]

export type KeyNames = ReadonlyMap<string, string>

const LETTER_CODES = [...PLAYING_KEYS.filter((code) => code.startsWith("Key")), "Backquote"]

export function keyNamesFor(layout: Layout): KeyNames {
  return new Map(LETTER_CODES.map((code, i) => [code, LETTERS[layout][i]!]))
}

/** Asks the browser what the keys print. Only Chromium answers; others get null. */
export async function detectKeyNames(): Promise<KeyNames | null> {
  const { keyboard } = navigator as Navigator & { keyboard?: { getLayoutMap?(): Promise<KeyNames> } }
  try {
    return (await keyboard?.getLayoutMap?.()) ?? null
  } catch {
    return null
  }
}

const NAMES: Record<string, string> = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" }

export function nameOfKey(code: string, names: KeyNames): string {
  // Digits are labelled as digits even on layouts where they need Shift, like AZERTY.
  if (code.startsWith("Digit")) return code.slice(5)
  return NAMES[code] ?? names.get(code) ?? code.replace(/^Key/, "").replace(/([a-z])([A-Z])/g, "$1 $2")
}

/** A short piano key label: "a" for a natural, "A" for its sharp, "^a" for a stray note. */
export function pressLabel({ code, sharp, stray }: KeyPress, names: KeyNames): string {
  const name = nameOfKey(code, names)
  if (stray) return `^${name}`
  if (!sharp) return name
  const upper = name.toUpperCase()
  return upper === name ? `⇧${name}` : upper
}
