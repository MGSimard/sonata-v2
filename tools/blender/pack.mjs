// Keep the editable Blender export intact. Only the eight roots and the
// material names have runtime meaning. Unnamed children can be batched.
import { readFileSync, writeFileSync } from "node:fs"
import { pack } from "gltfpack"

const dir = new URL("../../assets/winter-clearing/trees/blender/",import.meta.url)
const mid = process.argv.includes("--mid")
const source = readFileSync(new URL("Spruce.glb",dir))
const jsonLength = source.readUInt32LE(12)
const gltf = JSON.parse(source.toString("utf8",20,20+jsonLength))
const roots = gltf.scenes[gltf.scene].nodes.map(i=>gltf.nodes[i].name)
if (roots.length !== 8 || roots.some(name=>!/^Spruce_[A-H]$/.test(name))) throw Error("Expected the full spruce family")
// Group neighbouring whorls so the camera can still cull hidden parts of a crown.
for (const index of gltf.scenes[gltf.scene].nodes) {
  const root = gltf.nodes[index]
  const bands = new Map()
  for (const child of root.children) {
    const node = gltf.nodes[child]
    const tier = node.name.match(/^[A-H]_(\d+)_/)
    const band = tier && !mid ? Math.ceil(Number(tier[1])/3) : 0
    if (!bands.has(band)) bands.set(band,[])
    bands.get(band).push(child)
    delete node.name
  }
  root.children = Array.from(bands, ([band,children]) =>
    gltf.nodes.push({ name:root.name+"_"+band, children }) - 1)
}
const lod = process.argv.includes("--lod")
// The app's two levels share the needle textures that atlas.py writes next to them.
if (mid || lod) gltf.images = gltf.images.map(({ name }) => ({ name, uri: { "Spruce-N": "spruce-needles-normal.webp", "Spruce-AO": "spruce-needles-shade.webp", "Spruce-BC": "spruce-needles-colour.webp" }[name] }))
const json = JSON.stringify(gltf)
if (Buffer.byteLength(json)>jsonLength) throw Error("Spruce hierarchy exceeds GLB header")
source.fill(32,20,20+jsonLength)
source.write(json,20,jsonLength,"utf8")

// Float positions keep the shader's procedural bark and snow in tree space.
// The approved asset locks open edges. Both trial LODs let the simplifier
// adjust vertices with a bounded error, keeping the same named materials.
const simplify = mid ? ["-si", "0.025", "-se", "0.010", "-sp", "-sv"]
  : lod ? ["-si", "0.12", "-se", "0.004", "-sp", "-sv"]
  : ["-si", "0.2", "-se", "0.00022", "-slb"]
const args = [
  "-i", "input.glb", "-o", "output.glb", "-kn", "-km",
  "-vpf", ...(mid || lod ? ["-vp", "14", "-vn", "8", "-vt", "12", "-cz", "-tr"] : ["-vp", "19", "-vn", "14", "-vt", "16", "-cc"]),
  "-ce", "ext", ...simplify, "-v",
]
// gltfpack cannot read the linked textures, so it takes the needles for opaque. Copy their cut-out back.
function cutOut(bytes, doc) {
  for (const material of doc.materials) {
    const { alphaMode, alphaCutoff } = gltf.materials.find(({ name }) => name === material.name)
    Object.assign(material, { alphaMode, alphaCutoff })
  }
  const text = Buffer.from(JSON.stringify(doc)), chunk = Buffer.alloc(Math.ceil(text.length / 4) * 4, 32)
  text.copy(chunk)
  const head = Buffer.from(bytes.subarray(0, 20)), rest = bytes.subarray(20 + head.readUInt32LE(12))
  head.writeUInt32LE(20 + chunk.length + rest.length, 8)
  head.writeUInt32LE(chunk.length, 12)
  return Buffer.concat([head, chunk, rest])
}
const log = await pack(args,{
  read() { return source },
  write(_, bytes) {
    const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+new DataView(bytes.buffer,bytes.byteOffset).getUint32(12,true))))
    if (!roots.every(name=>doc.nodes.some(n=>n.name===name))) throw Error("Missing spruce root")
    writeFileSync(mid || lod ? new URL(`../../public/winter/spruce-${mid ? "mid" : "near"}.glb`,import.meta.url) : new URL("Spruce-runtime.glb",dir),mid || lod ? cutOut(bytes,doc) : bytes)
  },
})
console.log(log)
