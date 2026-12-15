import { expect, it } from "vitest"
import { START_CAMERA, orbit, zoom } from "./camera"

const zoomTimes = (times: number, factor: number) => {
  let camera = START_CAMERA
  for (let i = 0; i < times; i++) camera = zoom(camera, factor)
  return camera
}

it("enters first person by zooming all the way in, and leaves by zooming out", () => {
  const inside = zoomTimes(30, 0.9)
  expect(inside.firstPerson).toBe(true)
  const outside = zoom(inside, 1.1)
  expect(outside.firstPerson).toBe(false)
  expect(zoom(outside, 0.95).firstPerson).toBe(false)
})

it("keeps the camera above the floor and within reach", () => {
  expect(orbit(START_CAMERA, 0, -9999).pitch).toBeGreaterThan(0)
  expect(zoomTimes(100, 1.2).distance).toBe(18)
})

it("holds still in first person", () => {
  const inside = zoomTimes(30, 0.9)
  expect(orbit(inside, 50, 50)).toEqual(inside)
})

it("allows looking overhead only in Infinite Horizon", () => {
  const overhead = orbit(START_CAMERA, 0, -9999, true)
  expect(overhead.pitch).toBeLessThan(-1.4)
  expect(overhead.pitch).toBeGreaterThan(-Math.PI / 2)
  expect(orbit(overhead, 0, 500, true).pitch).toBeGreaterThan(0)
})
