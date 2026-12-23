import { DECK, GLOW, NICHE, type Plan, RUG, SLATS, TABLE, WALLS } from "../../graphics/after-hours-place"
import { breath } from "../../graphics/breath"
import seatPlan from "../../graphics/banquette.json"
import { contactShadows } from "../../graphics/contact-shadows"
import doorPlan from "../../graphics/door.json"
import tablePlan from "../../graphics/lamp-table.json"
import { CLAY, type Finish, listeningRoom, type Options } from "../../graphics/listening-room"
import { displayJacket } from "../../graphics/record-wall"
import type { Piece } from "../../graphics/shape"
import { Matrix4, Quaternion, Vector3 } from "../../graphics/space"
import { INDEX, STORAGE, VERTEX, type Gpu } from "../gpu"
import { grouped, inView, type Plane, type Run } from "../groups"
import { unfold } from "../unfold"
import { open, picture, picturesIn, type GltfMaterial } from "../world"
import type { Dressed } from "./pipelines"

type Rgb = readonly number[]
/** A picture on its way to the graphics card. */
interface Picture { view: Promise<GPUTextureView> }
/** Each goes the moment it is decoded, because many at once hold up the whole page. `srgb` pictures hold colours. */
function hang(opening: Promise<Gpu>, source: ImageBitmap, srgb = false): Picture {
  const view = opening.then(({ image }) => image(source, { srgb }))
  // The room waits for all of them later, and hears then if one failed.
  view.catch(() => {})
  return { view }
}
/** How a surface looks: which shader draws it, and what is its own. */
interface Look {
  as: Dressed
  /** Both sides show. */
  thin?: boolean
  colour?: Rgb; rough?: number; glow?: Rgb; metal?: number
  /** Whether what stands on it leaves a contact shadow. */
  shade?: boolean
  /** Which variant of its finish it is. */
  kind?: number
  pictures?: [colour?: Picture, relief?: Picture]
}
/** Everything that is drawn at once. */
interface Batch { as: Dressed; thin: boolean; group: GPUBindGroup; corners: GPUBuffer[]; index: GPUBuffer; groups: ReturnType<typeof grouped>["groups"]; count: number }

/** The Scene's colours are powers of 2.2 of display values, so a file's colours take that curve too. */
const own = (linear: Rgb) => linear.map(v => (v < .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055) ** 2.2)
/** A 0xrrggbb colour as light. */
const light = (hex: number) => [16, 8, 0].map(shift => { const v = (hex >> shift & 255) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 })
const clay = (tone: keyof typeof CLAY) => [1, 3, 5].map(i => (parseInt(CLAY[tone].slice(i, i + 2), 16) / 255) ** 2.2)

/** How wide the map of the room's fixed light is, and how many metres of each finish one of its texels covers. */
const LIGHT_MAP = 4096, FINE = .006, COARSE = .025
const TEXEL: Partial<Record<Dressed, number>> = {
  records: COARSE, books: COARSE, cubby: .013, felt: .013, velvet: .013, slats: .013, door: .013, display: .013, dark: .013,
  leather: FINE, turntable: FINE, brass: FINE, trim: FINE, shade: FINE, tray: FINE, headphones: FINE, jacket: FINE, print: FINE, glass: FINE,
}
/** Thin pieces that reach round a corner or round the room. */
const REACHING = new Set<Dressed>(["joinery", "dark", "trim", "leather", "rug", "frame", "brass", "panel", "plaster", "cubby"])

/** Collects the room's triangles in the world, then puts each surface that one shader can draw into one batch. */
class Workbench {
  readonly #paints: number[] = []
  readonly #known = new Map<Look, number>()
  readonly #piles = new Map<string, { look: Look; position: Float32Array[]; normal: Int16Array[]; uv: ArrayLike<number>[]; first: number[][]; second: number[][]; index: Uint32Array[]; count: number }>()
  readonly #names = new Map<Picture, number>()

