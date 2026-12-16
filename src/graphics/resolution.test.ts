import { expect, it } from "vitest"
import { AutoResolution, SLOWEST_DISPLAY_MS } from "./resolution"

/** A device whose frame time depends on how many pixels it draws, capped by its display. */
function run(periods: number, frameMs: (scale: number) => number, resolution = new AutoResolution()) {
  for (let i = 0; i < periods; i++) resolution.update(frameMs(resolution.scale))
  return resolution
}

it("stays sharp when every frame is on time", () => {
  expect(run(50, () => 1000 / 60).scale).toBe(1)
  expect(run(50, () => 1000 / 240).scale).toBe(1)
})

it("drops until frames are on time", () => {
  const device = (scale: number) => Math.max(1000 / 60, 28 * scale ** 2)
  const { scale } = run(16, device)
  expect(scale).toBeLessThan(0.85)
  expect(device(scale)).toBeLessThan(19)
})

it("ignores loading and single hiccups", () => {
  const resolution = run(3, () => 40)
  run(5, () => 1000 / 60, resolution)
  expect(run(1, () => 40, resolution).scale).toBe(1)
})

it("never drops below half", () => {
  expect(run(30, (scale) => 200 * scale ** 2).scale).toBe(0.5)
})

it("keeps the sharper picture when dropping does not help", () => {
  expect(run(12, () => 1000 / 30).scale).toBe(1)
})

it("becomes sharp again after a slow spell", () => {
  const slow = run(8, (scale) => 30 * scale ** 2)
  expect(slow.scale).toBeLessThan(1)
  expect(run(200, () => 1000 / 60, slow).scale).toBe(1)
})

it("notices missed frames on a fast display", () => {
  const resolution = run(5, () => 1000 / 144)
  expect(run(2, () => 1000 / 72, resolution).scale).toBeLessThan(1)
})

it("stays sharp on a fast display while frames are smooth enough", () => {
  const resolution = run(5, () => 1000 / 165, new AutoResolution(SLOWEST_DISPLAY_MS))
  expect(run(20, () => 1000 / 60, resolution).scale).toBe(1)
  expect(run(2, () => 1000 / 45, resolution).scale).toBeLessThan(1)
})
