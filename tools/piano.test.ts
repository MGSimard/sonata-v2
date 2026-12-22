import { readFileSync } from "node:fs"
import { MeshoptDecoder } from "meshoptimizer"
import { Box3, Mesh, Vector3 } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { expect, it } from "vitest"
import { HIGHEST_NOTE, LOWEST_NOTE, isSharp } from "../src/engine/keymap"
import { legCut, mechanism } from "../src/graphics/grand.mjs"

const file = (name: string) => readFileSync(new URL("../public/piano/" + name, import.meta.url))

it("carries every piece the bench's mechanism moves", () => {
  const source = file("bench.glb")
  const model = JSON.parse(source.toString("utf8", 20, 20 + source.readUInt32LE(12)))
  const names = model.scenes[0].nodes.map((i: number) => model.nodes[i].name).sort()
  expect(names).toEqual(["ArmLeftLower", "ArmLeftUpper", "ArmRightLower", "ArmRightUpper", "Base", "NutLeft", "NutRight", "Screw", "Seat"])
  expect(model.images).toBeUndefined()
})

it("draws all 88 keys in pitch order and drives the right pedal", async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(new Uint8Array(file("grand.glb")).buffer, "")
  const piano = scene.children[0]
  if (!(piano instanceof Mesh)) throw Error("Missing Open Grand mesh")
  const parts: string[] = piano.userData.parts
  const { position, _ids, _tag } = piano.geometry.attributes
  const indices = piano.geometry.index!
  const bounds = new Map<number, Box3>()
  const pedal = parts.indexOf("Pedal 1")
  const point = new Vector3()
  const controls = parts.map(name => name === "Pedal 1" || name.startsWith("Key "))
  let pedalTagged = true
  for (let i = 0; i < indices.count; i++) {
    const vertex = indices.getX(i)
    if (_tag.getX(vertex) >= 10) {
      // The visual string cutoff assumes float32 heights in [0.5, 1).
      const height = position.getY(vertex)
      if (height <= .5 || height >= 1) throw Error("Check the string displacement cutoff")
    }
    const id = _ids.getX(vertex)
    if (!controls[id]) continue
    if (id === pedal && _tag.getX(vertex) !== -386) pedalTagged = false
    if (!bounds.has(id)) bounds.set(id, new Box3())
    bounds.get(id)!.expandByPoint(point.fromBufferAttribute(position, vertex))
  }

  // Native axes run toward the tail, up and toward the treble.
  expect(bounds.size).toBe(HIGHEST_NOTE - LOWEST_NOTE + 2)
  let previous = -Infinity
  for (let midi = LOWEST_NOTE; midi <= HIGHEST_NOTE; midi++) {
    const id = parts.findIndex(name => name.startsWith("Key " + String(midi).padStart(3, "0") + " "))
    const key = bounds.get(id)!
    const center = key.getCenter(point).z
    expect(center).toBeGreaterThan(previous)
    previous = center
    expect(key.max.y > .755).toBe(isSharp(midi))
    expect(key.max.x - key.min.x).toBeCloseTo(isSharp(midi) ? .102 : .167, 2)
  }
  expect(bounds.get(pedal)!.min.z).toBeGreaterThan(0)
  expect(bounds.get(pedal)!.max.y - legCut).toBeLessThan(.1)
  expect(pedalTagged).toBe(true)
  const presses = new Float32Array(266)
  const action = mechanism(parts, presses)
  action.update(1)
  expect(action.pedal.value).toBe(0)
  const resting = action.pose.version
  action.update(1.01)
  expect(action.pose.version).toBe(resting)
  presses.set([1, 1], 264)
  action.update(1.1)
  expect(action.pedal.value).toBe(1)
  expect(action.pose.version).toBeGreaterThan(resting)
  const sustained = action.pose.version
  action.update(1.2)
  expect(action.pose.version).toBe(sustained)
  presses.set([1.2, Infinity, 80], 39 * 3)
  action.update(1.23)
  expect(action.pose.version).toBeGreaterThan(sustained)
  presses[39 * 3 + 1] = 1.4
  presses.set([0, 1.4], 264)
  action.update(8)
  const released = action.pose.version
  action.update(9)
  expect(action.pose.version).toBe(released)
  presses.set([9, Infinity, 80], 39 * 3)
  action.update(9.03)
  expect(action.pose.version).toBeGreaterThan(released)
  action.pose.dispose()
})
