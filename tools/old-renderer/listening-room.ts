// The walls of the listening room with everything built into them (docs/scenes/after-hours).
import { BufferGeometry, Float32BufferAttribute, FrontSide, Group, type Material, Mesh, type Side } from "three"
import { CEILING, CORNER, corner, GLOW, NOOK, PANEL_FROM, type Plan, SLATS, WALLS, WINDOW } from "../../src/graphics/after-hours-place"
import type { Finish } from "./after-hours-surfaces"
import doorPlan from "../../src/graphics/door.json"
import { library } from "./library"
import { recordWall } from "./record-wall"

/** Base colours of the finishes, display-encoded. The finishes vary them. */
export const CLAY = {
  plaster: "#a18168", panel: "#453026", dark: "#211919", ceiling: "#4c3225", floor: "#604130",
  velvet: "#52232a", wood: "#60412d", records: "#6b5b4c", metal: "#26221f",
} as const

/** A colour from CLAY (the finish's own unless `tone` names another), any glow, contact shadow, the way wood's grain runs in GLSL, and what the wood is part of. */
export type Options = { tone?: keyof typeof CLAY, glow?: number[], contact?: boolean, side?: Side, grain?: string, stands?: "shelf" | "library" }

/** A strip of wall along a path, from `bottom` to `top`, facing into the room, which lies to the left of the way the path runs. */
function wall(path: readonly Plan[], bottom: number, top: number, inset = 0, start = 0) {
  const position: number[] = [], normal: number[] = [], uv: number[] = []
  const lengths = lengthsAlong(path)
  const inward = path.map((_, i) => {
    const a = path[Math.max(0, i - 1)]!, b = path[Math.min(path.length - 1, i + 1)]!
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz)
    return [-dz / l, dx / l] as const
  })
  const at = (i: number, y: number) => [path[i]![0] + inward[i]![0] * inset, y, path[i]![1] + inward[i]![1] * inset]
  const facing = (i: number) => [inward[i]![0], 0, inward[i]![1]]
  for (let i = 0; i < path.length - 1; i++) {
    const [a, b, c, d] = [at(i, bottom), at(i + 1, bottom), at(i + 1, top), at(i, top)]
    position.push(...a!, ...b!, ...c!, ...a!, ...c!, ...d!)
    normal.push(...facing(i), ...facing(i + 1), ...facing(i + 1), ...facing(i), ...facing(i + 1), ...facing(i))
    const [u, v] = [start + lengths[i]!, start + lengths[i + 1]!]
    uv.push(u, bottom, v, bottom, v, top, u, bottom, v, top, u, top)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3))
  geometry.setAttribute("normal", new Float32BufferAttribute(normal, 3))
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2))
  return geometry
}

/** How far along a path each of its points lies, in metres. */
function lengthsAlong(path: readonly Plan[]) {
  const lengths = [0]
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]))
  return lengths
}

/** The walls, the shelves and what stands on them. `finish` makes the surface for each. */
export function listeningRoom(finish: (kind: Finish, options?: Options) => Material) {
  const room = new Group()
  const put = (geometry: BufferGeometry, material: Material) => {
    const mesh = new Mesh(geometry, material)
    room.add(mesh)
    return mesh
  }

  // The plaster follows the curve of the banquette up to the ceiling.
  const inside = { side: FrontSide as Side }
  const { front, back, curtains, shelves } = WALLS
  const backing = finish("dark", inside)
  const { left, right, sill, head: lintel } = WINDOW
  put(wall([[front, curtains], [right, curtains]], 0, CEILING), backing)
  put(wall([[left, curtains], [SLATS.start, curtains]], 0, CEILING), backing)
  put(wall([[right, curtains], [left, curtains]], 0, sill), backing)
  put(wall([[right, curtains], [left, curtains]], lintel, CEILING), backing)
  put(wall(NOOK, 0, CEILING), finish("plaster", inside))
  const panelled: Plan[] = [[back, PANEL_FROM], [back, CORNER.z], ...corner().slice(1), [front, shelves], [front, curtains]]
  const panel = finish("panel", inside)
  put(wall(panelled.slice(0, 2), 0, CEILING), panel)
  // Cut the opening through the front wall. Keep the grain registered across the lintel.
  const { z, width, height, gap, jamb, undercut } = doorPlan
  const half = width / 2 + jamb + gap, head = height + undercut + gap + jamb
  for (const [a, b, bottom] of [[shelves, z - half, 0], [z - half, z + half, head], [z + half, curtains, 0]] as const) {
    put(wall([[front, a], [front, b]], bottom, CEILING, 0, a - shelves), panel)
  }
  const shelf = finish("wood", { stands: "shelf" }), liner = finish("wood", { grain: "vUv.yx", tone: "panel", stands: "shelf" })
  const glass = finish("glass", inside)
  const shadow = finish("dark")
  room.add(recordWall({
    panel, shadow, shelf, liner, glass, display: finish("display", inside),
    pilot: finish("glow", { glow: [.97, .417, .116], side: FrontSide }),
    records: finish("records", inside),
  }))
  // Books round the corner, in walnut that darkens toward the back of each cubby.
  const wood = finish("wood", { stands: "library" }), lining = finish("wood", { tone: "panel", stands: "library" })
  room.add(library({ panel, shadow, liner: lining, wood, books: finish("books", inside) }))
  // The cove's glowing slot along the top of the panelling, all the way round to the curtains.
  put(wall(panelled, CEILING - .012, CEILING, .004), finish("glow", { glow: GLOW.cove, side: FrontSide }))

  return room
}
