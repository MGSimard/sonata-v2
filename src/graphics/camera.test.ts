import { expect, it } from "vitest"
import { START_CAMERA, enterFirstPerson, firstPersonView, look, orbit, orbitView, zoom } from "./camera"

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

it("keeps the camera above the water and within reach", () => {
  expect(orbitView(orbit(START_CAMERA, 0, -9999)).eye[1]).toBeGreaterThan(0.7)
  expect(zoomTimes(100, 1.2).distance).toBe(18)
})

it("turns the head in first person, no further than a neck allows", () => {
  const seated = enterFirstPerson(START_CAMERA)
  const { eye } = firstPersonView(seated)
  const upRight = look(seated, 100, -300)
  const view = firstPersonView(upRight)
  expect(view.eye).toEqual(eye)
  expect(view.target[0]).toBeGreaterThan(eye[0])
  expect(view.target[1]).toBeGreaterThan(eye[1])

  const furthest = look(seated, 99999, -99999)
  expect(furthest.lookYaw).toBeLessThan(Math.PI / 2)
  expect(furthest.lookPitch).toBeLessThan(Math.PI / 2)
  expect(look(seated, -99999, 99999).lookPitch).toBeGreaterThan(-Math.PI / 2)
})

it("looks at the keys again each time the player sits down", () => {
  const seated = enterFirstPerson(START_CAMERA)
  expect(enterFirstPerson(look(seated, 200, 200))).toEqual(seated)
})

it("tilts up to the sky overhead, but never past it", () => {
  const overhead = orbit(START_CAMERA, 0, -9999)
  expect(overhead.pitch).toBeLessThan(-1.4)
  expect(overhead.pitch).toBeGreaterThan(-Math.PI / 2)
  expect(orbit(overhead, 0, 500).pitch).toBeGreaterThan(0)
})
