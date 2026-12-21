import { readFileSync } from "node:fs"
import { MeshoptDecoder } from "meshoptimizer"
import { Box3, Mesh, Vector3 } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { expect, it } from "vitest"
import { HIGHEST_NOTE, LOWEST_NOTE, isSharp } from "../src/engine/keymap"
import { mechanism } from "../src/graphics/grand.mjs"

const file = (name: string) => readFileSync(new URL("../public/piano/" + name, import.meta.url))

it.each(["low", "medium", "high"])("%s loads only the bench from the seat mesh", quality => {
  const model = JSON.parse(file(quality + ".gltf").toString())
  expect(model.buffers[0].uri).toBe("bench.bin")
  const buffer = file(model.buffers[0].uri)
  expect(buffer.length).toBe(model.buffers[0].byteLength)
  expect(file(model.images[0].uri).length).toBeGreaterThan(0)
  const primitive = model.meshes[0].primitives[0]
  const position = model.accessors[primitive.attributes.POSITION]
  const indices = model.accessors[primitive.indices]
  const start = model.bufferViews[indices.bufferView].byteOffset
  const stride = model.bufferViews[position.bufferView].byteStride
  const bounds = new Box3()
  const point = new Vector3()
  for (let i = 0; i < indices.count; i++) {
    const offset = buffer.readUInt16LE(start + 2 * i) * stride + position.byteOffset
    bounds.expandByPoint(point.set(buffer.readFloatLE(offset), buffer.readFloatLE(offset + 4), buffer.readFloatLE(offset + 8)))
  }
  expect(bounds.min.z).toBeGreaterThan(.35)
  expect(bounds.max.y).toBeCloseTo(.442, 2)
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
  expect(bounds.get(pedal)!.max.y).toBeLessThan(.1)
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
