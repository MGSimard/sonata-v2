import { expect, it } from "vitest"
import { defaultSettings, parseSettings } from "./settings"

const defaults = defaultSettings(false)

it("starts from the defaults", () => {
  expect(parseSettings(null, defaults)).toEqual(defaults)
})

it("restores what was saved", () => {
  const changed = { ...defaults, transpose: -3, volume: 0.4, sustainMode: "toggle", layout: "AZERTY", ambience: false, readout: true }
  expect(parseSettings(JSON.stringify(changed), defaults)).toEqual(changed)
})

it("keeps good values and drops damaged or unknown ones", () => {
  const saved = JSON.stringify({ volume: 0.5, sheetBox: { x: 1 }, sheetLayout: "grid", transpose: 99, quality: "ultra", bindings: { sustain: "KeyA" }, old: 1 })
  expect(parseSettings(saved, defaults)).toEqual({ ...defaults, volume: 0.5 })
  expect(parseSettings("not json", defaults)).toEqual(defaults)
  expect(parseSettings("null", defaults)).toEqual(defaults)
})

it("keeps a player's own control keys when new controls arrive", () => {
  const { sheetBack, sheetForward, ...before } = defaults.bindings
  const own = { ...before, sustain: sheetForward }
  const { bindings } = parseSettings(JSON.stringify({ bindings: own }), defaults)
  expect(bindings).toMatchObject({ ...own, sheetBack })
  expect(new Set(Object.values(bindings)).size).toBe(Object.keys(defaults.bindings).length)
})