  #paint(look: Look) {
    let at = this.#known.get(look)
    if (at === undefined) {
      const { colour = [0, 0, 0], rough = .5, glow = [0, 0, 0], metal = 0, shade = false, kind = 0, pictures } = look
      at = this.#known.size
      this.#known.set(look, at)
      const bits = new Float32Array(Uint32Array.of(kind, pictures?.[0] ? 1 : 0).buffer)
      this.#paints.push(...colour, rough, ...glow, metal, +shade, bits[0]!, bits[1]!, 0)
    }
    return at
  }
  #name(picture?: Picture) {
    if (!picture) return 0
    if (!this.#names.has(picture)) this.#names.set(picture, this.#names.size + 1)
    return this.#names.get(picture)!
  }

  /** Adds triangles standing where `matrix` puts them. `first` and `second` are what the shader needs beside the usual, four numbers a corner. */
  add(look: Look, matrix: Matrix4, position: ArrayLike<number>, normal: ArrayLike<number>, uv: ArrayLike<number> | undefined, index: ArrayLike<number> | undefined, first?: number[], second?: number[]) {
    const count = position.length / 3, m = matrix.elements, paint = this.#paint(look), key = [look.as, !!look.thin, this.#name(look.pictures?.[0]), this.#name(look.pictures?.[1])].join()
    let pile = this.#piles.get(key)
    if (!pile) this.#piles.set(key, pile = { look, position: [], normal: [], uv: [], first: [], second: [], index: [], count: 0 })
    const P = new Float32Array(count * 3), N = new Int16Array(count * 4), from = pile.count
    const [m0, m1, m2, , m4, m5, m6, , m8, m9, m10, , m12, m13, m14] = m as unknown as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number]
    for (let i = 0; i < count; i++) {
      const x = position[i * 3]!, y = position[i * 3 + 1]!, z = position[i * 3 + 2]!
      P[i * 3] = m0 * x + m4 * y + m8 * z + m12
      P[i * 3 + 1] = m1 * x + m5 * y + m9 * z + m13
      P[i * 3 + 2] = m2 * x + m6 * y + m10 * z + m14
      const nx = normal[i * 3]!, ny = normal[i * 3 + 1]!, nz = normal[i * 3 + 2]!
      const a = m0 * nx + m4 * ny + m8 * nz, b = m1 * nx + m5 * ny + m9 * nz, c = m2 * nx + m6 * ny + m10 * nz, long = Math.hypot(a, b, c) || 1
      N[i * 4] = Math.round(a / long * 32767)
      N[i * 4 + 1] = Math.round(b / long * 32767)
      N[i * 4 + 2] = Math.round(c / long * 32767)
      N[i * 4 + 3] = paint
    }
    pile.position.push(P)
    pile.normal.push(N)
    pile.uv.push(uv ?? new Float32Array(count * 2))
    if (first) pile.first.push(first)
    if (second) pile.second.push(second)
    const moved = new Uint32Array(index?.length ?? count)
    for (let i = 0; i < moved.length; i++) moved[i] = (index?.[i] ?? i) + from
    pile.index.push(moved)
    pile.count += count
  }

  /** Sorts it all. Call the result to put it on the graphics card. */
  finish() {
    const flat = (parts: ArrayLike<number>[], wide: number, count: number) => {
      const out = new Float32Array(count * wide)
      let at = 0
      for (const part of parts) { out.set(part, at); at += part.length }
      return out
    }
    const piles = [...this.#piles.values()].map(({ look, position, normal, uv, first, second, index, count }) => {
      const places = flat(position, 3, count), normals = new Int16Array(count * 4), all = new Uint32Array(index.reduce((sum, part) => sum + part.length, 0))
      let at = 0
      for (const part of normal) { normals.set(part, at); at += part.length }
      at = 0
      for (const part of index) { all.set(part, at); at += part.length }
      return { look, places, normals, uv: flat(uv, 2, count), more: [first, second].filter(parts => parts.length).map(parts => flat(parts, 4, count)), index: all, count }
    })
    const map = unfold(piles.map(({ look: { as }, places, index }) => ({ position: places, index, texel: TEXEL[as] ?? .009, most: REACHING.has(as) ? .5 : undefined })), LIGHT_MAP)
    const batches = piles.map(({ look, places, normals, uv, more, index, count }, i) => {
      const { copies, at } = map.sheets[i]!, total = count + copies.length
      const grown = <T extends Float32Array | Int16Array>(data: T, wide: number) => {
        const out = new (data.constructor as new (size: number) => T)(total * wide)
        out.set(data)
        copies.forEach((from, k) => { for (let j = 0; j < wide; j++) out[(count + k) * wide + j] = data[from * wide + j]! })
        return out
      }
      const where = grown(places, 3), seen = grown(uv, 2), flat = new Float32Array(total * 3), on = new Uint16Array(flat.buffer)
      for (let v = 0; v < total; v++) {
        flat[v * 3] = seen[v * 2]!
        flat[v * 3 + 1] = seen[v * 2 + 1]!
        on[v * 6 + 4] = Math.round(at[v * 2]! / map.width * 65535)
        on[v * 6 + 5] = Math.round(at[v * 2 + 1]! / map.height * 65535)
      }
      return { look, ...grouped(where, index, 4000, (x, y, z) => [x, y, z]), count: index.length, corners: [where, grown(normals, 4), flat, ...more.map(data => grown(data, 4))] }
    })
    return async ({ buffer, bind, pixels, layout }: Gpu) => {
      const blank = pixels(Uint8Array.of(255, 255, 255, 255), 1), two = layout("picture", "picture")
      return {
        size: [map.width, map.height] as [number, number], paints: buffer(Float32Array.from(this.#paints), STORAGE),
        batches: await Promise.all(batches.map(async ({ look: { as, thin = false, pictures }, groups, count, corners, index }): Promise<Batch> =>
          ({ as, thin, groups, count, group: bind(two, await pictures?.[0]?.view ?? blank, await pictures?.[1]?.view ?? blank), corners: corners.map(data => buffer(data, VERTEX)), index: buffer(index, INDEX) }))),
      }
    }
  }
}

