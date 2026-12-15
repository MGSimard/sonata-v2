// Run with node tools/prepare-mannequin.mjs from the repository root.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"

const source = readFileSync("assets/character/glb/1k.glb")
const end = 20 + source.readUInt32LE(12)
const model = JSON.parse(source.toString("utf8", 20, end))
const binary = source.subarray(end + 8)
const output = "public/mannequin"
mkdirSync(output, { recursive: true })

// The original pieces follow rigid pivots. No mesh references the exported skin.
delete model.skins
delete model.extensionsUsed
model.asset.generator = "Sonata"
model.asset.extras.changes = "Simplified geometry buffers and materials. Seated pose, lighting and animation in Sonata."
const { title, source: url, author, license, changes } = model.asset.extras
writeFileSync(output + "/CREDITS.txt", `This work is based on "${title}" (${url}) by ${author} licensed under ${license}.\n${changes}\n`)
const color = model.bufferViews[model.images[0].bufferView]
writeFileSync(output + "/wood.jpg", binary.subarray(color.byteOffset, color.byteOffset + color.byteLength))
model.images = [{ uri: "wood.jpg" }]
model.textures = [{ source: 0, sampler: 0 }]
model.materials = [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 } }]

// Keep only indices, positions, normals and UVs. Tangents served the discarded normal map.
const accessors = []
const views = new Map()
function keep(index) {
  const accessor = model.accessors[index]
  if (!views.has(accessor.bufferView)) views.set(accessor.bufferView, views.size)
  return accessors.push({ ...accessor, bufferView: views.get(accessor.bufferView) }) - 1
}
for (const mesh of model.meshes) {
  for (const part of mesh.primitives) {
    delete part.attributes.TANGENT
    for (const key of Object.keys(part.attributes)) part.attributes[key] = keep(part.attributes[key])
    part.indices = keep(part.indices)
  }
}
model.accessors = accessors
let offset = 0
const chunks = []
model.bufferViews = Array.from(views.keys(), index => {
  const view = model.bufferViews[index]
  const start = view.byteOffset ?? 0
  chunks.push(binary.subarray(start, start + view.byteLength))
  const byteOffset = offset
  offset += view.byteLength
  return { ...view, byteOffset }
})
model.buffers = [{ uri: "parts.bin", byteLength: offset }]
writeFileSync(output + "/parts.bin", Buffer.concat(chunks))
writeFileSync(output + "/manniquin.gltf", JSON.stringify(model))
