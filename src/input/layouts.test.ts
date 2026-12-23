import { expect, it } from "vitest"
import { LAYOUTS, inLayout, keyNamesFor, nameOfKey, pressLabel } from "./layouts"

const natural = (code: string) => ({ code, sharp: false, stray: false })

it("labels keys with the player's own letters", () => {
  expect(pressLabel(natural("KeyQ"), keyNamesFor("AZERTY"))).toBe("a")
  expect(pressLabel(natural("KeyM"), keyNamesFor("AZERTY"))).toBe(",")
  expect(pressLabel(natural("KeyS"), keyNamesFor("Dvorak"))).toBe("o")
  expect(pressLabel(natural("Digit1"), keyNamesFor("AZERTY"))).toBe("1")
})

it("marks sharps", () => {
  const names = keyNamesFor("QWERTY")
  expect(pressLabel({ code: "KeyW", sharp: true, stray: false }, names)).toBe("W")
  expect(pressLabel({ code: "Digit1", sharp: true, stray: false }, names)).toBe("!")
  expect(pressLabel({ code: "Digit6", sharp: true, stray: false }, names)).toBe("^")
  expect(pressLabel({ code: "KeyT", sharp: false, stray: true }, names)).toBe("t")
})

it.each(LAYOUTS)("gives every key a different name in %s", (layout) => {
  const names = new Map(keyNamesFor(layout))
  // The extra European key repeats another one on some layouts.
  names.delete("IntlBackslash")
  expect(new Set(names.values()).size).toBe(names.size)
})

it.each([
  ["QWERTY", ";", "\\", "/"],
  ["AZERTY", "m", "<", "!"],
  ["QWERTZ", "ö", "<", "-"],
  ["Dvorak", "s", "\\", "z"],
  ["Colemak", "o", "-", "/"],
] as const)("names the punctuation keys in %s", (layout, ...printed) => {
  const codes = ["Semicolon", "IntlBackslash", "Slash"]
  expect(codes.map((code) => nameOfKey(code, keyNamesFor(layout)))).toEqual(printed)
})

it("names control keys in words", () => {
  const names = keyNamesFor("QWERTY")
  expect(["Space", "ArrowUp", "CapsLock", "Backquote"].map((code) => nameOfKey(code, names))).toEqual([
    "Space", "↑", "Caps Lock", "`",
  ])
})

it("uses the QWERTY letter for a key the browser doesn't name", () => {
  expect(pressLabel(natural("KeyB"), new Map())).toBe("b")
  expect(pressLabel({ code: "KeyB", sharp: true, stray: false }, new Map())).toBe("B")
})

it("writes a Sheet in the player's own letters", () => {
  const notes = "[qE] a|W {8z} 1 ^ _w"
  expect(inLayout(notes, keyNamesFor("AZERTY"))).toBe("[aE] q|Z {8w} 1 ^ _z")
  expect(inLayout(notes, keyNamesFor("QWERTY"))).toBe(notes)
})
