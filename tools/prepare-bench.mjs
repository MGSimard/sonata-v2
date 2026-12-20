// node tools/prepare-bench.mjs [path to tevy v1 lod0.glb]  (requires ffmpeg)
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

const vertices = []
const indices = []
for (const node of model.nodes.filter(node => node.mesh !== undefined)) {
  const parent = model.nodes.find(p => p.children?.includes(model.nodes.indexOf(node)))
  if (parent.name !== "bench") continue
  for (const { attributes, indices: index, material } of model.meshes[node.mesh].primitives) {
    const pos = attribute(attributes.POSITION, Int16Array)
    const normals = attribute(attributes.NORMAL, Int8Array)
    const uv = attribute(attributes.TEXCOORD_0, Uint16Array)
    const start = vertices.length
    for (let i = 0; i < model.accessors[attributes.POSITION].count; i++) {
      const xyz = [0, 1, 2].map(j =>
        pos[i * 4 + j] / 32767 * node.scale[j] + node.translation[j] + (parent.translation?.[j] ?? 0))
      const normal = normals.slice(i * 4, i * 4 + 3)
      const u = uv[i * 2], v = uv[i * 2 + 1]
      const texel = ((v >> 5) * 2048 + (u >> 5)) * 4
      xyz[1] = Math.max(0, xyz[1] * .442 / .524)
      xyz[2] -= .88
      vertices.push({ xyz, normal, u, v, roughness: orm[texel + 1], metal: orm[texel + 2], material })
    }
    for (const i of attribute(index, Uint16Array).subarray(0, model.accessors[index].count)) indices.push(start + i)
  }
}

assert(vertices.length > 0 && vertices.length < 65536)
// Keep only the atlas area around the bench triangles, with room for filtering.
const atlas = Buffer.alloc(color.length)
for (let i = 0; i < indices.length; i += 3) {
  const tri = indices.slice(i, i + 3).map(j => vertices[j])
  const u = tri.map(v => v.u >> 5), v = tri.map(v => v.v >> 5)
  const left = Math.max(0, Math.min(...u) - 12), right = Math.min(2048, Math.max(...u) + 13)
  for (let y = Math.max(0, Math.min(...v) - 12); y < Math.min(2048, Math.max(...v) + 13); y++) {
    const start = (y * 2048 + left) * 4
    atlas.set(color.subarray(start, start + (right - left) * 4), start)
  }
}
const stride = 24
const bytes = Buffer.alloc(vertices.length * stride)
for (const [i, v] of vertices.entries()) {
  const offset = i * stride
  v.xyz.forEach((x, axis) => bytes.writeFloatLE(x, offset + axis * 4))
  bytes.set(v.normal, offset + 12)
  bytes.writeUInt16LE(v.u, offset + 16)
  bytes.writeUInt16LE(v.v, offset + 18)
  bytes.set([0, v.roughness, v.metal, v.material], offset + 20)
}
const triangles = Buffer.from(Uint16Array.from(indices).buffer)
const buffer = Buffer.concat([bytes, triangles])
writeFileSync(out + "/bench.bin", buffer)
const field = (type, componentType, byteOffset, normalized = false) =>
  ({ bufferView: 0, count: vertices.length, type, componentType, byteOffset, normalized })
const bounds = fn => [0, 1, 2].map(axis => Math.fround(fn(...vertices.map(v => v.xyz[axis]))))
const credit = "Grand Piano v1 by tevy (https://tevy.dev/models/grand-piano), CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/)."
const changes = "Extracted the bench, fitted it to the player and simplified its materials."
for (const [quality, size] of Object.entries({ low: 512, medium: 1024, high: 2048 })) {
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", "2048x2048",
    "-i", "-", "-vf", "scale=" + size + ":" + size + ":flags=lanczos", "-frames:v", "1", "-q:v", "2",
    "-pix_fmt", "yuvj444p", out + "/" + quality + ".jpg"], { input: atlas })
  const gltf = {
    asset: { version: "2.0", generator: "Sonata", copyright: credit, extras: { changes } },
    extensionsUsed: ["KHR_mesh_quantization"], extensionsRequired: ["KHR_mesh_quantization"],
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, _SURFACE: 3 }, indices: 4, material: 0 }] }],
    buffers: [{ uri: "bench.bin", byteLength: buffer.length }],
    bufferViews: [
      { buffer: 0, byteLength: bytes.length, byteStride: stride, target: 34962 },
      { buffer: 0, byteOffset: bytes.length, byteLength: triangles.length, target: 34963 },
    ],
    accessors: [
      { ...field("VEC3", 5126, 0), min: bounds(Math.min), max: bounds(Math.max) },
      field("VEC3", 5120, 12, true), field("VEC2", 5123, 16, true), field("VEC4", 5121, 20),
      { bufferView: 1, type: "SCALAR", componentType: 5123, count: indices.length },
    ],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [{ source: 0 }], images: [{ uri: quality + ".jpg" }],
  }
  writeFileSync(out + "/" + quality + ".gltf", JSON.stringify(gltf))
}
