import { Euler, Matrix4, Quaternion, Vector3 } from "three"
import { initial } from "../../graphics/groves"
import type { Quality } from "../../graphics/protocol"
import { HAND_LANTERN, ROCKS, ROCK_KINDS, groundHeight, seeded } from "../../graphics/winter-place"
import { INDEX, VERTEX, type Gpu } from "../gpu"
import { sides, type Plane } from "../groups"
import { open, picturesIn, type File } from "../world"

type Vec3 = readonly [number, number, number]
type View = { eye: Vec3; planes: Plane[] }
export const viewOf = (eye: Vec3, camera: Float32Array): View => ({ eye, planes: sides(camera) })
const outside = (planes: Plane[], [x, y, z]: Vec3, r: number) => planes.some(p => p[0] * x + p[1] * y + p[2] * z + p[3] < -r)

/** `flipped` pictures start at their bottom row, as the models' coordinates do. */
async function picture(name: string, options: ImageBitmapOptions = {}) {
  const response = await fetch(`/winter/${name}.webp`)
  if (!response.ok) throw new Error(`Could not load ${name}: ${response.status}`)
  return createImageBitmap(await response.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none", ...options })
}
const flipped = { imageOrientation: "flipY" } as const

/** Snow out to the hills, with the ice: rings around the piano that widen with distance. */
export function laySnow({ buffer }: Gpu, quality: Quality) {
  const around = { low: 160, medium: 224, high: 288 }[quality], radii = [0]
  for (let r = 0; r < 115;) radii.push(r += Math.max(.12, r * .03))
  const position = new Float32Array(radii.length * around * 3), normal = new Float32Array(position.length), index = new Uint32Array((radii.length - 1) * around * 6)
  radii.forEach((r, ring) => {
    for (let s = 0; s < around; s++) {
      const a = s / around * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r
      position.set([x, groundHeight(x, z), z], (ring * around + s) * 3)
    }
  })
  let at = 0
  const face = (...corners: [number, number, number]) => {
    const [p, q, r] = corners.map(i => position.subarray(i * 3, i * 3 + 3)) as [Float32Array, Float32Array, Float32Array]
    const u = [0, 1, 2].map(k => r[k]! - q[k]!) as [number, number, number], v = [0, 1, 2].map(k => p[k]! - q[k]!) as [number, number, number]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    for (const i of corners) for (let k = 0; k < 3; k++) normal[i * 3 + k]! += n[k]!
    index.set(corners, at)
    at += 3
  }
  for (let i = 0; i < radii.length - 1; i++) for (let s = 0; s < around; s++) {
    const a = i * around + s, b = i * around + (s + 1) % around, c = a + around, d = b + around
    face(a, b, c)
    face(b, d, c)
  }
  const corners = [buffer(position, VERTEX), buffer(normal, VERTEX)], indices = buffer(index, INDEX)
  return (on: GPURenderPassEncoder, pipe: GPURenderPipeline) => {
    on.setPipeline(pipe)
    corners.forEach((data, i) => on.setVertexBuffer(i, data))
    on.setIndexBuffer(indices, "uint32")
    on.drawIndexed(index.length)
  }
}

export async function loadIce({ image }: Gpu) {
  const [relief, layers] = await Promise.all([picture("ice-relief", flipped), picture("ice-layers", flipped)])
  return { relief: image(relief), layers: image(layers) }
}

/** Where each flake falls: around the piano, when in its fall, and a number of its own. */
export function flakes({ buffer }: Gpu, quality: Quality) {
  const count = { low: 4000, medium: 8000, high: 14000 }[quality], random = seeded(11), all = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const r = 24 * Math.sqrt(random()), a = random() * Math.PI * 2
    all.set([Math.cos(a) * r, Math.sin(a) * r, random(), random()], i * 4)
  }
  return { count, each: buffer(all, VERTEX) }
}

const mesh = ({ buffer }: Gpu, { json, read }: File, which: number) => {
  const { attributes: { POSITION, NORMAL, TEXCOORD_0 }, indices } = json.meshes[which]!.primitives[0]!, position = read(POSITION!), index = read(indices)
  return { position: position as Float32Array, normal: read(NORMAL!) as Float32Array, uv: TEXCOORD_0 === undefined ? new Float32Array(position.length / 3 * 2) : read(TEXCOORD_0) as Float32Array, index: buffer(index, INDEX), count: index.length }
}

