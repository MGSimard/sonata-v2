// Reads the grand, the bench and the Pianist into one vertex format in the grand's own space, so one shader draws them all.
import { MeshoptDecoder } from "meshoptimizer/decoder"
import { surfaceGrain } from "../../tools/open-grand/instrument/surface.mjs"
import plan from "../graphics/bench.json"
import { trapPart, trapParts } from "../graphics/grand.mjs"
import { grouped } from "./groups"

const LEG_CUT = .0334
const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
const MOST = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 1, 5126: 1 }

type Matrix = ArrayLike<number>
/** Red, green, blue, roughness, metal. */
type Finish = [number, number, number, number, number]
interface Node { name?: string; mesh?: number; children?: number[]; matrix?: number[]; rotation?: number[]; scale?: number[]; translation?: number[]; extras?: { parts: string[]; palette: Finish[] } }
interface Piece { attributes: Record<string, number>; indices: number; material: number }
export interface GltfMaterial {
  name?: string
  pbrMetallicRoughness: { baseColorFactor?: number[]; baseColorTexture?: { index: number }; roughnessFactor?: number; metallicFactor?: number }
  normalTexture?: { index: number; extensions: { KHR_texture_transform: { offset: number[]; scale: number[] } } }
  occlusionTexture?: { index: number }
  emissiveFactor?: number[]
  emissiveTexture?: { index: number }
  extensions?: { KHR_materials_emissive_strength?: { emissiveStrength: number } }
  extras?: { finish: string }
}
interface Gltf {
  accessors: { bufferView: number; byteOffset?: number; componentType: keyof typeof ARRAYS; type: keyof typeof WIDE; count: number; normalized?: boolean }[]
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number; extensions?: { EXT_meshopt_compression?: { count: number; byteStride: number; byteOffset?: number; byteLength: number; mode: string; filter?: string } } }[]
  images: { bufferView: number; mimeType: string }[]
  materials: GltfMaterial[]
  meshes: { primitives: Piece[] }[]
  nodes: Node[]
  scenes: { nodes: number[] }[]
  skins: { joints: number[]; inverseBindMatrices: number }[]
  textures: { source?: number; extensions: { EXT_texture_webp: { source: number } } }[]
}