/** The walls and shelves, and what stands on them. */
function build(bench: Workbench, pieces: Piece<Look>[]) {
  const here = new Matrix4()
  for (const { shape: { position: p, normal: n, uv, index }, finish: look, places = [here], tints } of pieces) {
    const count = p.length / 3, corners = (of: (i: number) => number[]) => Array.from({ length: count }, (_, i) => of(i)).flat()
    places.forEach((place, k) => {
      const [x, y, z] = [12, 13, 14].map(i => Math.fround(place.elements[i]!)) as [number, number, number], put = (first?: number[], second?: number[]) => bench.add(look, place, p, n, uv, index, first, second)
      if (tints) put(corners(() => [...light(tints[k]!), 0]))
      else if (look.as === "records") put(corners(i => [p[i * 3]!, 0, Math.abs(n[i * 3]!), 0]), corners(() => [x, y, z, 0]))
      else if (look.as === "books") put(corners(i => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!, [n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!].findIndex(v => Math.abs(v) > .5) + (n[i * 3]! + n[i * 3 + 1]! + n[i * 3 + 2]! < 0 ? 3 : 0)]), corners(() => [x, y, z, 0]))
      else put()
    })
  }
}

function builtIn(kind: Finish, { tone, glow, thin, upright, stands }: Options = {}): Look {
  const colour = tone ?? kind in CLAY ? clay(tone ?? kind as keyof typeof CLAY) : undefined
  if (kind === "wood") return { as: stands === "library" ? "cubby" : "shelf", thin, colour, kind: upright ? 1 : 0 }
  return { as: kind as Dressed, thin, colour, glow }
}

/** What the shaders need to know about one material of a file. */
type Dress = (source: Source) => Look
interface Source { kind: string; colour: Rgb; rough: number; metal: number; glow: Rgb; map?: Picture; relief?: Picture }

const METALS = new Set(["brass", "bronze"]), GLAZED = new Set(["celadon", "ivory", "coffee", "black"]), WOODS = new Set(["walnut", "edge", "reed", "ebony"]), ACROSS = new Set(["rail", "cross", "threshold", "ebony"])
const leather: Dress = ({ colour, rough, map, relief }) => ({ as: map ? "leather" : "trim", colour: map ? [1, 1, 1] : own(colour), rough, pictures: [map, relief] })
const lamp: Dress = ({ kind, colour, rough, glow, map }) => {
  if (kind === "bulb" || kind === "liner" || kind === "tape") return { as: "glow", glow }
  if (kind === "shade") return { as: "shade", glow, pictures: [map] }
  if (kind === "walnut") return { as: "tray", rough, pictures: [map] }
  if (kind === "brass" || kind === "bronze") return { as: "brass", colour: own(colour), rough, kind: kind === "bronze" ? 1 : 0 }
  return { as: "dark", colour: own(colour) }
}
const decor: Dress = ({ kind, colour, map }) => {
  if (kind === "print") return { as: "print", pictures: [map] }
  if (WOODS.has(kind)) return { as: "joinery", thin: true, colour: own(colour) }
  return { as: "dark", thin: true, colour: own(colour), kind: METALS.has(kind) ? 1 : GLAZED.has(kind) ? 2 : 0 }
}
const listening: Dress = ({ kind, colour, rough, metal, map }) =>
  ({ as: kind === "paper" || kind === "cover" ? "jacket" : "headphones", colour: own(colour), rough, metal, kind: kind === "leather" ? 1 : 0, pictures: [map] })
