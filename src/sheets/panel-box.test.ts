import { expect, it } from "vitest"
import { dockedBox, firstBox, fitBox } from "./panel-box"

const area = { width: 1600, height: 700 }

it("opens on the right, inside the area", () => {
  const box = firstBox(area)
  expect(box.x).toBeGreaterThan(area.width / 2)
  expect(fitBox(box, area)).toEqual(box)
})

it("leaves a box that fits alone and brings back one that doesn't", () => {
  const box = { x: 40, y: 30, width: 500, height: 400 }
  expect(fitBox(box, area)).toEqual(box)
  expect(fitBox({ ...box, x: 1500, y: -50 }, area)).toEqual({ ...box, x: 1100, y: 0 })
  expect(fitBox(box, { width: 400, height: 150 })).toEqual({ x: 0, y: 0, width: 400, height: 150 })
})

it("docks across the bottom", () => {
  expect(dockedBox(200, { width: 390, height: 500 })).toEqual({ x: 0, y: 300, width: 390, height: 200 })
  expect(dockedBox(900, { width: 390, height: 500 })).toEqual({ x: 0, y: 0, width: 390, height: 500 })
})
