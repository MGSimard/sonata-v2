import { expect, it } from "vitest"
import { LAYOUTS, keyNamesFor, nameOfKey, pressLabel } from "./layouts"

const natural = (code: string) => ({ code, sharp: false, stray: false })

it("labels keys with the player's own letters", () => {
  expect(pressLabel(natural("KeyQ"), keyNamesFor("AZERTY"))).toBe("a")
  expect(pressLabel(natural("KeyM"), keyNamesFor("AZERTY"))).toBe(",")
  expect(pressLabel(natural("KeyS"), keyNamesFor("Dvorak"))).toBe("o")
  expect(pressLabel(natural("Digit1"), keyNamesFor("AZERTY"))).toBe("1")
})

it("marks sharps and stray notes", () => {
  const names = keyNamesFor("QWERTY")
  expect(pressLabel({ code: "KeyW", sharp: true, stray: false }, names)).toBe("W")
  expect(pressLabel({ code: "Digit1", sharp: true, stray: false }, names)).toBe("!")
  expect(pressLabel({ code: "Digit6", sharp: true, stray: false }, names)).toBe("^")
  expect(pressLabel({ code: "KeyT", sharp: false, stray: true }, names)).toBe("t\u0302")
  expect(pressLabel({ code: "KeyS", sharp: false, stray: true }, names)).toBe("ŝ")
})

it.each(LAYOUTS)("gives every key a different name in %s", (layout) => {
  const names = keyNamesFor(layout)
  expect(new Set(names.values()).size).toBe(27)
})

it("names control keys in words", () => {
  const names = keyNamesFor("QWERTY")
  expect(["Space", "ArrowUp", "CapsLock", "Backquote"].map((code) => nameOfKey(code, names))).toEqual([
    "Space", "↑", "Caps Lock", "`",
  ])
})
