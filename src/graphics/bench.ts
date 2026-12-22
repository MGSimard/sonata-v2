import { type BufferGeometry, DataTexture, FloatType, Matrix4, Mesh, type MeshStandardMaterial, RGBAFormat, Uint16BufferAttribute } from "three"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"
import plan from "./bench.json"

/** The front edge of the naturals, where the player's distance from the keys is measured from. */
const KEYS_FRONT = 0.166
// Temporary: `?pianist=carved` brings the bench in with him. The worker reads it from its name.
const GAP = import.meta.env?.DEV && self.name === "carved" ? .294 : plan.gap

/** The middle of the bench along the piano's length. `gap` runs from the front of the naturals to the front of the seat. */
export const benchCentre = (gap = GAP) => KEYS_FRONT + gap + plan.depth / 2
/** The bench's size, and the plan of its legs from its middle. */
export const BENCH = { width: plan.width, depth: plan.depth, height: plan.height, legs: plan.legs as [number, number] }

/**
 * The bench as one mesh for the piano's shader, from tools/blender/bench.py. `sit` winds the seat to a height and
 * stands the bench at a distance from the keys, both in metres.
 */
export async function loadBench() {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("/piano/bench.glb")
  const names = scene.children.map(node => node.name)
  const palette: number[][] = [], finishes = new Map<string, number>(), pieces: BufferGeometry[] = []
  scene.children.forEach((node, part) => node.traverse(piece => {
    if (!(piece instanceof Mesh)) return
    const { name, color, roughness, metalness } = piece.material as MeshStandardMaterial
    if (!finishes.has(name)) finishes.set(name, palette.push([color.r, color.g, color.b, roughness * 255, metalness * 255]) - 1)
    const geometry = piece.geometry as BufferGeometry, count = geometry.getAttribute("position").count
    const ids = new Uint16Array(count * 2)
    // Pose 0 leaves a vertex where it is, so the parts count from 1.
    for (let i = 0; i < count; i++) ids.set([part + 1, finishes.get(name)!], i * 2)
    geometry.setAttribute("_ids", new Uint16BufferAttribute(ids, 2))
    pieces.push(geometry)
  }))
  const mesh = new Mesh(mergeGeometries(pieces))
  mesh.frustumCulled = false

  const data = new Float32Array((names.length + 1) * 16)
  const pose = new DataTexture(data, 4, names.length + 1, RGBAFormat, FloatType)
  const matrix = new Matrix4()
  function put(name: string, x: number, y: number, z: number, turn = matrix.identity()) {
    const row = names.indexOf(name) + 1
    if (!row) throw Error("Missing bench part " + name)
    turn.setPosition(x, y, z).toArray(data, row * 16)
  }

  function sit(height: number = plan.height, gap: number = GAP) {
    const { lowest, highest, arm, pivot, base, drop, lead } = plan
    const z = benchCentre(gap), y = Math.min(highest, Math.max(lowest, height)) - drop
    // Turning the screw draws the arms' sliding ends together or apart, and that sets how far they stand up.
    const angle = Math.asin((y - base) / arm), nut = pivot - arm * Math.cos(angle)
    put("Base", 0, 0, z)
    put("Seat", 0, y + drop, z)
    put("Screw", 0, y, z, matrix.makeRotationX(nut / lead * Math.PI * 2))
    for (const [side, s] of [["Left", -1], ["Right", 1]] as const) {
      put(`Arm${side}Upper`, s * pivot, y, z, matrix.makeRotationZ(s * angle))
      put(`Arm${side}Lower`, s * pivot, base, z, matrix.makeRotationZ(-s * angle))
      put(`Nut${side}`, s * nut, y, z)
    }
    pose.needsUpdate = true
  }
  sit()
  return { mesh, pose, palette, sit }
}
