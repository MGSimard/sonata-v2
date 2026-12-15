import { expect, it } from "vitest"
import { PerformanceMotion } from "./motion"

it("builds gently from idle, carries through short rests and settles after release", () => {
  const motion = new PerformanceMotion()
  expect(motion.amount(0)).toBe(0)
  motion.play(1)
  expect(motion.amount(1)).toBe(0)
  expect(motion.amount(1.75)).toBeCloseTo(0.5)
  expect(motion.amount(2.5)).toBe(1)
  expect(motion.amount(20)).toBe(1)
  motion.release(20)
  expect(motion.amount(22.5)).toBe(1)
  expect(motion.amount(24)).toBeCloseTo(0.5)
  expect(motion.amount(26)).toBe(0)
})

it("gives a fast passage the same movement as one held note", () => {
  const held = new PerformanceMotion()
  const passage = new PerformanceMotion()
  held.play(0)
  for (let i = 0; i < 100; i++) {
    const t = i / 20
    passage.play(t)
    passage.release(t + 0.01)
    expect(passage.amount(t + 0.04)).toBe(held.amount(t + 0.04))
  }
})

it("resumes from the current amplitude when playing during the fade", () => {
  const motion = new PerformanceMotion()
  motion.play(0)
  motion.release(0.1)
  const before = motion.amount(4)
  motion.play(4)
  expect(motion.amount(4)).toBe(before)
  expect(motion.amount(5.5)).toBe(1)
})