const deck: Dress = ({ kind, colour, rough, metal }) => ({ as: "turntable", colour: own(colour), rough, metal, kind: kind === "Veneer" ? 1 : kind === "Vinyl" ? 2 : 0 })
const entrance: Dress = ({ kind, colour, rough }) =>
  kind === "brass" ? { as: "brass", colour: own(colour), rough } : { as: "door", colour: own(colour), kind: ACROSS.has(kind) ? 1 : kind === "veneer" ? 2 : kind === "stile" ? 3 : 0 }
const nook: Dress = ({ kind, colour }) => ({ as: kind === "walnut" ? "slats" : "felt", colour: own(colour) })

/** A piece of furniture, standing at a place in the plan. */
async function stand(opening: Promise<Gpu>, bench: Workbench, name: string, [x, z]: Plan, dress: Dress, { y = 0, turn = 0 } = {}, touch?: (x: number, y: number, z: number) => void) {
  const file = await open(`/after-hours/${name}.glb`), { json, read } = file, pictures = json.textures ? await picturesIn(file) : [], made = new Map<string, Picture>()
  const pictureOf = (texture: { index: number } | undefined, srgb: boolean) => {
    if (!texture) return
    const key = `${texture.index} ${srgb}`
    if (!made.has(key)) made.set(key, hang(opening, pictures[texture.index]!, srgb))
    return made.get(key)
  }
  const looks = json.materials.map(({ extras, emissiveFactor = [0, 0, 0], emissiveTexture, extensions, normalTexture, pbrMetallicRoughness: { baseColorFactor = [1, 1, 1], baseColorTexture, roughnessFactor = 1, metallicFactor = 1 } }: GltfMaterial) => dress({
    kind: extras?.finish ?? "", colour: baseColorFactor.slice(0, 3), rough: roughnessFactor, metal: metallicFactor, map: pictureOf(emissiveTexture ?? baseColorTexture, true), relief: pictureOf(normalTexture, false),
    glow: emissiveFactor.map(v => v * (extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1)),
  }))
  const walk = (at: number, parent: Matrix4) => {
    const { mesh, children = [], translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] } = json.nodes[at]!
    const matrix = new Matrix4().compose(new Vector3(...translation), new Quaternion(...rotation), new Vector3(...scale)).premultiply(parent)
    if (mesh !== undefined) for (const { attributes: { POSITION, NORMAL, TEXCOORD_0, COLOR_0, TANGENT }, indices, material } of json.meshes[mesh]!.primitives) {
      const position = read(POSITION!), look = looks[material]!, wide = 4
      const tint = COLOR_0 === undefined ? undefined : Array.from(read(COLOR_0))
      let tangent: number[] | undefined
      if (look.as === "leather") {
        const t = read(TANGENT!), v = new Vector3()
        tangent = Array.from(t)
        for (let i = 0; i < t.length; i += wide) {
          v.set(t[i]!, t[i + 1]!, t[i + 2]!).transformDirection(matrix)
          tangent[i] = v.x
          tangent[i + 1] = v.y
          tangent[i + 2] = v.z
        }
      }
      const tinted = look.as === "planks" || look.as === "ceiling" || look.as === "trim" || look.as === "leather"
      bench.add(look, matrix, position, read(NORMAL!), TEXCOORD_0 === undefined ? undefined : read(TEXCOORD_0), read(indices), tinted ? tint ?? new Array<number>(position.length / 3 * wide).fill(1) : undefined, tangent)
      if (touch) for (let i = 0, p = new Vector3(); i < position.length; i += 3) if (position[i + 1]! <= .01) { p.set(position[i]!, position[i + 1]!, position[i + 2]!).applyMatrix4(matrix); touch(p.x, p.y, p.z) }
    }
    children.forEach(child => walk(child, matrix))
  }
  const placed = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn), new Vector3(1, 1, 1))
  for (const root of json.scenes[0]!.nodes) walk(root, placed)
}

