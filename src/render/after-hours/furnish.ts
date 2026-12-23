import { BufferGeometry, Color, Euler, FrontSide, InstancedMesh, Material, Matrix4, Mesh, type Object3D, Quaternion, Vector3 } from "three"
import { DECK, GLOW, NICHE, type Plan, RUG, SLATS, TABLE, WALLS } from "../../graphics/after-hours-place"
import type { Finish } from "../../graphics/after-hours-surfaces"
import seatPlan from "../../graphics/banquette.json"
import { contactShadows } from "../../graphics/contact-shadows"
import doorPlan from "../../graphics/door.json"
import tablePlan from "../../graphics/lamp-table.json"
import { CLAY, listeningRoom, type Options } from "../../graphics/listening-room"
import { displayJacket } from "../../graphics/record-wall"
import { INDEX, STORAGE, VERTEX, type Gpu } from "../gpu"
import { grouped, inView, type Plane, type Run } from "../groups"
import { open, picture, picturesIn, type GltfMaterial } from "../world"
import type { Dressed } from "./pipelines"

type Rgb = readonly number[]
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
  pictures?: [colour?: GPUTextureView, relief?: GPUTextureView]
}
/** Everything that is drawn at once. */
interface Batch { as: Dressed; thin: boolean; group: GPUBindGroup; corners: GPUBuffer[]; index: GPUBuffer; groups: ReturnType<typeof grouped>["groups"]; count: number }

/** The Scene's colours are powers of 2.2 of display values, so a file's colours take that curve too. */
const own = (linear: Rgb) => linear.map(v => (v < .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055) ** 2.2)
const clay = (tone: keyof typeof CLAY) => [1, 3, 5].map(i => (parseInt(CLAY[tone].slice(i, i + 2), 16) / 255) ** 2.2)

/** Collects the room's triangles in the world, then puts each surface that one shader can draw into one batch. */
class Workbench {
  readonly #paints: number[] = []
  readonly #known = new Map<Look, number>()
  readonly #piles = new Map<string, { look: Look; position: number[][]; normal: Int16Array[]; uv: number[][]; first: number[][]; second: number[][]; index: Uint32Array[]; count: number }>()
  readonly #names = new Map<GPUTextureView, number>()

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
  #name(view?: GPUTextureView) {
    if (!view) return 0
    if (!this.#names.has(view)) this.#names.set(view, this.#names.size + 1)
    return this.#names.get(view)!
  }

  /** Adds triangles standing where `matrix` puts them. `first` and `second` are what the shader needs beside the usual, four numbers a corner. */
  add(look: Look, matrix: Matrix4, position: ArrayLike<number>, normal: ArrayLike<number>, uv: ArrayLike<number> | undefined, index: ArrayLike<number> | undefined, first?: number[], second?: number[]) {
    const count = position.length / 3, m = matrix.elements, paint = this.#paint(look), key = [look.as, !!look.thin, this.#name(look.pictures?.[0]), this.#name(look.pictures?.[1])].join()
    let pile = this.#piles.get(key)
    if (!pile) this.#piles.set(key, pile = { look, position: [], normal: [], uv: [], first: [], second: [], index: [], count: 0 })
    const P = new Array<number>(count * 3), N = new Int16Array(count * 4), from = pile.count
    for (let i = 0; i < count; i++) {
      const [x, y, z, a, b, c] = [position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!, normal[i * 3]!, normal[i * 3 + 1]!, normal[i * 3 + 2]!], out = [0, 0, 0]
      for (let k = 0; k < 3; k++) {
        P[i * 3 + k] = m[k]! * x + m[4 + k]! * y + m[8 + k]! * z + m[12 + k]!
        out[k] = m[k]! * a + m[4 + k]! * b + m[8 + k]! * c
      }
      const long = Math.hypot(...out) || 1
      N.set([...out.map(v => Math.round(v / long * 32767)), paint], i * 4)
    }
    pile.position.push(P)
    pile.normal.push(N)
    pile.uv.push(uv ? Array.from(uv) : new Array<number>(count * 2).fill(0))
    if (first) pile.first.push(first)
    if (second) pile.second.push(second)
    pile.index.push(Uint32Array.from(index ?? Array.from({ length: count }, (_, i) => i), i => i + from))
    pile.count += count
  }