async function fetched(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`)
  return response
}

export const open = async (url: string) => parse(await (await fetched(url)).arrayBuffer())
export async function parse(file: ArrayBuffer) {
  const long = new DataView(file).getUint32(12, true), start = 28 + long
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, long))) as Gltf
  await MeshoptDecoder.ready
  const views = json.bufferViews.map(({ byteOffset = 0, byteLength, byteStride, extensions }) => {
    const packed = extensions?.EXT_meshopt_compression
    if (!packed) return { bytes: new Uint8Array(file, start + byteOffset, byteLength), stride: byteStride }
    const bytes = new Uint8Array(packed.count * packed.byteStride)
    MeshoptDecoder.decodeGltfBuffer(bytes, packed.count, packed.byteStride, new Uint8Array(file, start + (packed.byteOffset ?? 0), packed.byteLength), packed.mode, packed.filter)
    return { bytes, stride: packed.byteStride }
  })
  /** An accessor as tightly packed numbers, with normalized integers turned into -1 to 1. */
  const read = (index: number) => {
    const { bufferView, byteOffset = 0, componentType, type, count, normalized } = json.accessors[index]!
    const { bytes, stride } = views[bufferView]!, Kind = ARRAYS[componentType], wide = WIDE[type], each = Kind.BYTES_PER_ELEMENT
    const step = (stride ?? wide * each) / each, from = bytes.byteOffset + byteOffset
    const all = from % each ? new Kind(bytes.slice(byteOffset).buffer) : new Kind(bytes.buffer, from)
    const out = new (normalized ? Float32Array : Kind)(count * wide), scale = normalized ? 1 / MOST[componentType] : 1
    for (let i = 0; i < count; i++) for (let k = 0; k < wide; k++) out[i * wide + k] = all[i * step + k]! * scale
    return out
  }
  return { json, read, bytes: (accessor: number) => views[json.accessors[accessor]!.bufferView]!.bytes, view: (index: number) => views[index]!.bytes }
}
export type File = Awaited<ReturnType<typeof parse>>

const local = ({ matrix, rotation = [0, 0, 0, 1], scale = [1, 1, 1], translation = [0, 0, 0] }: Node): Matrix => {
  if (matrix) return matrix
  const [x, y, z, w] = rotation as [number, number, number, number], [a, b, c] = scale as Vec3, [p, q, r] = translation as Vec3
  return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0,
    2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0,
    2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, p, q, r, 1]
}
const times = (a: Matrix, b: Matrix) => {
  const m = new Array<number>(16).fill(0)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) m[c * 4 + r]! += a[k * 4 + r]! * b[c * 4 + k]!
  return m
}
type Vec3 = [number, number, number]

/** What the shader does with a surface that needs its own light: the bench's seat, and the Pianist. */
const SEAT = 6, FIGURE = 7

/** One growing set of vertices: position, normal, which part and finish, and a tag for what the shader does with it. */
class Mesh {
  position: Float32Array[] = []
  normal: Int16Array[] = []
  ids: Uint16Array[] = []
  tag: Float32Array[] = []
  index: Uint32Array[] = []
  palette: Finish[] = []
  #count = 0

  get vertices() { return this.#count }
  get indices() { return this.index.reduce((sum, part) => sum + part.length, 0) }

  /** Adds triangles that stand in the world, turned into the grand's space. */
  add(position: ArrayLike<number>, normal: ArrayLike<number>, index: ArrayLike<number>, matrix: Matrix, finish: Finish, tag = 0, uv?: ArrayLike<number>) {
    const count = position.length / 3, P = new Float32Array(count * 3), N = new Int16Array(count * 4), I = new Uint16Array(count * 2), T = new Float32Array(count)
    const row = this.palette.push(finish) - 1, whole = (v: number, most: number) => Math.round(Math.min(1, Math.max(0, v)) * most)
    const [m0, m1, m2, , m4, m5, m6, , m8, m9, m10, , m12, m13, m14] = Array.from(matrix) as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number]
    for (let i = 0; i < count; i++) {
      const x = position[i * 3]!, y = position[i * 3 + 1]!, z = position[i * 3 + 2]!
      P[i * 3] = .2 - (m2 * x + m6 * y + m10 * z + m14)
      P[i * 3 + 1] = m1 * x + m5 * y + m9 * z + m13 + LEG_CUT
      P[i * 3 + 2] = m0 * x + m4 * y + m8 * z + m12
      const nx = normal[i * 3]!, ny = normal[i * 3 + 1]!, nz = normal[i * 3 + 2]!
      const a = m0 * nx + m4 * ny + m8 * nz, b = m1 * nx + m5 * ny + m9 * nz, c = m2 * nx + m6 * ny + m10 * nz, long = Math.hypot(a, b, c) || 1
      N[i * 4] = -c / long * 32767
      N[i * 4 + 1] = b / long * 32767
      N[i * 4 + 2] = a / long * 32767
      I[i * 2 + 1] = row
      T[i] = uv ? 4096 * (1 + whole(uv[i * 2]!, 4094)) + whole(uv[i * 2 + 1]!, 4095) : tag
    }
    this.push(P, N, I, T, index)
  }

  push(position: Float32Array, normal: Int16Array, ids: Uint16Array, tag: Float32Array, index: ArrayLike<number>) {
    this.position.push(position); this.normal.push(normal); this.ids.push(ids); this.tag.push(tag)
    const moved = new Uint32Array(index.length)
    for (let i = 0; i < moved.length; i++) moved[i] = index[i]! + this.#count
    this.index.push(moved)
    this.#count += tag.length
  }
}

function joined<T extends Float32Array | Int16Array | Uint16Array | Uint32Array>(Kind: new (length: number) => T, parts: T[]) {
  const out = new Kind(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) { out.set(part, at); at += part.length }
  return out
}

function addGrand(mesh: Mesh, file: File) {
  const { parts: named, palette } = file.json.nodes[0]!.extras!, parts = [...named, ...trapParts], { attributes, indices } = file.json.meshes[0]!.primitives[0]!
  mesh.palette = palette.map(([r, g, b, rough, metal]) => [r, g, b, rough / 255, metal / 255])
  const bytes = (name: string) => file.bytes(attributes[name]!).buffer
  const ids = new Uint16Array(bytes("_IDS")), tag = new Float32Array(bytes("_TAG")), index = new Uint32Array(file.bytes(indices).buffer)
  const traps = new Map(trapParts.map((name, i) => [name, named.length + i]))
  tag.forEach((kind, i) => { if (kind < 0) ids[i * 2] = traps.get(trapPart(kind) ?? "") ?? 0 })
  // Triangles of moving parts go to the end of everything, so what never moves is one range.
  const still = new Uint32Array(index.length), moving = new Uint32Array(index.length)
  let rests = 0, moves = 0
  for (let i = 0; i < index.length; i += 3) {
    const moved = ids[index[i]! * 2]! > 0, to = moved ? moving : still, at = moved ? moves : rests
    to[at] = index[i]!
    to[at + 1] = index[i + 1]!
    to[at + 2] = index[i + 2]!
    if (moved) moves += 3
    else rests += 3
  }
  mesh.push(new Float32Array(bytes("POSITION")), new Int16Array(bytes("NORMAL")), ids, tag, still.subarray(0, rests))
  return { parts, moving: moving.slice(0, moves) }
}

const finishOf = ({ pbrMetallicRoughness: { baseColorFactor = [1, 1, 1], roughnessFactor = 1, metallicFactor = 1 } }: GltfMaterial): Finish =>
  [...baseColorFactor.slice(0, 3) as Vec3, roughnessFactor, metallicFactor]

/** The bench, wound to its usual height. */
function addBench(mesh: Mesh, file: File) {
  const { arm, pivot, base, drop, lead, height, gap, depth } = plan, z = .166 + gap + depth / 2, y = height - drop
  const angle = Math.asin((y - base) / arm), nut = pivot - arm * Math.cos(angle), spin = nut / lead * Math.PI * 2
  const turned = (a: number, x: number, y: number) => [Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0, x, y, z, 1]
  const still = turned(0, 0, 0)
  const poses: Record<string, Matrix> = { Seat: turned(0, 0, height), Screw: [1, 0, 0, 0, 0, Math.cos(spin), Math.sin(spin), 0, 0, -Math.sin(spin), Math.cos(spin), 0, 0, y, z, 1] }
  for (const [side, k] of [["Left", -1], ["Right", 1]] as const) {
    poses[`Arm${side}Upper`] = turned(k * angle, k * pivot, y)
    poses[`Arm${side}Lower`] = turned(-k * angle, k * pivot, base)
    poses[`Nut${side}`] = turned(0, k * nut, y)
  }
  const { json, read } = file
  const walk = (index: number, matrix: Matrix) => {
    const { mesh: which, children = [] } = json.nodes[index]!
    if (which !== undefined) for (const { attributes, indices, material } of json.meshes[which]!.primitives) {
      const finish = finishOf(json.materials[material]!)
      // Only the padding has no metal in its finish at all.
      mesh.add(read(attributes.POSITION!), read(attributes.NORMAL!), read(indices), matrix, finish, finish[4] < .01 ? SEAT : 0)
    }
    for (const child of children) walk(child, matrix)
  }
  for (const root of json.scenes[0]!.nodes) walk(root, poses[json.nodes[root]!.name ?? ""] ?? still)
}

/** A picture's exact pixels, upside down if `imageOrientation` says so, for coordinates that count a picture's rows from its bottom. */
export async function picture(url: string, options: ImageBitmapOptions = {}) {
  return createImageBitmap(await (await fetched(url)).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none", ...options })
}

/** The pictures inside a file, in the order of its textures. */
export const picturesIn = ({ json, view }: File) => Promise.all(json.textures.map(texture => {
  const { bufferView, mimeType } = json.images[texture.extensions.EXT_texture_webp.source]!
  return createImageBitmap(new Blob([view(bufferView) as BlobPart], { type: mimeType }), { colorSpaceConversion: "none", premultiplyAlpha: "none" })
}))

/** The Pianist in the pose of the export. There every joint undoes the packing the same way, so one matrix serves all. */
function addPianist(mesh: Mesh, file: File) {
  const { json, read } = file, skin = json.skins[0]!, parent = new Map<number, number>()
  json.nodes.forEach((node, i) => node.children?.forEach(child => parent.set(child, i)))
  const world = (i: number): Matrix => parent.has(i) ? times(world(parent.get(i)!), local(json.nodes[i]!)) : local(json.nodes[i]!)
  const seated = times(world(skin.joints[0]!), read(skin.inverseBindMatrices).subarray(0, 16))
  const { primitives } = json.meshes[0]!, held = new Uint8Array(8 + primitives.reduce((sum, { attributes }) => sum + json.accessors[attributes.POSITION!]!.count, 0) * 8)
  let at = 8
  new Uint32Array(held.buffer, 0, 1)[0] = mesh.vertices
  for (const { attributes: { POSITION, NORMAL, TEXCOORD_0, JOINTS_0, WEIGHTS_0 }, indices, material: which } of primitives) {
    const joints = read(JOINTS_0!), weights = read(WEIGHTS_0!)
    for (let i = 0; i < joints.length; i += 4, at += 8) for (let k = 0; k < 4; k++) {
      held[at + k] = joints[i + k]!
      held[at + 4 + k] = Math.round(weights[i + k]! * 255)
    }
    const material = json.materials[which]!
    let uv: ArrayLike<number> | undefined
    if (TEXCOORD_0 !== undefined) {
      const { offset, scale } = material.normalTexture!.extensions.KHR_texture_transform
      uv = Float32Array.from(read(TEXCOORD_0), (v, i) => v * scale[i % 2]! + offset[i % 2]!)
    }
    mesh.add(read(POSITION!), read(NORMAL!), read(indices), seated, finishOf(material), FIGURE, uv)
  }
  return {
    skeleton: { nodes: json.nodes, joints: skin.joints, root: json.scenes[0]!.nodes[0]! }, held,
    pictures: picturesIn(file),
  }
}

const inWorld = (x: number, y: number, z: number) => [z, y - LEG_CUT, .2 - x] as const

/** Everything about the piano and the Pianist that needs no graphics card, so it can start before there is one. */
export async function loadWorld() {
  const [grand, bench, pianist, pinBank, plateRelief] = await Promise.all([open("/piano/grand.glb"), open("/piano/bench.glb"), open("/pianist/pianist.glb"), picture("/piano/pin-bank.png"), picture("/piano/plate-relief.png")])
  const mesh = new Mesh(), { parts, moving } = addGrand(mesh, grand)
  addBench(mesh, bench)
  const pianistFrom = mesh.indices, { skeleton, held, pictures } = addPianist(mesh, pianist), movingFrom = mesh.indices
  mesh.index.push(moving)

  const position = joined(Float32Array, mesh.position), index = joined(Uint32Array, mesh.index)
  const part = (from: number, to: number, most = 6000) => {
    const made = grouped(position, index.subarray(from, to), most, inWorld, from / 3)
    index.set(made.index, from)
    return made.groups
  }
  const groups = { still: part(0, pianistFrom), pianist: part(pianistFrom, movingFrom, Infinity), action: part(movingFrom, index.length) }
  // The arms reach from one end of the keyboard to the other.
  for (const group of groups.pianist) group.radius += .8

  const [carving, gold] = await pictures as [ImageBitmap, ImageBitmap]
  return {
    parts, carving, gold, pinBank, plateRelief, pianistFrom, movingFrom, skeleton, groups, position, index, grain: surfaceGrain(),
    /** The Pianist's first vertex, then for each vertex which four joints carry it and how much. */
    held,
    palette: Float32Array.from(mesh.palette.flatMap(([r, g, b, rough, metal]) => [r, g, b, rough, metal, 0, 0, 0])),
    normal: joined(Int16Array, mesh.normal), ids: joined(Uint16Array, mesh.ids), tag: joined(Float32Array, mesh.tag),
  }
}
export type World = Awaited<ReturnType<typeof loadWorld>>

/** The six sides of a painted surrounding. */
export const loadFaces = (folder: string) => Promise.all(["px", "nx", "py", "ny", "pz", "nz"].map(async face => {
  return createImageBitmap(await (await fetched(`/${folder}/${face}.webp`)).blob(), { premultiplyAlpha: "premultiply" })
}))