/** Everything in the room but the piano and the Pianist, ready to draw. */
export async function furnish(opening: Promise<Gpu>) {
  await breath()
  const bench = new Workbench(), hems: Plan[] = [], flipped = { imageOrientation: "flipY" } as const
  build(bench, listeningRoom(builtIn))
  const [pines, trees] = await Promise.all([picture("/after-hours/pines.webp", flipped), picture("/winter/spruce-far-colour.webp", flipped)]), spruces = hang(opening, trees)
  build(bench, displayJacket<Look>({ as: "print", pictures: [hang(opening, pines, true)] }, builtIn("dark")))
  const { x, z } = seatPlan
  await Promise.all([
    stand(opening, bench, "banquette", [x, z], leather, { turn: -seatPlan.start * Math.PI / 180 }),
    stand(opening, bench, "lamp-table", TABLE, lamp),
    stand(opening, bench, "headphones", TABLE, listening, { y: tablePlan.height }),
    stand(opening, bench, "turntable", DECK, deck, { y: NICHE.counter }),
    stand(opening, bench, "door", [WALLS.front, doorPlan.z], entrance, { turn: -Math.PI / 2 }),
    stand(opening, bench, "rug", [RUG.x, RUG.z], ({ map }) => ({ as: "rug", shade: true, pictures: [map] })),
    stand(opening, bench, "nook", [SLATS.x, WALLS.curtains], nook),
    stand(opening, bench, "timber", [0, 0], ({ kind, map }) => kind === "floor" ? { as: "planks", colour: clay("floor"), shade: true, pictures: [map] } : { as: "ceiling", colour: clay("ceiling"), pictures: [map] }),
    stand(opening, bench, "decor", [0, 0], decor),
    stand(opening, bench, "window", [0, WALLS.curtains], ({ kind }) => {
      if (kind === "pane") return { as: "pane", glow: GLOW.night, pictures: [spruces] }
      if (kind === "velvet") return { as: "velvet", colour: clay("velvet") }
      return kind === "walnut" ? { as: "frame", thin: true, colour: clay("panel") } : { as: "dark", thin: true, colour: clay("dark") }
    }, {}, (x, _, z) => hems.push([x, z])),
  ])
  await breath()
  const finished = bench.finish()
  await breath()
  const { bytes, wide, deep } = contactShadows(hems), gpu = await opening, { batches, paints, size } = await finished(gpu)
  const opaque = batches.filter(({ as }) => as !== "glass"), glass = batches.filter(({ as }) => as === "glass")

  const send = (on: GPURenderPassEncoder, { corners, index }: Batch, runs: Run[], buffers = corners.length) => {
    for (let i = 0; i < buffers; i++) on.setVertexBuffer(i, corners[i]!)
    on.setIndexBuffer(index, "uint32")
    for (const [from, to] of runs) on.drawIndexed((to - from) * 3, 1, from * 3)
  }
  const whole = ({ count }: Batch): Run[] => [[0, count / 3]]
  return {
    paints, contact: gpu.pixels(bytes, wide, deep), size,
    /** Every surface laid out flat on the light map. */
    lay(on: GPURenderPassEncoder) {
      for (const { corners, index, count } of batches) {
        for (let i = 0; i < 3; i++) on.setVertexBuffer(i, corners[i]!)
        on.setIndexBuffer(index, "uint32")
        on.drawIndexed(count, 25)
      }
    },
    /** Only where things are. `one` picks a pipeline for surfaces that show one side, `both` for the others. */
    outline(on: GPURenderPassEncoder, { front, both }: Record<"front" | "both", GPURenderPipeline>, { planes, lightsOn = false, pane = true }: { planes?: Plane[]; lightsOn?: boolean; pane?: boolean } = {}) {
      for (const batch of opaque) {
        // The lamp's fabric lets its light through, and its bulb is the light.
        if (lightsOn && (batch.as === "glow" || batch.as === "shade") || !pane && batch.as === "pane") continue
        const runs = planes ? inView(batch.groups, planes) : whole(batch)
        if (!runs.length) continue
        on.setPipeline(batch.thin ? both : front)
        send(on, batch, runs, 1)
      }
    },
    /** Every surface that stands still, each with its own finish. `hole` stands in for the pane. */
    dress(on: GPURenderPassEncoder, pipes: Record<Dressed, GPURenderPipeline>, planes?: Plane[], hole?: GPURenderPipeline) {
      for (const batch of [...opaque, ...glass]) {
        const runs = planes ? inView(batch.groups, planes) : whole(batch)
        if (!runs.length) continue
        on.setPipeline(batch.as === "pane" && hole || pipes[batch.as])
        on.setBindGroup(1, batch.group)
        send(on, batch, runs)
      }
    },
    /** The window, where the rain runs. */
    pane(on: GPURenderPassEncoder, pipe: GPURenderPipeline) {
      for (const batch of opaque) if (batch.as === "pane") {
        on.setPipeline(pipe)
        on.setBindGroup(1, batch.group)
        send(on, batch, whole(batch))
      }
    },
  }
}
export type Room = Awaited<ReturnType<typeof furnish>>
