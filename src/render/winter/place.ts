import { breath } from "../../graphics/breath"
import { spruces } from "../../graphics/groves"
import type { Quality } from "../../graphics/protocol"
import { Matrix4, Quaternion, Vector3 } from "../../graphics/space"
import { HAND_LANTERN, ROCKS, ROCK_KINDS, groundHeight, seeded } from "../../graphics/winter-place"
import { INDEX, VERTEX, type Gpu } from "../gpu"
import { sides, type Plane } from "../groups"
import { open, picture as load, picturesIn, type File } from "../world"

type Vec3 = readonly [number, number, number]
type View = { eye: Vec3; planes: Plane[] }
export const viewOf = (eye: Vec3, camera: Float32Array): View => ({ eye, planes: sides(camera) })
const outside = (planes: Plane[], [x, y, z]: Vec3, r: number) => planes.some(p => p[0] * x + p[1] * y + p[2] * z + p[3] < -r)

/** How far a point is from the line between the eye and the piano, along which the trees give way. */
function offPath([x, y, z]: Vec3, eye: Vec3) {
  const [a, b, c] = [eye[0], Math.abs(eye[1]) - .9, eye[2] + .6], t = Math.min(1, Math.max(0, (x * a + (y - .9) * b + (z + .6) * c) / (a * a + b * b + c * c)))
  return Math.hypot(x - t * a, y - .9 - t * b, z + .6 - t * c)
}

/** `flipped` pictures start at their bottom row, as the models' coordinates do. */
const picture = (name: string, options?: ImageBitmapOptions) => load(`/winter/${name}.webp`, options)
const flipped = { imageOrientation: "flipY" } as const
/** Puts a picture on the card the moment it is decoded, because many at once hold up the whole page. */
async function hang(opening: Promise<Gpu>, name: string, options?: ImageBitmapOptions, how?: { srgb?: boolean; premultipliedAlpha?: boolean }) {
  const [{ image }, source] = await Promise.all([opening, picture(name, options)]), view = image(source, how)
  source.close()
  return view
}

/** Snow out to the hills, with the ice: rings around the piano that widen with distance. */
export async function laySnow(opening: Promise<Gpu>, quality: Quality) {
  await breath()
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
  const lean = (i: number, x: number, y: number, z: number) => {
    normal[i * 3]! += x
    normal[i * 3 + 1]! += y
    normal[i * 3 + 2]! += z
    index[at++] = i
  }
  const face = (a: number, b: number, c: number) => {
    const p = a * 3, q = b * 3, r = c * 3, x = position[q]!, y = position[q + 1]!, z = position[q + 2]!
    const ux = position[r]! - x, uy = position[r + 1]! - y, uz = position[r + 2]! - z, vx = position[p]! - x, vy = position[p + 1]! - y, vz = position[p + 2]! - z
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    lean(a, nx, ny, nz)
    lean(b, nx, ny, nz)
    lean(c, nx, ny, nz)
  }
  for (let i = 0; i < radii.length - 1; i++) for (let s = 0; s < around; s++) {
    const a = i * around + s, b = i * around + (s + 1) % around, c = a + around, d = b + around
    face(a, b, c)
    face(b, d, c)
  }
  const { buffer } = await opening, corners = [buffer(position, VERTEX), buffer(normal, VERTEX)], indices = buffer(index, INDEX)
  return (on: GPURenderPassEncoder, pipe: GPURenderPipeline) => {
    on.setPipeline(pipe)
    corners.forEach((data, i) => on.setVertexBuffer(i, data))
    on.setIndexBuffer(indices, "uint32")
    on.drawIndexed(index.length)
  }
}

export async function loadIce(opening: Promise<Gpu>) {
  const [relief, layers] = await Promise.all([hang(opening, "ice-relief", flipped), hang(opening, "ice-layers", flipped)])
  return { relief, layers }
}

/** Where each flake falls: around the piano, when in its fall, and a number of its own. */
export async function flakes(opening: Promise<Gpu>, quality: Quality) {
  const count = { low: 4000, medium: 8000, high: 14000 }[quality], random = seeded(11), all = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const r = 24 * Math.sqrt(random()), a = random() * Math.PI * 2
    all.set([Math.cos(a) * r, Math.sin(a) * r, random(), random()], i * 4)
  }
  return { count, each: (await opening).buffer(all, VERTEX) }
}

const mesh = ({ buffer }: Gpu, { json, read }: File, which: number) => {
  const { attributes: { POSITION, NORMAL, TEXCOORD_0 }, indices } = json.meshes[which]!.primitives[0]!, position = read(POSITION!), index = read(indices)
  return { position: position as Float32Array, normal: read(NORMAL!) as Float32Array, uv: TEXCOORD_0 === undefined ? new Float32Array(position.length / 3 * 2) : read(TEXCOORD_0) as Float32Array, index: buffer(index, INDEX), count: index.length }
}