  finish(gpu: Gpu, layout: GPUBindGroupLayout) {
    const { buffer, bind, pixels } = gpu, blank = pixels(Uint8Array.of(255, 255, 255, 255), 1)
    const flat = (parts: number[][], wide: number, count: number) => {
      const out = new Float32Array(count * wide)
      let at = 0
      for (const part of parts) { out.set(part, at); at += part.length }
      return out
    }
    const batches = [...this.#piles.values()].map(({ look, position, normal, uv, first, second, index, count }): Batch => {
      const places = flat(position, 3, count), normals = new Int16Array(count * 4), all = new Uint32Array(index.reduce((sum, part) => sum + part.length, 0))
      let at = 0
      for (const part of normal) { normals.set(part, at); at += part.length }
      at = 0
      for (const part of index) { all.set(part, at); at += part.length }
      const made = grouped(places, all, 4000, (x, y, z) => [x, y, z]), more = [first, second].filter(parts => parts.length).map(parts => flat(parts, 4, count))
      return {
        as: look.as, thin: !!look.thin, group: bind(layout, look.pictures?.[0] ?? blank, look.pictures?.[1] ?? blank), groups: made.groups, count: all.length,
        corners: [places, normals, flat(uv, 2, count), ...more].map(data => buffer(data, VERTEX)), index: buffer(made.index, INDEX),
      }
    })
    return { batches, paints: buffer(Float32Array.from(this.#paints), STORAGE) }
  }
}

/** The walls and shelves, whose shapes today's renderer shares. Its materials only carry which finish they ask for. */
function build(bench: Workbench, root: Object3D) {
  const looks = new Map<Material, Look>(), at = new Matrix4(), one = new Matrix4(), tint = new Color()
  root.updateMatrixWorld()
  root.traverse(part => {
    if (!(part instanceof Mesh)) return
    const material = part.material as Material, geometry = part.geometry as BufferGeometry
    let look = looks.get(material)
    if (!look) looks.set(material, look = material.userData as Look)
    const { position, normal, uv } = geometry.attributes as Record<string, { array: ArrayLike<number> }>, count = position!.array.length / 3
    const put = (matrix: Matrix4, first?: number[], second?: number[]) => bench.add(look, matrix, position!.array, normal!.array, uv?.array, geometry.index?.array, first, second)
    const corners = (of: (i: number) => number[]) => Array.from({ length: count }, (_, i) => of(i)).flat()
    if (!(part instanceof InstancedMesh)) return put(part.matrixWorld)
    for (let i = 0; i < part.count; i++) {
      part.getMatrixAt(i, one)
      at.multiplyMatrices(part.matrixWorld, one)
      const [x, y, z] = [12, 13, 14].map(k => Math.fround(one.elements[k]!)) as [number, number, number], p = position!.array, n = normal!.array
      if (look.as === "display") { part.getColorAt(i, tint); put(at, corners(() => [tint.r, tint.g, tint.b, 0])) }
      else if (look.as === "records") put(at, corners(i => [p[i * 3]!, 0, Math.abs(n[i * 3]!), 0]), corners(() => [x, y, z, 0]))
      else if (look.as === "books") put(at, corners(i => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!, [n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!].findIndex(v => Math.abs(v) > .5) + (n[i * 3]! + n[i * 3 + 1]! + n[i * 3 + 2]! < 0 ? 3 : 0)]), corners(() => [x, y, z, 0]))
      else put(at)
    }
  })
}

function builtIn(kind: Finish, { tone, glow, side, grain, stands }: Options = {}): Look {
  const thin = side !== FrontSide, colour = tone ?? kind in CLAY ? clay(tone ?? kind as keyof typeof CLAY) : undefined
  if (kind === "wood") return { as: stands === "library" ? "cubby" : "shelf", thin, colour, kind: grain ? 1 : 0 }
  return { as: kind as Dressed, thin, colour, glow }
}
const wrapped = (look: Look) => Object.assign(new Material(), { userData: look })

/** What the shaders need to know about one material of a file. */
type Dress = (source: Source) => Look
interface Source { kind: string; colour: Rgb; rough: number; metal: number; glow: Rgb; map?: GPUTextureView; relief?: GPUTextureView }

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
async function stand(gpu: Gpu, bench: Workbench, name: string, [x, z]: Plan, dress: Dress, { y = 0, turn = 0 } = {}, touch?: (x: number, y: number, z: number) => void) {
  const file = await open(`/after-hours/${name}.glb`), { json, read } = file, pictures = json.textures ? await picturesIn(file) : [], made = new Map<string, GPUTextureView>()
  const pictureOf = (texture: { index: number } | undefined, srgb: boolean) => {
    if (!texture) return
    const key = `${texture.index} ${srgb}`
    if (!made.has(key)) made.set(key, gpu.image(pictures[texture.index]!, { srgb }))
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
        for (let i = 0; i < t.length; i += wide) v.fromArray(t, i).transformDirection(matrix).toArray(tangent, i)
      }
      const tinted = look.as === "planks" || look.as === "ceiling" || look.as === "trim" || look.as === "leather"
      bench.add(look, matrix, position, read(NORMAL!), TEXCOORD_0 === undefined ? undefined : read(TEXCOORD_0), read(indices), tinted ? tint ?? new Array<number>(position.length / 3 * wide).fill(1) : undefined, tangent)
      if (touch) for (let i = 0, p = new Vector3(); i < position.length; i += 3) if (position[i + 1]! <= .01) { p.fromArray(position, i).applyMatrix4(matrix); touch(p.x, p.y, p.z) }
    }
    children.forEach(child => walk(child, matrix))
  }
  const placed = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, turn, 0)), new Vector3(1, 1, 1))
  for (const root of json.scenes[0]!.nodes) walk(root, placed)
}

