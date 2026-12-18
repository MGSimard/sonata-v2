import { expect, it } from "vitest"
import { WinterMusic } from "./winter-music"

type Night = ReturnType<WinterMusic["update"]>

/** Plays `rate` notes a second between two moments, at 60 frames a second, and returns every frame. */
function perform(music: WinterMusic, rate: number, from: number, to: number, until = to) {
  const nights: (Night & { at: number })[] = []
  let next = from, id = from * 1000
  for (let at = from; at < until; at += 1 / 60) {
    for (; next <= at && next < to; next += 1 / rate) {
      music.press(++id, (id * .37) % 1, next)
      music.release(id, next + .05)
    }
    const night = music.update(at)
    nights.push({ ...night, pulses: night.pulses.map(pulse => ({ ...pulse })), at })
  }
  return nights
}

it("stays calm through a short passage", () => {
  expect(perform(new WinterMusic(), 6, 0, 25, 60).every(night => night.moon === 1 && night.open === 0)).toBe(true)
})

it("dims the moon and stills the snow before the aurora opens, then gives the night back", () => {
  const nights = perform(new WinterMusic(), 6, 0, 90, 140)
  const hush = nights.find(night => night.moon < 1)!, light = nights.find(night => night.open > 0)!
  expect(hush.at).toBeGreaterThan(30)
  expect(hush.at).toBeLessThan(40)
  expect(light.moon).toBe(0)
  const before = nights.find(night => night.at > light.at - 1)!
  expect(light.fall - before.fall).toBeLessThan(.1)
  expect(Math.max(...nights.map(night => night.open))).toBeCloseTo(1)
  expect(nights.at(-1)).toMatchObject({ moon: 1, open: 0, active: 0, pulses: [] })
})

it("does not begin again straight after", () => {
  const music = new WinterMusic()
  perform(music, 6, 0, 90, 120)
  expect(perform(music, 12, 120, 155).every(night => night.open === 0)).toBe(true)
})

it.each([1, 4, 16, 40])("never jumps or flickers at %i notes a second", (rate) => {
  const nights = perform(new WinterMusic(), rate, 0, 100, 150)
  /** A wave's strength, which fades out on its own before its time is up. */
  const strength = (night: Night & { at: number }, start: number) => {
    const wave = night.pulses.find(pulse => pulse.start === start)
    return wave && night.at - start < 4.9 ? wave.power : undefined
  }
  nights.forEach((night, i) => {
    const last = nights[i - 1]
    if (!last) return
    for (const part of ["moon", "open", "active"] as const) expect(Math.abs(night[part] - last[part])).toBeLessThan(.01)
    for (const { start } of last.pulses) {
      const was = strength(last, start), is = strength(night, start)
      if (was === undefined || night.at - start >= 4.9) continue
      // No wave may be cut short.
      expect(is).toBeDefined()
      expect(Math.abs(is! - was)).toBeLessThan(.04)
    }
  })
  const starts = [...new Set(nights.flatMap(night => night.pulses.map(pulse => pulse.start)))].sort((a, b) => a - b)
  starts.forEach((start, i) => { if (i) expect(start - starts[i - 1]!).toBeGreaterThan(.9) })
})
