// The walls of the listening room with everything built into them (docs/scenes/after-hours).
import { CEILING, CORNER, corner, GLOW, NOOK, PANEL_FROM, type Plan, SLATS, WALLS, WINDOW } from "./after-hours-place"
import doorPlan from "./door.json"
import { library } from "./library"
import { recordWall } from "./record-wall"
import type { Piece, Shape } from "./shape"

/** The finishes of the walls and shelves, by the name a surface asks for. Glossy ones mirror the room; `glow` only shines. */
export type Finish = "plaster" | "panel" | "dark" | "wood" | "glass" | "display" | "records" | "books" | "glow"

/** Base colours of the finishes, display-encoded. The finishes vary them. */
export const CLAY = {
  plaster: "#a18168", panel: "#453026", dark: "#211919", ceiling: "#4c3225", floor: "#604130",
  velvet: "#52232a", wood: "#60412d", records: "#6b5b4c", metal: "#26221f",
} as const

/** A colour from CLAY (the finish's own unless `tone` names another), any glow, whether both sides show, whether wood's grain runs up, and what the wood is part of. */
export type Options = { tone?: keyof typeof CLAY, glow?: number[], thin?: boolean, upright?: boolean, stands?: "shelf" | "library" }

/** A strip of wall along a path, from `bottom` to `top`, facing into the room, which lies to the left of the way the path runs. */
function wall(path: readonly Plan[], bottom: number, top: number, inset = 0, start = 0): Shape {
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
  return { position, normal, uv, index: position.slice(0, position.length / 3).map((_, i) => i) }
}

/** How far along a path each of its points lies, in metres. */
function lengthsAlong(path: readonly Plan[]) {
  const lengths = [0]
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]))
  return lengths
}

/** The walls, the shelves and what stands on them. `finish` makes the surface for each. */
export function listeningRoom<F>(finish: (kind: Finish, options?: Options) => F) {
  const room: Piece<F>[] = []
  const put = (shape: Shape, own: F) => room.push({ shape, finish: own })

  // The plaster follows the curve of the banquette up to the ceiling.
  const { front, back, curtains, shelves } = WALLS
  const backing = finish("dark")
  const { left, right, sill, head: lintel } = WINDOW
  put(wall([[front, curtains], [right, curtains]], 0, CEILING), backing)
  put(wall([[left, curtains], [SLATS.start, curtains]], 0, CEILING), backing)
  put(wall([[right, curtains], [left, curtains]], 0, sill), backing)
  put(wall([[right, curtains], [left, curtains]], lintel, CEILING), backing)
  put(wall(NOOK, 0, CEILING), finish("plaster"))
  const panelled: Plan[] = [[back, PANEL_FROM], [back, CORNER.z], ...corner().slice(1), [front, shelves], [front, curtains]]
  const panel = finish("panel")
  put(wall(panelled.slice(0, 2), 0, CEILING), panel)
  // Cut the opening through the front wall. Keep the grain registered across the lintel.
  const { z, width, height, gap, jamb, undercut } = doorPlan
  const half = width / 2 + jamb + gap, head = height + undercut + gap + jamb
  for (const [a, b, bottom] of [[shelves, z - half, 0], [z - half, z + half, head], [z + half, curtains, 0]] as const) {
    put(wall([[front, a], [front, b]], bottom, CEILING, 0, a - shelves), panel)
  }
  const shelf = finish("wood", { stands: "shelf", thin: true }), liner = finish("wood", { upright: true, tone: "panel", stands: "shelf", thin: true })
  const glass = finish("glass")
  const shadow = finish("dark", { thin: true })
  room.push(...recordWall({
    panel, shadow, shelf, liner, glass, display: finish("display"),
    pilot: finish("glow", { glow: [.97, .417, .116] }),
    records: finish("records"),
  }))
  // Books round the corner, in walnut that darkens toward the back of each cubby.
  const wood = finish("wood", { stands: "library", thin: true }), lining = finish("wood", { tone: "panel", stands: "library", thin: true })
  room.push(...library({ panel, shadow, liner: lining, wood, books: finish("books") }))
  // The cove's glowing slot along the top of the panelling, all the way round to the curtains.
  put(wall(panelled, CEILING - .012, CEILING, .004), finish("glow", { glow: GLOW.cove }))

  return room
}