/** Snow-capped boulders gathered toward the trees. */
export async function layRocks(opening: Promise<Gpu>) {
  const kinds = await Promise.all([...ROCK_KINDS].map(async kind => {
    const file = await open(`/winter/rock-${kind}.glb`), [gpu, pictures] = await Promise.all([opening, picturesIn(file)]), { buffer, bind, image, layout } = gpu, standing = ROCKS.filter(rock => rock.kind === kind)
    const each = Float32Array.from(standing.flatMap(({ x, y, z, size, turn, lean, foot }) => {
      const turned = (axis: [number, number, number], angle: number) => new Quaternion().setFromAxisAngle(new Vector3(...axis), angle)
      const { elements: m } = new Matrix4().compose(new Vector3(x, y, z), turned([1, 0, 0], lean).multiply(turned([0, 1, 0], turn)).multiply(turned([0, 0, 1], -lean * .6)), new Vector3(size, size, size))
      m[15] = foot
      return m
    }))
    const { normalTexture, pbrMetallicRoughness: { baseColorTexture, metallicRoughnessTexture } } = file.json.materials.find(material => material.normalTexture)! as unknown as
      { normalTexture: { index: number }; pbrMetallicRoughness: Record<"baseColorTexture" | "metallicRoughnessTexture", { index: number }> }
    const group = bind(layout("picture", "picture", "picture"), image(pictures[baseColorTexture.index]!, { srgb: true }), image(pictures[normalTexture.index]!), image(pictures[metallicRoughnessTexture.index]!))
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
export async function standLantern(opening: Promise<Gpu>) {
  const [gpu, file] = await Promise.all([opening, open("/winter/hand-lantern.glb")]), [x, foot, z] = HAND_LANTERN, s = Math.sin(TURN), c = Math.cos(TURN)
  const parts = Object.fromEntries(file.json.nodes.map(({ name, mesh: which }) => {
    const { position, normal, index, count } = mesh(gpu, file, which!)
    const turned = (v: Float32Array, at: Vec3) => {
      const out = new Float32Array(v.length)
      for (let i = 0; i < v.length; i += 3) {
        const a = v[i]!, b = v[i + 2]!
        out[i] = at[0] + (c * a + s * b)
        out[i + 1] = at[1] + v[i + 1]!
        out[i + 2] = at[2] + (c * b - s * a)
      }
      return out
    }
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

const DRESSED = ["bark", "settled", "needles"] as const
type Dressed = typeof DRESSED[number]
export type SprucePipes = Record<Dressed, GPURenderPipeline>
/** For the depth of a model, whole or with some of its pixels left open. */
export type CutPipes = Record<"wood" | "looseWood" | "needles" | "looseNeedles", GPURenderPipeline>
interface Seen { from: number; count: number; base: number; i: number; loose: boolean }
interface Bough { from: number; count: number; base: number; centre: Vec3; radius: number }
/** Eight varieties of spruce, each one unit tall with its foot at the origin, in three kinds of surface. */
async function family(opening: Promise<Gpu>, url: string) {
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
          const packed = read(TEXCOORD_0)
          for (let i = 0; i < packed.length; i++) uv[base * 2 + i] = packed[i]! * scale[i & 1]! + offset[i & 1]!
        }
        const first = base * 3, last = (base + count) * 3
        let x = 1e9, y = 1e9, z = 1e9, X = -1e9, Y = -1e9, Z = -1e9
        for (let i = first; i < last; i += 3) {
          const a = all[i]!, b = all[i + 1]!, c = all[i + 2]!
          if (a < x) x = a
          if (a > X) X = a
          if (b < y) y = b
          if (b > Y) Y = b
          if (c < z) z = c
          if (c > Z) Z = c
        }
        const centre: Vec3 = [(x + X) / 2, (y + Y) / 2, (z + Z) / 2]
        let far = 0
        for (let i = first; i < last; i += 3) far = Math.max(far, (all[i]! - centre[0]) ** 2 + (all[i + 1]! - centre[1]) ** 2 + (all[i + 2]! - centre[2]) ** 2)
        const radius = Math.sqrt(far)
        boughs[name === "Bark" ? "bark" : name === "Settled snow" ? "settled" : "needles"].push({ from: from / 2, count: corners, base, centre, radius })
      }
      children.forEach(walk)
    }
    walk(root)
    return { name: nodes[root]!.name!, boughs }
  }).sort((a, b) => a.name < b.name ? -1 : 1)
  const { buffer } = await opening
  return { trees: trees.map(tree => tree.boughs), corners: [buffer(all, VERTEX), buffer(bytes(first.attributes.NORMAL!), VERTEX), buffer(uv, VERTEX)], index: buffer(bytes(first.indices), INDEX) }
}

/** Within this many metres of the piano a tree is a model. */
const INNER = 20
/** The snowy forest. Trees near the piano are models with two levels of detail, and the rest are pictures that turn with the eye. */
export async function plantForest(opening: Promise<Gpu>) {
  const atlas = { ...flipped, premultiplyAlpha: "premultiply" } as const, multiplied = { premultipliedAlpha: true }
  const [{ buffer, bind, layout }, near, middle, colour, slopes, shade, farColour, farNormal] = await Promise.all([
    opening, family(opening, "/winter/spruce-near.glb"), family(opening, "/winter/spruce-mid.glb"),
    hang(opening, "spruce-needles-colour", {}, { srgb: true }), hang(opening, "spruce-needles-normal"), hang(opening, "spruce-needles-shade"),
    hang(opening, "spruce-far-colour", atlas, multiplied), hang(opening, "spruce-far-normal", atlas, multiplied),
  ])
  const inner = ({ x, z }: { x: number; z: number }) => Math.hypot(x, z) < INNER, stands = spruces(), front = stands.filter(inner), all = [...front, ...stands.filter(stand => !inner(stand))]
  const each = buffer(Float32Array.from(all.flatMap(({ x, y, z, yaw, height, breadth, layout }) => [x, y, z, yaw, height * breadth, height, layout, 0])), VERTEX)
  const wearing = bind(layout("picture", "picture", "picture"), colour, slopes, shade), painted = bind(layout("picture", "picture"), farColour, farNormal)

  const wear = (on: GPURenderPassEncoder, model: typeof near) => {
    on.setBindGroup(1, wearing)
    model.corners.forEach((data, i) => on.setVertexBuffer(i, data))
    on.setVertexBuffer(3, each)
    on.setIndexBuffer(model.index, "uint16")
  }
  /** The boughs of a model that a view sees, nearest tree first. `loose` ones may leave some pixels open. */
  function look(model: typeof near, seen: (heights: number) => boolean, { eye, planes }: View) {
    const boughs: Record<Dressed, Seen[]> = { bark: [], settled: [], needles: [] }
    front.map((stand, i) => ({ ...stand, i, away: Math.hypot(eye[0] - stand.x, eye[1] - stand.y, eye[2] - stand.z) })).sort((a, b) => a.away - b.away)
      .forEach(({ x, y, z, yaw, height, breadth, layout, i, away }) => {
        const heights = away / height
        if (!seen(heights)) return
        const s = Math.sin(yaw), c = Math.cos(yaw), wide = height * breadth, fading = heights > 3.45 && heights < 4.05
        for (const kind of DRESSED) for (const { from, count, base, centre, radius } of model.trees[layout]![kind]) {
          const a = centre[0] * wide, b = centre[2] * wide, at: Vec3 = [x + c * a + s * b, y + centre[1] * height, z + c * b - s * a], far = radius * Math.max(wide, height)
          if (!outside(planes, at, far)) boughs[kind].push({ from, count, base, i, loose: fading || offPath(at, eye) - far < 1.9 })
        }
      })
    return boughs
  }
  const list = (on: GPURenderPassEncoder, pipe: GPURenderPipeline, boughs: Seen[]) => {
    if (!boughs.length) return
    on.setPipeline(pipe)
    for (const { from, count, base, i } of boughs) on.drawIndexed(count, 1, from, base, i)
  }
  return {
    /** The models, each at the level of detail that its distance asks for. Between two levels both are drawn, and share the pixels. */
    look: (view: View) => ({ near: look(near, heights => heights < 4, view), middle: look(middle, heights => heights > 3.5, view) }),
    /** The depth of what `look` found, which decides whose pixels are whose. */
    cut(on: GPURenderPassEncoder, pipes: Record<"near" | "middle", CutPipes>, seen: SeenForest) {
      for (const [model, pipe, { bark, settled, needles }] of [[near, pipes.near, seen.near], [middle, pipes.middle, seen.middle]] as const) {
        wear(on, model)
        const wood = [...bark, ...settled]
        list(on, pipe.wood, wood.filter(bough => !bough.loose))
        list(on, pipe.looseWood, wood.filter(bough => bough.loose))
        list(on, pipe.needles, needles.filter(bough => !bough.loose))
        list(on, pipe.looseNeedles, needles.filter(bough => bough.loose))
      }
    },
    draw(on: GPURenderPassEncoder, pipes: SprucePipes, seen: SeenForest) {
      for (const [model, boughs] of [[near, seen.near], [middle, seen.middle]] as const) {
        wear(on, model)
        for (const kind of DRESSED) list(on, pipes[kind], boughs[kind])
      }
    },
    /** What the models hide from the moon. */
    cast(on: GPURenderPassEncoder, pipes: SprucePipes, view: View) {
      const boughs = look(middle, () => true, view)
      wear(on, middle)
      for (const kind of DRESSED) list(on, pipes[kind], boughs[kind])
    },
    /** The pictures of the distant trees, or of `every` tree, which is enough for the ice. */
    drawCards(on: GPURenderPassEncoder, pipe: GPURenderPipeline, every: boolean) {
      on.setPipeline(pipe)
      on.setBindGroup(1, painted)
      on.setVertexBuffer(0, each)
      on.draw(4, every ? all.length : all.length - front.length, 0, every ? 0 : front.length)
    },
  }
}
type SeenForest = Record<"near" | "middle", Record<Dressed, Seen[]>>
export type Forest = Awaited<ReturnType<typeof plantForest>>
