// Pack the single primitive produced by export-rebuild.py -- --game-ready.
// Keep positions and the shader's motion/finish tags at their original precision.
import { readFileSync, writeFileSync } from "node:fs"
import { MeshoptEncoder as encoder } from "meshoptimizer"

const source = readFileSync("assets/open-grand/game-ready.glb")
const headerLength = source.readUInt32LE(12)
const doc = JSON.parse(source.subarray(20, 20 + headerLength))
const primitive = doc.meshes[0].primitives[0]
const { POSITION, NORMAL, COLOR_0, _SURFACE } = primitive.attributes
function stream(index, Type, shape) {
  const a = doc.accessors[index], v = doc.bufferViews[a.bufferView]
  if (a.type !== shape || a.componentType !== (Type === Float32Array ? 5126 : 5125) ||
      v.byteStride || v.buffer !== 0 || a.byteOffset || v.extensions) throw Error("Unexpected Open Grand layout")
  return new Type(source.buffer, source.byteOffset + 28 + headerLength + v.byteOffset, v.byteLength / 4)
}
const p = stream(POSITION, Float32Array, "VEC3"), n = stream(NORMAL, Float32Array, "VEC3")
const color = stream(COLOR_0, Float32Array, "VEC4"), surface = stream(_SURFACE, Float32Array, "VEC4")
const indices = stream(primitive.indices, Uint32Array, "SCALAR")
const count = p.length / 3
const ids = new Uint16Array(count * 2), tag = new Float32Array(count)
// glTF requires four-byte alignment for each normal.
const normals = new Int16Array(count * 4), positions = new Float32Array(p.length)
const materials = new Map(), extras = doc.nodes[0].extras
await encoder.ready
const [order, used] = encoder.reorderMesh(indices, true, true)
if (used !== count) throw Error("Unexpected unused vertices")
for (let i = 0; i < count; i++) {
  const dst = order[i], j = i * 4
  for (let axis = 0; axis < 3; axis++) {
    positions[3 * dst + axis] = p[3 * i + axis]
    normals[4 * dst + axis] = Math.round(32767 * n[3 * i + axis])
  }
  const key = [color[j], color[j+1], color[j+2], surface[j+1], surface[j+2]].join(",")
  if (!materials.has(key)) materials.set(key, materials.size)
  const part = surface[j]
  if (color[j+3] !== 1 || !Number.isInteger(part) || part < 0 || part >= extras.parts.length || part > 65535)
    throw Error("Invalid piano material or pose")
  ids[2 * dst] = part
  ids[2 * dst + 1] = materials.get(key)
  tag[dst] = surface[j+3]
}
if (materials.size > 2048) throw Error("Palette exceeds minimum WebGL2 texture height")
extras.palette = Array.from(materials.keys(), key => key.split(",").map(Number))

const ext = "EXT_meshopt_compression"
doc.extensionsRequired = doc.extensionsUsed = [ext, "KHR_mesh_quantization"]
const bounds = doc.accessors[POSITION]
doc.accessors = []
doc.bufferViews = []
const chunks = []
let packed = 0, decoded = 0
function encode(data, type, componentType, options = {}) {
  const triangles = type === "SCALAR" && componentType === 5125
  const size = triangles ? data.length : count, stride = data.byteLength / size
  const mode = triangles ? "TRIANGLES" : "ATTRIBUTES"
  const raw = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  const bytes = encoder.encodeGltfBuffer(raw, size, stride, mode, 0)
  const compression = { buffer: 0, byteOffset: packed, byteLength: bytes.length, byteStride: stride, count: size, mode }
  const bufferView = doc.bufferViews.length
  const view = { buffer: 1, byteOffset: decoded, byteLength: data.byteLength, extensions: { [ext]: compression } }
  if (type === "VEC3" && stride === 8) view.byteStride = stride
  doc.bufferViews.push(view)
  doc.accessors.push({ bufferView, componentType, count: size, type, ...options })
  const padding = Buffer.alloc((4 - bytes.length % 4) % 4)
  chunks.push(bytes, padding)
  packed += bytes.length + padding.length
  decoded += data.byteLength
  return bufferView
}
primitive.attributes = {
  POSITION: encode(positions, "VEC3", 5126, { min: bounds.min, max: bounds.max }),
  NORMAL: encode(normals, "VEC3", 5122, { normalized: true }),
  _IDS: encode(ids, "VEC2", 5123),
  _TAG: encode(tag, "SCALAR", 5126),
}
primitive.indices = encode(indices, "SCALAR", 5125)
doc.buffers = [{ byteLength: packed }, { byteLength: decoded, extensions: { [ext]: { fallback: true } } }]
const json = JSON.stringify(doc)
const header = Buffer.from(json + " ".repeat((4 - Buffer.byteLength(json) % 4) % 4))
const words = (...values) => Buffer.from(new Uint32Array(values).buffer)
const glb = Buffer.concat([words(0x46546c67, 2, 28 + header.length + packed, header.length, 0x4e4f534a),
  header, words(packed, 0x004e4942), ...chunks])
writeFileSync("public/piano/grand.glb", glb)
console.log({ bytes: glb.length, decoded, materials: materials.size, parts: extras.parts.length })
