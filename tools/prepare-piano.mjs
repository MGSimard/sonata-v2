// node tools/prepare-piano.mjs [path to tevy v1 lod0.glb]  (requires ffmpeg)
// https://tevy.dev/models/grand-piano/v1/lod0.glb
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"

const source = readFileSync(process.argv[2] ?? "assets/piano/tevy.glb")
// The part selection and measurements below are specific to this revision.
assert.equal(createHash("sha256").update(source).digest("hex"), "14479cdfa6cfddb5c8e8e97e81c84d52728e207c43dc6323e83aa5643909bf91")
const end = 20 + source.readUInt32LE(12)
const model = JSON.parse(source.toString("utf8", 20, end))
const bin = source.subarray(end + 8)
const out = "public/piano"
mkdirSync(out, { recursive: true })

// Decode with Three's bundled codecs here, so the worker needs neither decoder.
const require = createRequire(import.meta.url)
const basis = require.resolve("three/addons/libs/basis/basis_transcoder.js")
// The upstream script is a classic worker script with no ES module exports.
const init = new Function("require", "__dirname", readFileSync(basis, "utf8") + "\nreturn BASIS")
const codec = await init(require, process.cwd())({ wasmBinary: readFileSync(basis.replace(/\.js$/, ".wasm")) })
codec.initializeBasis()
function texture(name) {
  const image = model.images.find(image => image.name === name)
  const { byteOffset, byteLength } = model.bufferViews[image.bufferView]
  const file = new codec.KTX2File(new Uint8Array(bin.buffer, bin.byteOffset + byteOffset, byteLength))
  const rgba = new Uint8Array(2048 * 2048 * 4)
  assert(file.startTranscoding() && file.transcodeImage(rgba, 0, 0, 0, 13, 0, -1, -1)) // RGBA32
  file.close()
  file.delete()
  return rgba
}
const color = texture("grand_piano_color")
const orm = texture("grand_piano_orm")
await MeshoptDecoder.ready
const decoded = model.bufferViews.map(view => {
  const ext = view.extensions?.EXT_meshopt_compression
  if (!ext) return
  const bytes = Buffer.alloc(view.byteLength)
  MeshoptDecoder.decodeGltfBuffer(bytes, ext.count, ext.byteStride,
    bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength), ext.mode, ext.filter)
  return bytes
})

function attribute(index, Type) {
  const a = model.accessors[index]
  const view = decoded[a.bufferView]
  return new Type(view.buffer, view.byteOffset + a.byteOffset, (view.length - a.byteOffset) / Type.BYTES_PER_ELEMENT)
}

// Weld positions only for finding connected parts. Keep the original UV and normal seams.
function partsOf(vertices, indices) {
  const roots = new Map()
  function root(key) {
    const parent = roots.get(key)
    if (parent === undefined || parent === key) return key
    const r = root(parent)
    roots.set(key, r)
    return r
  }
  const keys = vertices.map(v => v.xyz.join(","))
  for (let i = 0; i < indices.length; i += 3) {
    const first = root(keys[indices[i]])
    for (const index of [indices[i + 1], indices[i + 2]]) roots.set(root(keys[index]), first)
  }
  const parts = new Map()
  for (const [i, vertex] of vertices.entries()) {
    const id = root(keys[i])
    if (!parts.has(id)) parts.set(id, { vertices: [], triangles: [], control: 0 })
    vertex.part = parts.get(id)
    vertex.part.vertices.push(vertex)
  }
  for (let i = 0; i < indices.length; i += 3) {
    vertices[indices[i]].part.triangles.push(indices[i], indices[i + 1], indices[i + 2])
  }
  for (const part of parts.values()) {
    const values = axis => part.vertices.map(v => v.xyz[axis])
    const xs = values(0)
    part.x = (Math.min(...xs) + Math.max(...xs)) / 2
    part.bottom = Math.min(...values(1))
    part.top = Math.max(...values(1))
    part.front = Math.max(...values(2))
    part.back = Math.min(...values(2))
  }
  return [...parts.values()]
}

// Assign controls 1..88 in pitch order and 89 to the two pieces of the damper pedal.
function identify(parts) {
  const keys = parts.filter(p => p.bottom > .69 && p.top < .74 && p.back > .9)
  const byX = (a, b) => a.x - b.x
  const fronts = keys.filter(p => p.front > 1).sort(byX)
  const backs = keys.filter(p => p.front < 1 && p.top < .73).sort(byX)
  const sharps = keys.filter(p => p.top > .73)
  assert.deepEqual([fronts.length, backs.length, sharps.length], [52, 52, 36])
  const ordered = [...fronts, ...sharps].sort(byX)
  ordered.forEach((part, i) => {
    assert.equal(sharps.includes(part), [1, 3, 6, 8, 10].includes((21 + i) % 12))
    part.control = i + 1
  })
  backs.forEach((part, i) => {
    assert(Math.abs(part.x - fronts[i].x) < .01)
    part.control = fronts[i].control
    // Close the source's 1 mm slit across the white key tops.
    for (const v of part.vertices) if (v.xyz[2] > .99) v.xyz[2] = fronts[i].back
  })
  // Leave space under and in front of the moving key fronts at full travel.
  const bed = parts.find(p => Math.abs(p.front - 1.060) < .0001 && p.top < .7)
  const lip = parts.find(p => p.front > 1.065)
  for (const v of bed.vertices) if (v.xyz[1] > .67) v.xyz[1] -= .009
  for (const v of lip.vertices) v.xyz[2] += .006
  const pedal = parts.filter(p => p.top < .09 && p.x > .05 && p.x < .09 && p.front > .8)
  assert.equal(pedal.length, 2)
  for (const part of pedal) part.control = 89
  const stand = parts.filter(p => p.bottom > 1)
  assert.equal(stand.length, 4)
  for (const part of stand) part.omit = true
  // Keep one string per group of three on Low. Additional strings go last in the shared index buffer.
  const strings = parts.filter(p => p.bottom > .855 && p.top < .88 && p.front - p.back > .2).sort(byX)
  assert(strings.length > 200)
  strings.forEach((part, i) => part.detail = i % 3 !== 0)
}