/** Everything in the room but the piano and the Pianist, ready to draw. */
export async function furnish(gpu: Gpu, layout: GPUBindGroupLayout) {
  const { image } = gpu, bench = new Workbench(), hems: Plan[] = [], flipped = { imageOrientation: "flipY" } as const
  build(bench, listeningRoom((kind, options) => wrapped(builtIn(kind, options))))
  const [pines, trees] = await Promise.all([picture("/after-hours/pines.webp", flipped), picture("/winter/spruce-far-colour.webp", flipped)]), spruces = image(trees)
  build(bench, displayJacket(wrapped({ as: "print", pictures: [image(pines, { srgb: true })] }), wrapped(builtIn("dark", { side: FrontSide }))))
  const { x, z } = seatPlan
  await Promise.all([
    stand(gpu, bench, "banquette", [x, z], leather, { turn: -seatPlan.start * Math.PI / 180 }),
    stand(gpu, bench, "lamp-table", TABLE, lamp),
    stand(gpu, bench, "headphones", TABLE, listening, { y: tablePlan.height }),
    stand(gpu, bench, "turntable", DECK, deck, { y: NICHE.counter }),
    stand(gpu, bench, "door", [WALLS.front, doorPlan.z], entrance, { turn: -Math.PI / 2 }),
    stand(gpu, bench, "rug", [RUG.x, RUG.z], ({ map }) => ({ as: "rug", shade: true, pictures: [map] })),
    stand(gpu, bench, "nook", [SLATS.x, WALLS.curtains], nook),
    stand(gpu, bench, "timber", [0, 0], ({ kind, map }) => kind === "floor" ? { as: "planks", colour: clay("floor"), shade: true, pictures: [map] } : { as: "ceiling", colour: clay("ceiling"), pictures: [map] }),
    stand(gpu, bench, "decor", [0, 0], decor),
    stand(gpu, bench, "window", [0, WALLS.curtains], ({ kind }) => {
      if (kind === "pane") return { as: "pane", glow: GLOW.night, pictures: [spruces] }
      if (kind === "velvet") return { as: "velvet", colour: clay("velvet") }
      return kind === "walnut" ? { as: "frame", thin: true, colour: clay("panel") } : { as: "dark", thin: true, colour: clay("dark") }
    }, {}, (x, _, z) => hems.push([x, z])),
  ])
  const { batches, paints } = bench.finish(gpu, layout), { bytes, wide, deep } = contactShadows(hems)
  const opaque = batches.filter(({ as }) => as !== "glass"), glass = batches.filter(({ as }) => as === "glass")

  const send = (on: GPURenderPassEncoder, { corners, index }: Batch, runs: Run[], buffers = corners.length) => {
    for (let i = 0; i < buffers; i++) on.setVertexBuffer(i, corners[i]!)
    on.setIndexBuffer(index, "uint32")
    for (const [from, to] of runs) on.drawIndexed((to - from) * 3, 1, from * 3)
  }
  const whole = ({ count }: Batch): Run[] => [[0, count / 3]]
  return {
    paints, contact: gpu.pixels(bytes, wide, deep),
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
