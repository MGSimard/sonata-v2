import { PLAYING_KEYS, type KeyPress } from "../engine/keymap"

// The piano follows key positions, so these only decide which letters are shown.

/** What each letter key prints, in QWERTY position order, then each key in PUNCTUATION. */
const LETTERS = {
  QWERTY: "qwertyuiopasdfghjklzxcvbnm" + "`-=[]\\;'\\,./",
  AZERTY: "azertyuiopqsdfghjklwxcvbn," + "²)=^$*mù<;:!",
  QWERTZ: "qwertzuiopasdfghjklyxcvbnm" + "^ß´ü+#öä<,.-",
  Dvorak: "',.pyfgcrlaoeuidhtn;qjkxbm" + "`[]/=\\s-\\wvz",
  Colemak: "qwfpgjluy;arstdhneizxcvbkm" + "`-=[]\\o'-,./",
} as const

/** These never play a note, but controls can use them. IntlBackslash is next to left Shift on European keyboards. */
const PUNCTUATION = [
  "Backquote", "Minus", "Equal", "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "IntlBackslash",
  "Comma", "Period", "Slash",
]

export type Layout = keyof typeof LETTERS
export const LAYOUTS = Object.keys(LETTERS) as Layout[]

export type KeyNames = ReadonlyMap<string, string>

const LETTER_CODES = [...PLAYING_KEYS.filter((code) => code.startsWith("Key")), ...PUNCTUATION]
const KEY_NAMES = new Map<Layout, KeyNames>(
  LAYOUTS.map((layout) => [layout, new Map(LETTER_CODES.map((code, i) => [code, LETTERS[layout][i]!]))]),
)

/** The same map every time, so a Sheet is only drawn again when the layout really changes. */
export const keyNamesFor = (layout: Layout) => KEY_NAMES.get(layout)!

/** Asks the browser what the keys print. Only Chromium answers; others get null. */
export async function detectKeyNames(): Promise<KeyNames | null> {
  const { keyboard } = navigator as Navigator & { keyboard?: { getLayoutMap?(): Promise<KeyNames> } }
  try {
    const names = await keyboard?.getLayoutMap?.()
    // Chrome on Android answers with an empty map.
    return names?.size ? names : null
  } catch {
    return null
  }
}

const NAMES: Record<string, string> = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" }

export function nameOfKey(code: string, names: KeyNames): string {
  // Digits are labelled as digits even on layouts where they need Shift, like AZERTY.
  if (code.startsWith("Digit")) return code.slice(5)
  return NAMES[code] ?? names.get(code) ?? keyNamesFor("QWERTY").get(code) ?? code.replace(/([a-z])([A-Z])/g, "$1 $2")
}

/**
 * The digits with a sharp above them, written the way virtual piano sheets write them everywhere. They stay the same on
 * every keyboard, because browsers only say what keys print without Shift: see docs/research/keyboard-symbols.md.
 */
const SHARP_DIGITS: Record<string, string> = { 1: "!", 2: "@", 4: "$", 5: "%", 6: "^", 8: "*", 9: "(" }

/** What Shift makes of the punctuation that Dvorak and Colemak have among the playing keys. */
const SHIFTED: Record<string, string> = { "'": '"', ",": "<", ".": ">", ";": ":" }

/** A key as Sheets write it: "a" for a natural, "A" or "!" for a sharp. Stray notes are underlined. */
export function pressLabel({ code, sharp, stray }: KeyPress, names: KeyNames): string {
  const name = nameOfKey(code, names)
  if (stray || !sharp) return name
  if (code.startsWith("Digit")) return SHARP_DIGITS[name] ?? name
  const upper = name.toUpperCase()
  // Scripts without capitals fall back to the letter Sheets use.
  return upper === name ? (SHIFTED[name] ?? code.slice(3)) : upper
}

/** The key press each character in a Sheet stands for. */
const WRITTEN = new Map(
  PLAYING_KEYS.flatMap((code) => [false, true].map((sharp) => ({ code, sharp, stray: false })))
    .map((press) => [pressLabel(press, keyNamesFor("QWERTY")), press]),
)

/** Text from a Sheet in the player's own letters. Brackets, pauses and spaces stay as they are. */
export const inLayout = (text: string, names: KeyNames) =>
  [...text].map((character) => {
    const press = WRITTEN.get(character)
    return press ? pressLabel(press, names) : character
  }).join("")
