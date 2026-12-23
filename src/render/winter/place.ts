import { breath } from "../../graphics/breath"
import { spruces } from "../../graphics/groves"
import type { Quality } from "../../graphics/protocol"
import { Matrix4, Quaternion, Vector3 } from "../../graphics/space"
import { HAND_LANTERN, ROCKS, ROCK_KINDS, seeded } from "../../graphics/winter-place"
import { coarser, levelAt, type Level } from "../detail"
import { INDEX, VERTEX, type Gpu } from "../gpu"
import { sides, type Plane } from "../groups"
import type { Seen } from "../picture"
import type { Batch, Draw, Surface } from "../surfaces"
import { open, picture as load, picturesIn, type File } from "../world"
import { moldSnow } from "./snow"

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

/** The ground: snow, with the ice in it. */
export async function laySnow(opening: Promise<Gpu>, quality: Quality) {
  await breath()
  const { position, normal, index } = moldSnow({ low: 4, medium: 2, high: 1 }[quality])
  const { buffer } = await opening, shape = { corners: [buffer(position, VERTEX), buffer(normal, VERTEX)], index: buffer(index, INDEX), draws: [[index.length]] } as const
  return (surface: Surface, group: GPUBindGroup): Batch => ({ surface, groups: [group], ...shape })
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
  const { attributes: { POSITION, NORMAL, TEXCOORD_0 }, indices } = json.meshes[which]!.primitives[0]!, position = read(POSITION!), corners = read(indices) as Uint16Array
  return { position: position as Float32Array, normal: read(NORMAL!) as Float32Array, uv: TEXCOORD_0 === undefined ? new Float32Array(position.length / 3 * 2) : read(TEXCOORD_0) as Float32Array, corners, index: buffer(corners, INDEX), count: corners.length }
}

/** Snow-capped boulders gathered toward the trees. */
export async function layRocks(opening: Promise<Gpu>) {
  const all = await Promise.all([...ROCK_KINDS].map(async kind => {
    const file = await open(`/winter/rock-${kind}.glb`), [gpu, pictures] = await Promise.all([opening, picturesIn(file)]), { buffer, bind, image, layout } = gpu, standing = ROCKS.filter(rock => rock.kind === kind)
    const each = Float32Array.from(standing.flatMap(({ x, y, z, size, turn, lean, foot }) => {
      const turned = (axis: [number, number, number], angle: number) => new Quaternion().setFromAxisAngle(new Vector3(...axis), angle)
      const { elements: m } = new Matrix4().compose(new Vector3(x, y, z), turned([1, 0, 0], lean).multiply(turned([0, 1, 0], turn)).multiply(turned([0, 0, 1], -lean * .6)), new Vector3(size, size, size))
      m[15] = foot
      return m
    }))
    const { normalTexture, pbrMetallicRoughness: { baseColorTexture, metallicRoughnessTexture } } = file.json.materials.find(material => material.normalTexture)! as unknown as
      { normalTexture: { index: number }; pbrMetallicRoughness: Record<"baseColorTexture" | "metallicRoughnessTexture", { index: number }> }
    const groups = [bind(layout("picture", "picture", "picture"), image(pictures[baseColorTexture.index]!, { srgb: true }), image(pictures[normalTexture.index]!), image(pictures[metallicRoughnessTexture.index]!))]
    return file.json.nodes.map(({ name, mesh: which }) => {
      const { position, normal, uv, corners, index, count } = mesh(gpu, file, which!)
      let radius = 0
      for (let i = 0; i < position.length; i += 3) radius = Math.max(radius, Math.hypot(position[i]!, position[i + 1]!, position[i + 2]!))
      return {
        snowy: name === "Snow", count, radius, standing, levels: coarser(gpu, { position, normal, apart: [uv], index: corners, parts: [[0, count / 3]] }),
        shape: { groups, corners: [position, normal, uv, each].map(data => buffer(data, VERTEX)), index, wide: "uint16" } as const,
      }
    })
  }))
  /** Without a view, all of them at their finest. */
  return (stone: Surface, cap: Surface, seen?: Seen): Batch[] => all.flat().flatMap(({ snowy, count, radius, standing, levels, shape }) => {
    const surface = snowy ? cap : stone
    if (!seen) return { surface, ...shape, draws: [[count, standing.length]] }
    const { eye, planes, fine } = seen, found = new Map<Level | undefined, Draw[]>()
    standing.forEach(({ x, y, z, size }, which) => {
      if (outside(planes, [x, y, z], radius * size)) return
      const level = levelAt(levels, (Math.hypot(eye[0] - x, eye[1] - y, eye[2] - z) / size - radius) * fine), draws = found.get(level) ?? []
      draws.push([level ? level.runs[0]![1] * 3 : count, 1, 0, 0, which])
      found.set(level, draws)
    })
    return [...found].map(([level, draws]) => ({ surface, ...shape, ...level && { index: level.index, wide: "uint32" }, draws }))
  })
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
    return [name!, { corners: [turned(position, [x, foot, z]), turned(normal, [0, 0, 0])].map(data => gpu.buffer(data, VERTEX)), index, wide: "uint16", draws: [[count]] }]
  })) as unknown as Record<"Metal" | "Brass" | "Glass", Omit<Batch, "surface">>
  return (surface: Surface, name: keyof typeof parts): Batch => ({ surface, ...parts[name] })
}

