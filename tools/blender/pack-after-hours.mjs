// Compresses the After Hours GLBs and the piano bench in place with meshopt. Run after a generator here exports one.
// The generators already write their textures as WebP, which gltfpack carries over unchanged.
// Positions and texture coordinates stay floating point, because the window's hems are read on the
// CPU and the room's shaders sample the maps directly. Named nodes, materials and their extras stay
// too, since the finishes are chosen by them. Files that are already packed are skipped.
import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { pack } from "gltfpack"

const dir = new URL("../../public/after-hours/", import.meta.url)
const bench = new URL("../../public/piano/bench.glb", import.meta.url)
const args = ["-i", "input.glb", "-o", "output.glb", "-cc", "-vpf", "-vp", "20", "-vtf", "-vn", "16", "-vc", "16", "-kn", "-km", "-ke", "-kv"]
for (const file of [...readdirSync(dir).filter(name => name.endsWith(".glb")).map(name => new URL(name, dir)), bench]) {
  const name = file.pathname.split("/").at(-1), source = readFileSync(file)
  const gltf = JSON.parse(source.toString("utf8", 20, 20 + source.readUInt32LE(12)))
  if (gltf.extensionsUsed?.includes("EXT_meshopt_compression")) continue
  if (gltf.images?.some(image => image.mimeType !== "image/webp")) throw Error(`${name} has a texture that is not WebP`)
  let packed
  // The bench has no maps, and its normals need no more than 10 bits.
  await pack(file === bench ? args.with(args.indexOf("-vn") + 1, "10") : args, { read: () => source, write: (_, bytes) => { packed = bytes } })
  writeFileSync(file, packed)
  console.log(`${name}: ${(source.length / 1048576).toFixed(2)} -> ${(packed.length / 1048576).toFixed(2)} MB`)
}
