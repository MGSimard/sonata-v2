import { expect, test } from "vitest"
import { hear } from "./hearing"

const seated = { x: 0, y: 1.5, z: 1, yaw: 0 }

test("a sound sits on the side it comes from, and crosses over when the player turns around", () => {
  expect(hear(seated, 6, -4, 7).pan).toBeGreaterThan(0.3)
  expect(hear(seated, -6, -4, 7).pan).toBeLessThan(-0.3)
  expect(hear({ ...seated, yaw: Math.PI }, 6, -4, 7).pan).toBeLessThan(-0.3)
})

test("turning toward a sound brings it to the middle", () => {
  expect(hear({ ...seated, yaw: Math.PI / 2 }, 10, 1, 7).pan).toBeCloseTo(0)
})

test("sounds fade with distance and dull behind the player", () => {
  expect(hear(seated, 0, -3, 7).gain).toBeGreaterThan(hear(seated, 0, -30, 7).gain)
  expect(hear(seated, 0, -9, 7).clear).toBeGreaterThan(hear(seated, 0, 11, 7).clear)
})

test("a sound directly underneath does not jump to one side", () => {
  expect(Math.abs(hear(seated, 0.1, 1, 7).pan)).toBeLessThan(0.05)
})