/** Snow-capped boulders gathered toward the trees. */
export async function layRocks(gpu: Gpu, layout: GPUBindGroupLayout) {
  const { buffer, bind, image } = gpu
  const kinds = await Promise.all([...ROCK_KINDS].map(async kind => {
    const file = await open(`/winter/rock-${kind}.glb`), pictures = await picturesIn(file), standing = ROCKS.filter(rock => rock.kind === kind)
    const each = Float32Array.from(standing.flatMap(({ x, y, z, size, turn, lean, foot }) => {
      const m = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(lean, turn, -lean * .6)), new Vector3(size, size, size)).toArray()
      m[15] = foot
      return m
    }))
    const { normalTexture, pbrMetallicRoughness: { baseColorTexture, metallicRoughnessTexture } } = file.json.materials.find(material => material.normalTexture)! as unknown as
      { normalTexture: { index: number }; pbrMetallicRoughness: Record<"baseColorTexture" | "metallicRoughnessTexture", { index: number }> }
    const group = bind(layout, image(pictures[baseColorTexture.index]!, { srgb: true }), image(pictures[normalTexture.index]!), image(pictures[metallicRoughnessTexture.index]!))
    const parts = file.json.nodes.map(({ name, mesh: which }) => {
      const { position, normal, uv, index, count } = mesh(gpu, file, which!)
      return { cap: name === "Snow", corners: [position, normal, uv, each].map(data => buffer(data, VERTEX)), index, count }
    })
    return { group, parts, many: standing.length }
  }))
  return (on: GPURenderPassEncoder, stone: GPURenderPipeline, cap: GPURenderPipeline) => {
    for (const { group, parts, many } of kinds) for (const part of parts) {
      on.setPipeline(part.cap ? cap : stone)
      on.setBindGroup(1, group)
      part.corners.forEach((data, i) => on.setVertexBuffer(i, data))
      on.setIndexBuffer(part.index, "uint16")
      on.drawIndexed(part.count, many)
    }
  }
}

/** How far the lantern is turned, so its tubes frame the flame both from the opening view and from the player's seat. */
const TURN = -1.31
/** The old oil lantern the player carried out, standing on the ice by the front caster. */
export async function standLantern(gpu: Gpu) {
  const file = await open("/winter/hand-lantern.glb"), [x, foot, z] = HAND_LANTERN, s = Math.sin(TURN), c = Math.cos(TURN)
  const parts = Object.fromEntries(file.json.nodes.map(({ name, mesh: which }) => {
    const { position, normal, index, count } = mesh(gpu, file, which!)
    const turned = (v: Float32Array, at: Vec3) => v.map((_, i) => { const k = i - i % 3, a = v[k]!, b = v[k + 2]!; return at[i % 3]! + [c * a + s * b, v[k + 1]!, c * b - s * a][i % 3]! })
    return [name!, { corners: [turned(position, [x, foot, z]), turned(normal, [0, 0, 0])].map(data => gpu.buffer(data, VERTEX)), index, count }]
  })) as Record<"Metal" | "Brass" | "Glass", { corners: GPUBuffer[]; index: GPUBuffer; count: number }>
  return (on: GPURenderPassEncoder, pipe: GPURenderPipeline, name: keyof typeof parts) => {
    const { corners, index, count } = parts[name]
    on.setPipeline(pipe)
    corners.forEach((data, i) => on.setVertexBuffer(i, data))
    on.setIndexBuffer(index, "uint16")
    on.drawIndexed(count)
  }
}

export const DRESSED = ["bark", "settled", "needles"] as const
type Dressed = typeof DRESSED[number]
export type SprucePipes = Record<Dressed, GPURenderPipeline>
interface Bough { from: number; count: number; base: number; centre: Vec3; radius: number }
/** Eight varieties of spruce, each one unit tall with its foot at the origin, in three kinds of surface. */
async function family({ buffer }: Gpu, url: string) {
  const { json, read, view } = await open(url), { accessors, materials, meshes, nodes } = json
  const bytes = (accessor: number) => view(accessors[accessor]!.bufferView), first = meshes[0]!.primitives[0]!
  const positions = bytes(first.attributes.POSITION!), all = new Float32Array(positions.buffer, positions.byteOffset, positions.byteLength / 4), uv = new Float32Array(all.length / 3 * 2)
  const trees = json.scenes[0]!.nodes.map(root => {
    const boughs: Record<Dressed, Bough[]> = { bark: [], settled: [], needles: [] }
    const walk = (at: number) => {
      const { mesh, children = [] } = nodes[at]!
      if (mesh !== undefined) for (const { attributes: { POSITION, TEXCOORD_0 }, indices, material } of meshes[mesh]!.primitives) {
        const { byteOffset = 0, count } = accessors[POSITION!]!, base = byteOffset / 12, { byteOffset: from = 0, count: corners } = accessors[indices]!, { name, normalTexture } = materials[material]!
        if (TEXCOORD_0 !== undefined) {
          const { offset, scale } = normalTexture!.extensions.KHR_texture_transform
          uv.set(Float32Array.from(read(TEXCOORD_0), (v, i) => v * scale[i % 2]! + offset[i % 2]!), base * 2)
        }
        const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9], own = all.subarray(base * 3, (base + count) * 3)
        own.forEach((v, i) => { low[i % 3] = Math.min(low[i % 3]!, v); high[i % 3] = Math.max(high[i % 3]!, v) })
        const centre = low.map((v, k) => (v + high[k]!) / 2) as unknown as Vec3
        let radius = 0
        for (let i = 0; i < own.length; i += 3) radius = Math.max(radius, Math.hypot(own[i]! - centre[0], own[i + 1]! - centre[1], own[i + 2]! - centre[2]))
        boughs[name === "Bark" ? "bark" : name === "Settled snow" ? "settled" : "needles"].push({ from: from / 2, count: corners, base, centre, radius })
      }
      children.forEach(walk)
    }
    walk(root)
    return { name: nodes[root]!.name!, boughs }
  }).sort((a, b) => a.name < b.name ? -1 : 1)
  return { trees: trees.map(tree => tree.boughs), corners: [buffer(all, VERTEX), buffer(bytes(first.attributes.NORMAL!), VERTEX), buffer(uv, VERTEX)], index: buffer(bytes(first.indices), INDEX) }
}

