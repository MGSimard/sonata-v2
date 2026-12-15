import { readFileSync } from "node:fs"
import { Box3, Vector3 } from "three"
import { expect, it } from "vitest"
import { HIGHEST_NOTE, LOWEST_NOTE, isSharp } from "../src/engine/keymap"

// Exercise the distributed files without the ignored source model. Only indexed
// vertices count, since Low draws a subset of the same buffer.
it.each(["low", "medium", "high"])("%s draws every key in pitch order and moves the right pedal", quality => {
  const file = (name: string) => readFileSync(new URL("../public/piano/" + name, import.meta.url))
  const model = JSON.parse(file(quality + ".gltf").toString())
  const buffer = file(model.buffers[0].uri)
  expect(buffer.length).toBe(model.buffers[0].byteLength)
  expect(file(model.images[0].uri).length).toBeGreaterThan(0)
  const primitive = model.meshes[0].primitives[0]
  const position = model.accessors[primitive.attributes.POSITION]
  const controls = model.accessors[primitive.attributes._SURFACE]
  const indices = model.accessors[primitive.indices]
  const start = model.bufferViews[indices.bufferView].byteOffset
  const stride = model.bufferViews[position.bufferView].byteStride
  const bounds = new Map<number, Box3>()
  const point = new Vector3()
  for (let i = 0; i < indices.count; i++) {
    const vertex = buffer.readUInt16LE(start + 2 * i) * stride
    const id = buffer.readUInt8(vertex + controls.byteOffset)
    if (!id) continue
    const offset = vertex + position.byteOffset
    point.set(buffer.readFloatLE(offset), buffer.readFloatLE(offset + 4), buffer.readFloatLE(offset + 8))
    if (!bounds.has(id)) bounds.set(id, new Box3())
    bounds.get(id)!.expandByPoint(point)
  }

  const notes = HIGHEST_NOTE - LOWEST_NOTE + 1
  expect(bounds.size).toBe(notes + 1)
  let previous = -Infinity
  for (let i = 0; i < notes; i++) {
    const key = bounds.get(i + 1)!
    const center = key.getCenter(point).x
    expect(center).toBeGreaterThan(previous)
    previous = center
    // A sharp sits higher and stops short of the front. A natural needs both halves.
    const sharp = isSharp(LOWEST_NOTE + i)
    expect(key.max.y > .77).toBe(sharp)
    expect(key.max.z - key.min.z).toBeCloseTo(sharp ? .099 : .157, 2)
  }
  const pedal = bounds.get(notes + 1)!
  expect(pedal.min.x).toBeGreaterThan(0)
  expect(pedal.max.y).toBeLessThan(.1)
})