const vertices = []
const indices = []
const detail = []
for (const node of model.nodes.filter(node => node.mesh !== undefined)) {
  const parent = model.nodes.find(p => p.children?.includes(model.nodes.indexOf(node)))
  const bench = parent.name === "bench"
  for (const { attributes, indices: index, material } of model.meshes[node.mesh].primitives) {
    const pos = attribute(attributes.POSITION, Int16Array)
    const normals = attribute(attributes.NORMAL, Int8Array)
    const uv = attribute(attributes.TEXCOORD_0, Uint16Array)
    const local = Array.from({ length: model.accessors[attributes.POSITION].count }, (_, i) => {
      const xyz = [0, 1, 2].map(j =>
        pos[i * 4 + j] / 32767 * node.scale[j] + node.translation[j] + (parent.translation?.[j] ?? 0))
      const normal = normals.slice(i * 4, i * 4 + 3)
      const u = uv[i * 2], v = uv[i * 2 + 1]
      const texel = ((v >> 5) * 2048 + (u >> 5)) * 4
      return { xyz, normal, u, v, roughness: orm[texel + 1], metal: orm[texel + 2] }
    })
    const parts = partsOf(local, attribute(index, Uint16Array).subarray(0, model.accessors[index].count))
    if (node.name === "grand-piano_body" && material === 0) identify(parts)
    for (const part of parts) {
      if (part.omit) continue
      // Isolate the recessed parts so their shadow never darkens the outside of the rim.
      const interior = node.name === "grand-piano_body" && part.bottom >= .799 && part.top < .93
      part.finish = interior ? 2 : node.name === "key_cover_mesh" ? 3 : material
      for (const vertex of part.vertices) {
        const [x, y, z] = vertex.xyz
        // Preserve the approved hand and seat heights, key front and ankle clearance.
        vertex.xyz = bench ? [x, Math.max(0, y * .442 / .524), z - .88] : [x * 1.06, y * 1.06, (z - 1.05) * 1.06 + .17]
        vertex.index = vertices.push(vertex) - 1
      }
      for (const i of part.triangles) (part.detail ? detail : indices).push(local[i].index)
    }
  }
}

// One draw, one atlas. Bake material parameters into the vertices, keeping full texture detail for colour.
assert(vertices.length < 65536)
const stride = 24
const bytes = Buffer.alloc(vertices.length * stride)
for (const [i, v] of vertices.entries()) {
  const offset = i * stride
  v.xyz.forEach((x, axis) => bytes.writeFloatLE(x, offset + axis * 4))
  bytes.set(v.normal, offset + 12)
  bytes.writeUInt16LE(v.u, offset + 16)
  bytes.writeUInt16LE(v.v, offset + 18)
  bytes.set([v.part.control, v.roughness, v.metal, v.part.finish], offset + 20)
}
const triangles = Buffer.from(Uint16Array.from([...indices, ...detail]).buffer)
const buffer = Buffer.concat([bytes, triangles])
writeFileSync(out + "/piano.bin", buffer)
const field = (type, componentType, byteOffset, normalized = false) =>
  ({ bufferView: 0, count: vertices.length, type, componentType, byteOffset, normalized })
const bounds = fn => [0, 1, 2].map(axis => Math.fround(fn(...vertices.map(v => v.xyz[axis]))))
const credit = "Grand Piano v1 by tevy (https://tevy.dev/models/grand-piano), CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/)."
const changes = "Removed music stand, fitted piano and bench, batched geometry, simplified textures and materials, animated keys and sustain pedal."
writeFileSync(out + "/CREDITS.txt", credit + "\n" + changes + "\n")
for (const [quality, size] of Object.entries({ low: 512, medium: 1024, high: 2048 })) {
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", "2048x2048",
    "-i", "-", "-vf", "scale=" + size + ":" + size + ":flags=lanczos", "-frames:v", "1", "-q:v", "2",
    "-pix_fmt", "yuvj444p", out + "/" + quality + ".jpg"], { input: color })
  const gltf = {
    asset: { version: "2.0", generator: "Sonata", copyright: credit, extras: { changes } },
    extensionsUsed: ["KHR_mesh_quantization"], extensionsRequired: ["KHR_mesh_quantization"],
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, _SURFACE: 3 }, indices: 4, material: 0 }] }],
    buffers: [{ uri: "piano.bin", byteLength: buffer.length }],
    bufferViews: [
      { buffer: 0, byteLength: bytes.length, byteStride: stride, target: 34962 },
      { buffer: 0, byteOffset: bytes.length, byteLength: triangles.length, target: 34963 },
    ],
    accessors: [
      { ...field("VEC3", 5126, 0), min: bounds(Math.min), max: bounds(Math.max) },
      field("VEC3", 5120, 12, true), field("VEC2", 5123, 16, true), field("VEC4", 5121, 20),
      { bufferView: 1, type: "SCALAR", componentType: 5123, count: indices.length + (quality === "low" ? 0 : detail.length) },
    ],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [{ source: 0 }], images: [{ uri: quality + ".jpg" }],
  }
  writeFileSync(out + "/" + quality + ".gltf", JSON.stringify(gltf))
}