/** Within this many metres of the piano a tree is a model. */
const INNER = 20
/** The snowy forest. Trees near the piano are models with two levels of detail, and the rest are pictures that turn with the eye. */
export async function plantForest(gpu: Gpu, needles: GPUBindGroupLayout, cards: GPUBindGroupLayout) {
  const { buffer, bind, image } = gpu, atlas = { ...flipped, premultiplyAlpha: "premultiply" } as const, multiplied = { premultipliedAlpha: true }
  const [near, middle, colour, slopes, shade, farColour, farNormal] = await Promise.all([
    family(gpu, "/winter/spruce-near.glb"), family(gpu, "/winter/spruce-mid.glb"),
    picture("spruce-needles-colour"), picture("spruce-needles-normal"), picture("spruce-needles-shade"), picture("spruce-far-colour", atlas), picture("spruce-far-normal", atlas),
  ])
  const inner = ({ x, z }: { x: number; z: number }) => Math.hypot(x, z) < INNER, stands = initial().trees, front = stands.filter(inner), all = [...front, ...stands.filter(stand => !inner(stand))]
  const each = buffer(Float32Array.from(all.flatMap(({ x, y, z, yaw, height, breadth = 1, layout }) => [x, y, z, yaw, height * breadth, height, layout, 0])), VERTEX)
  const wearing = bind(needles, image(colour, { srgb: true }), image(slopes), image(shade)), painted = bind(cards, image(farColour, multiplied), image(farNormal, multiplied))

  function draw(on: GPURenderPassEncoder, model: typeof near, pipes: SprucePipes, seen: (heights: number) => boolean, { eye, planes }: View) {
    on.setBindGroup(1, wearing)
    model.corners.forEach((data, i) => on.setVertexBuffer(i, data))
    on.setVertexBuffer(3, each)
    on.setIndexBuffer(model.index, "uint16")
    for (const kind of DRESSED) {
      on.setPipeline(pipes[kind])
      front.forEach(({ x, y, z, yaw, height, breadth = 1, layout }, i) => {
        if (!seen(Math.hypot(eye[0] - x, eye[1] - y, eye[2] - z) / height)) return
        const s = Math.sin(yaw), c = Math.cos(yaw), wide = height * breadth
        for (const { from, count, base, centre, radius } of model.trees[layout]![kind]) {
          const a = centre[0] * wide, b = centre[2] * wide
          if (!outside(planes, [x + c * a + s * b, y + centre[1] * height, z + c * b - s * a], radius * Math.max(wide, height))) on.drawIndexed(count, 1, from, base, i)
        }
      })
    }
  }
  return {
    /** The models, each at the level of detail that its distance asks for. Between two levels both are drawn, and share the pixels. */
    draw(on: GPURenderPassEncoder, pipes: Record<"near" | "middle", SprucePipes>, view: View) {
      draw(on, near, pipes.near, heights => heights < 4, view)
      draw(on, middle, pipes.middle, heights => heights > 3.5, view)
    },
    /** What the models hide from the moon. */
    cast(on: GPURenderPassEncoder, pipes: SprucePipes, view: View) { draw(on, middle, pipes, () => true, view) },
    /** The pictures of the distant trees, or of `every` tree, which is enough for the ice. */
    drawCards(on: GPURenderPassEncoder, pipe: GPURenderPipeline, every: boolean) {
      on.setPipeline(pipe)
      on.setBindGroup(1, painted)
      on.setVertexBuffer(0, each)
      on.draw(4, every ? all.length : all.length - front.length, 0, every ? 0 : front.length)
    },
  }
}
export type Forest = Awaited<ReturnType<typeof plantForest>>