const DRESSED = ["bark", "settled", "needles"] as const
type Dressed = typeof DRESSED[number]
/** What a model is drawn with where it is whole, and where some of its pixels may be left open. */
export type SpruceLooks = Record<"whole" | "loose", Record<Dressed, Surface>>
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
  const wearing = [bind(layout("picture", "picture", "picture"), colour, slopes, shade)], painted = [bind(layout("picture", "picture"), farColour, farNormal)], cards = [each]
  for (const { corners } of [near, middle]) corners.push(each)

  /** The boughs of a model that a view sees, nearest tree first. */
  function look(model: typeof near, looks: SpruceLooks, seen: (heights: number) => boolean, { eye, planes }: View): Batch[] {
    const none = (): Record<Dressed, Draw[]> => ({ bark: [], settled: [], needles: [] }), boughs = { whole: none(), loose: none() }
    front.map((stand, i) => ({ ...stand, i, away: Math.hypot(eye[0] - stand.x, eye[1] - stand.y, eye[2] - stand.z) })).sort((a, b) => a.away - b.away)
      .forEach(({ x, y, z, yaw, height, breadth, layout, i, away }) => {
        const heights = away / height
        if (!seen(heights)) return
        const s = Math.sin(yaw), c = Math.cos(yaw), wide = height * breadth, fading = heights > 3.45 && heights < 4.05
        for (const kind of DRESSED) for (const { from, count, base, centre, radius } of model.trees[layout]![kind]) {
          const a = centre[0] * wide, b = centre[2] * wide, at: Vec3 = [x + c * a + s * b, y + centre[1] * height, z + c * b - s * a], far = radius * Math.max(wide, height)
          if (!outside(planes, at, far)) boughs[fading || offPath(at, eye) - far < 1.9 ? "loose" : "whole"][kind].push([count, 1, from, base, i])
        }
      })
    return DRESSED.flatMap(kind => (["whole", "loose"] as const).map(how => ({ surface: looks[how][kind], groups: wearing, corners: model.corners, index: model.index, wide: "uint16", draws: boughs[how][kind] })))
  }
  return {
    /** The models, each at the level of detail that its distance asks for. Between two levels both are drawn, and share the pixels. */
    look: (looks: Record<"near" | "middle", SpruceLooks>, view: View) => [...look(near, looks.near, heights => heights < 4, view), ...look(middle, looks.middle, heights => heights > 3.5, view)],
    /** What the models hide from the moon. */
    cast: (looks: Record<Dressed, Surface>, view: View) => look(middle, { whole: looks, loose: looks }, () => true, view),
    /** The pictures of the distant trees, or of `every` tree, which is enough for the ice. */
    cards: (surface: Surface, every: boolean): Batch => ({ surface, groups: painted, corners: cards, draws: [every ? [4, all.length] : [4, all.length - front.length, 0, 0, front.length]] }),
  }
}
export type Forest = Awaited<ReturnType<typeof plantForest>>
