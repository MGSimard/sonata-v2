import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { HIGHEST_NOTE, LOWEST_NOTE, isSharp } from "../src/engine/keymap"
import { legCut, mechanism, trapPart, trapParts } from "../src/graphics/grand.mjs"
import { parse } from "../src/render/world"

const file = (name: string) => readFileSync(new URL("../public/piano/" + name, import.meta.url))

it("carries every piece the bench's mechanism moves", () => {
  const source = file("bench.glb")
  const model = JSON.parse(source.toString("utf8", 20, 20 + source.readUInt32LE(12)))
  const names = model.scenes[0].nodes.map((i: number) => model.nodes[i].name).sort()
  expect(names).toEqual(["ArmLeftLower", "ArmLeftUpper", "ArmRightLower", "ArmRightUpper", "Base", "NutLeft", "NutRight", "Screw", "Seat"])
  expect(model.images).toBeUndefined()
})

it("draws all 88 keys in pitch order and drives the right pedal", async () => {
  const { json, read } = await parse(new Uint8Array(file("grand.glb")).buffer)
  const { parts } = json.nodes[0]!.extras!, { attributes, indices } = json.meshes[0]!.primitives[0]!
  const position = read(attributes.POSITION!), ids = read(attributes._IDS!), tag = read(attributes._TAG!)
  const bounds = new Map<number, { low: number[]; high: number[] }>()
  const pedal = parts.indexOf("Pedal 1")
  const controls = parts.map(name => name === "Pedal 1" || name.startsWith("Key "))
  let pedalTagged = true
  for (const vertex of read(indices)) {
    const point = position.subarray(vertex * 3, vertex * 3 + 3), id = ids[vertex * 2]!
    // The visual string cutoff assumes float32 heights in [0.5, 1).
    if (tag[vertex]! >= 10 && (point[1]! <= .5 || point[1]! >= 1)) throw Error("Check the string displacement cutoff")
    if (!controls[id]) continue
    if (id === pedal && tag[vertex] !== -386) pedalTagged = false
    if (!bounds.has(id)) bounds.set(id, { low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] })
    const { low, high } = bounds.get(id)!
    point.forEach((v, k) => { low[k] = Math.min(low[k]!, v); high[k] = Math.max(high[k]!, v) })
  }

  // Native axes run toward the tail, up and toward the treble.
  expect(bounds.size).toBe(HIGHEST_NOTE - LOWEST_NOTE + 2)
  let previous = -Infinity
  for (let midi = LOWEST_NOTE; midi <= HIGHEST_NOTE; midi++) {
    const id = parts.findIndex(name => name.startsWith("Key " + String(midi).padStart(3, "0") + " "))
    const [[front, , bass], [back, top, treble]] = [bounds.get(id)!.low, bounds.get(id)!.high] as [[number, number, number], [number, number, number]]
    const center = (bass + treble) / 2
    expect(center).toBeGreaterThan(previous)
    previous = center
    expect(top > .755).toBe(isSharp(midi))
    expect(back - front).toBeCloseTo(isSharp(midi) ? .102 : .167, 2)
  }
  expect(bounds.get(pedal)!.low[2]).toBeGreaterThan(0)
  expect(bounds.get(pedal)!.high[1]! - legCut).toBeLessThan(.1)
  expect(pedalTagged).toBe(true)
  const presses = new Float32Array(266)
  const all = [...parts, ...trapParts], pressed = all.indexOf(trapPart(-386)!) * 16
  const action = mechanism(all, presses)
  action.update(1)
  expect(action.update(1.01)).toBe(false)
  const resting = action.pose.slice()
  presses.set([1, 1], 264)
  expect(action.update(1.1)).toBe(true)
  expect(action.pose[pressed + 1]).toBeGreaterThan(resting[pressed + 1]!)
  expect(action.update(1.2)).toBe(false)
  presses.set([1.2, Infinity, 80], 39 * 3)
  expect(action.update(1.23)).toBe(true)
  presses[39 * 3 + 1] = 1.4
  presses.set([0, 1.4], 264)
  action.update(8)
  expect(action.update(9)).toBe(false)
  presses.set([9, Infinity, 80], 39 * 3)
  expect(action.update(9.03)).toBe(true)
})
