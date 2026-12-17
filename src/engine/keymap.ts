/** Lowest and highest notes of an 88-key piano, as MIDI numbers (A0 and C8). */
export const LOWEST_NOTE = 21
export const HIGHEST_NOTE = 108
export const MIN_TRANSPOSE = -15
export const MAX_TRANSPOSE = 12

/** The 36 playing keys by physical position, left to right, "1" to "m" on QWERTY. */
export const PLAYING_KEYS: readonly string[] = [
  ...[..."1234567890"].map((digit) => `Digit${digit}`),
  ...[..."QWERTYUIOPASDFGHJKLZXCVBNM"].map((letter) => `Key${letter}`),
]

const KEY_INDEX = new Map(PLAYING_KEYS.map((code, index) => [code, index]))
const FIRST_NATURAL = 36
const LAST_NATURAL = 96
const NATURAL_STEPS = [0, 2, 4, 5, 7, 9, 11]
/** "t" and everything before it play stray notes below the normal range. */
const LOW_STRAYS = 15

export const isPlayingKey = (code: string) => KEY_INDEX.has(code)

export const isSharp = (note: number) => [1, 3, 6, 8, 10].includes(note % 12)

export const onPiano = (note: number) => note >= LOWEST_NOTE && note <= HIGHEST_NOTE

export interface KeyPosition {
  sharp: boolean
  stray: boolean
  transpose: number
}

/** The note a key plays, or null when it is silent. */
export function noteFor(code: string, { sharp, stray, transpose }: KeyPosition): number | null {
  const index = KEY_INDEX.get(code)
  if (index === undefined) return null

  let note: number
  if (stray) {
    note = index < LOW_STRAYS ? FIRST_NATURAL - LOW_STRAYS + index : LAST_NATURAL + 1 + index - LOW_STRAYS
  } else {
    note = FIRST_NATURAL + 12 * Math.floor(index / 7) + NATURAL_STEPS[index % 7]!
    // Shift on a key with no sharp above it plays the key's own note.
    if (sharp && isSharp(note + 1) && note + 1 <= LAST_NATURAL) note += 1
  }

  note += transpose
  return onPiano(note) ? note : null
}

export interface KeyPress {
  code: string
  sharp: boolean
  stray: boolean
}

/** Which key press plays each note. Normal keys win over stray ones. */
export function pressForEachNote(transpose: number): Map<number, KeyPress> {
  const presses = new Map<number, KeyPress>()
  for (const [sharp, stray] of [[false, false], [true, false], [false, true]] as const) {
    for (const code of PLAYING_KEYS) {
      const note = noteFor(code, { sharp, stray, transpose })
      if (note !== null && !presses.has(note)) presses.set(note, { code, sharp, stray })
    }
  }
  return presses
}
