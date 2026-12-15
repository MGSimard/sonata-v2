import { expect, it } from "vitest"
import { leastAudible, levelAt, measureEnvelope } from "./voices"

const RATE = 48000
/** Four seconds of a tone that halves in loudness every second. */
const decaying = measureEnvelope(
  Float32Array.from({ length: RATE * 4 }, (_, i) => Math.sin(i * 0.1) * 0.5 ** (i / RATE)),
  RATE,
)
const voice = (startedAt: number, gain = 1) => ({ envelope: decaying, gain, rate: 1, startedAt })

it("follows how a recording fades", () => {
  expect(levelAt(voice(0), 1) / levelAt(voice(0), 0)).toBeCloseTo(0.5, 1)
  expect(levelAt(voice(0), 10)).toBe(0)
})

it("picks the quietest voice, not simply the oldest", () => {
  const old = voice(0)
  const recent = voice(2)
  const faint = voice(2, 0.01)
  expect(leastAudible([old, recent], 3)).toBe(old)
  expect(leastAudible([old, recent, faint], 3)).toBe(faint)
  expect(leastAudible([], 3)).toBeUndefined()
})
