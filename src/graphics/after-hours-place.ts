// Where things stand in the listening room, After Hours, and the light they share (docs/scenes/after-hours).
// The piano stands at the origin, its keys toward +z. The opening view looks in from +x, so the player's
// side (+z) is on its left and the tail (-z) on its right.
import seat from "./banquette.json"
import decor from "./decor.json"
import nook from "./nook.json"
import rug from "./rug.json"
import table from "./lamp-table.json"
import timber from "./timber.json"
import windowPlan from "./window.json"

export type Plan = readonly [x: number, z: number]

/** Height of the ceiling. */
export const CEILING = nook.height
/** Where the walls stand: x of the front (behind the opening view) and back, z of the curtained wall behind the player and of the shelved wall past the tail. */
export const WALLS = timber.walls
/** The back wall turns into the shelved wall round this corner, behind the tail. */
export const CORNER = { x: WALLS.back + timber.shelfRadius, z: WALLS.shelves + timber.shelfRadius, radius: timber.shelfRadius } as const
/** Where the panelled wood and its cove begin on the back wall. Toward the player from here, the wall is plaster. */
export const PANEL_FROM = -.82
/**
 * The record wall, unrolled in metres. The coordinate follows x on the straight, then arc length around the bend.
 * Books fill the corner's curve. The glass bay starts where the curve ends and the open shelves follow it on the
 * straight wall. Their head runs level to the crown, then turns through a quarter ellipse to the right jamb.
 */
export const NICHE = {
  left: -1, crown: 2.005, right: 3.89, spring: .79, top: 2.045,
  depth: .425, counter: .665, boards: [1.07, 1.533], thickness: .028, strip: .046,
} as const
/** Where the turntable stands on the counter, in plan. */
export const DECK = [3.052, WALLS.shelves - .199] as const
/** Three glazed doors from the left of the opening to `end`, then a walnut pier to `pierEnd`. */
export const DISPLAY = { end: 1.2, pierEnd: 1.52, doors: 3 } as const
/** Where the tree gatefold stands on the middle shelf. */
export const PRINT_AT = 2.83
/** Groups of LPs along each shelf, from the counter up. The last number is the lean in radians. */
export const STACKS = [
  [[1.57, 1.96, -.09], [2.15, 2.59, -.16], [3.512, 3.84, .055]],
  [[1.58, 1.92, .098], [1.96, 2.46, -.106], [3.145, 3.52, .144]],
  [[1.79, 2.114, .17], [2.132, 2.528, 0], [2.554, 2.94, .048]],
] as const
/**
 * Books in an open grid round the corner's curve. Its margin from the start of the panelling matches the one past
 * the open shelves, and its pier before the glass matches the one after it. It keeps the counter, both shelf lines
 * and the head of the record wall. Below the counter, two rows suit books. Two cubbies have a small downlight.
 */
export const LIBRARY = (() => {
  const start = CORNER.x - CORNER.radius * Math.PI / 2
  const from = start + (WALLS.front - NICHE.right), to = NICHE.left - (DISPLAY.pierEnd - DISPLAY.end)
  const cells = Math.round((to - from) / .41), pitch = (to - from) / cells
  const at = (i: number) => from + pitch * i
  const boards = [.07, .37, NICHE.counter, NICHE.boards[0] + NICHE.thickness, NICHE.boards[1] + NICHE.thickness, NICHE.top]
  /** Each lit cubby runs from u to u, floor to roof. */
  const lit = ([[1, 3], [cells - 2, 2]] as const).map(([i, row]) => [at(i), at(i + 1), boards[row]!, boards[row + 1]!] as const)
  return { from, to, cells, at, boards, lit, depth: NICHE.depth, thickness: NICHE.thickness, divider: .024 }
})()
/** A point on the wall in the room, from unrolled coordinates. Positive depth is behind the face. */
export function wallPoint(u: number, y: number, d: number): [number, number, number] {
  const a = Math.min(0, u - CORNER.x) / CORNER.radius
  return [Math.max(u, CORNER.x) + Math.sin(a) * (CORNER.radius + d), y, CORNER.z - Math.cos(a) * (CORNER.radius + d)]
}

/** Points round the rounded corner, from the back wall to the shelved wall. */
export function corner(from = 180, to = 270, steps = 80): Plan[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = (from + (to - from) * i / steps) * Math.PI / 180
    return [CORNER.x + CORNER.radius * Math.cos(a), CORNER.z + CORNER.radius * Math.sin(a)] as const
  })
}

/** The slatted liner starts by the curtain and turns partway around the plaster's radius. */
export const SLATS = {
  x: WALLS.back + nook.radius, start: WALLS.back + nook.radius + nook.straight,
  angle: (nook.pitch * nook.count - nook.straight) / nook.radius,
} as const

/** Begin the plaster at the cut edge of the felt, so its UVs measure from the join. */
export const NOOK: Plan[] = (() => {
  const r = nook.radius, cz = WALLS.curtains - r
  const round = Array.from({ length: 49 }, (_, i) => {
    const a = SLATS.angle + (Math.PI / 2 - SLATS.angle) * i / 48
    return [SLATS.x - r * Math.sin(a), cz + r * Math.cos(a)] as const
  })
  return [...round, [WALLS.back, PANEL_FROM]]
})()

/** The arc used by the furniture generator, in Sonata's horizontal plane. */
export const BANQUETTE: Plan[] = Array.from({ length: 33 }, (_, i) => {
  const a = (seat.start + i / 32 * seat.sweep) * Math.PI / 180
  return [seat.x - seat.radius * Math.sin(a), seat.z + seat.radius * Math.cos(a)]
})

/** The side table at the banquette's open end, and the bulb inside the lamp's pleated shade on it. */
export const TABLE = [table.x, table.z] as const
export const LAMP = [table.x + table.lampX, table.height + table.bulbHeight, table.z + table.lampZ] as const

/** Tops, feet and frame measured in the same export as the millwork. The console runs along z. */
export const { console: CONSOLE, tea: TEA_TABLE, frame: FRAME } = decor

/** The rug under the piano and the bench: its middle, and its size across the room (x) and along it (z). */
export const RUG = rug

/** The piano's case in plan, from the bass end of the keyboard round the tail to the treble end. */
export const CASE: Plan[] = [
  [-.785, .21], [-.795, -2.1], [-.71, -2.38], [-.52, -2.52], [-.285, -2.53], [-.047, -2.42], [.095, -2.1], [.132, -1.9], [.255, -1.5], [.416, -1],
  [.747, -.5], [.776, -.2], [.776, .21],
]

/** Toward the lamp from the strings. The piano's shading calls its key light SUN. */
export const SUN = (() => {
  const d = [LAMP[0], LAMP[1] - 1, LAMP[2] + .9], l = Math.hypot(...d)
  return d.map(v => v / l) as [number, number, number]
})()

/** The light enters through the parting in front of a wider fixed pane. */
export const WINDOW = windowPlan

// Trace the sun back from the treble keys to the slit, then through the reveal to the glass.
const slopeX = -.348
export const DAYLIGHT = {
  x: (WINDOW.parting[0]! + WINDOW.parting[1]!) / 2 + slopeX * WINDOW.recess,
  z: WALLS.curtains + WINDOW.recess, slopeX, slopeY: .31, reach: 6, width: .58,
}

/** The cove's slot, a little out from the panelled wall just under the ceiling, as straight pieces. It runs on round the wall behind the opening view. */
export const COVE: [Plan, Plan][] = (() => {
  const out = .1
  const path: Plan[] = [
    [WALLS.back + out, PANEL_FROM],
    ...corner(180, 270, 9).map(([x, z]) => {
      const dx = x - CORNER.x, dz = z - CORNER.z, k = (CORNER.radius - out) / CORNER.radius
      return [CORNER.x + dx * k, CORNER.z + dz * k] as const
    }),
    [WALLS.front - out, WALLS.shelves + out], [WALLS.front - out, WALLS.curtains - .05],
  ]
  return path.slice(1).map((to, i) => [path[i]!, to])
})()
export const COVE_HEIGHT = CEILING - .07

/** Each straight piece of the cove: unit direction, length, the wall it faces, where its light aims
 * (down and .35 of the way toward the wall) and its direction for averaging, which never cancels. */
export const COVE_STRIPS = COVE.map(([[x0, z0], [x1, z1]]) => {
  // From the ends as the shader writes them, to four places.
  const [ax, az, bx, bz] = [x0, z0, x1, z1].map(v => +v.toFixed(4)) as [number, number, number, number]
  const length = Math.hypot(bx - ax, bz - az), u = [(bx - ax) / length, 0, (bz - az) / length]
  const wall = [u[2]!, 0, -u[0]!]
  const aim = [wall[0]! * .35, -1, wall[2]! * .35], k = Math.hypot(aim[0]!, aim[1]!, aim[2]!)
  const sign = Math.sign(u[0]! - u[2]!)
  return { u, length, wall, aim: aim.map(v => v / k), dir: u.map(v => v * sign) }
})

/** Just below the rim at the keyboard end. From here the opening view can see both hands and the keys. */
export const PIVOT = [0, .94, -.35] as const
/** How near the camera may come to the walls, the ceiling and what stands against the walls. */
const CLEARANCE = .3

/** Distance from a point to a path, in plan. */
function toPath(path: readonly Plan[], x: number, z: number) {
  let nearest = Infinity
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1]!, [bx, bz] = path[i]!
    const dx = bx - ax, dz = bz - az
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    nearest = Math.min(nearest, Math.hypot(x - ax - dx * t, z - az - dz * t))
  }
  return nearest
}

/**
 * Room round a point in plan: how far it is from the walls and from what stands against them. Furniture counts
 * all the way up to the ceiling, so the camera never hops over its edge, nearer then farther.
 */
function room(x: number, z: number) {
  const { front, back, curtains, shelves } = WALLS
  // The curtains hang a little out from their wall.
  let free = Math.min(x - back, front - x, z - shelves, curtains - .15 - z)
  if (x < CORNER.x && z < CORNER.z) free = Math.min(free, CORNER.radius - Math.hypot(x - CORNER.x, z - CORNER.z))
  const consoleGap = Math.hypot(
    Math.max(0, Math.abs(x - CONSOLE.x) - CONSOLE.halfDepth),
    Math.max(0, Math.abs(z - CONSOLE.z) - CONSOLE.halfWidth),
  )
  return Math.min(free, consoleGap, toPath(BANQUETTE, x, z) - seat.depth,
    Math.hypot(x - TABLE[0], z - TABLE[1]) - table.radius,
    Math.hypot(x - TEA_TABLE.x, z - TEA_TABLE.z) - TEA_TABLE.radius)
}

/** Steps round the pivot at which the room's reach is measured. */
const AROUND = 360
let around: Float64Array | undefined

/**
 * How far the camera can stand from the pivot in plan, all round it, before it comes too near the room.
 * Eased round the ends of what stands in the way, never past it, so the camera glides in instead of jumping.
 */
function measureAround() {
  const raw = Array.from({ length: AROUND }, (_, i) => {
    const yaw = i / AROUND * Math.PI * 2, dx = Math.sin(yaw), dz = Math.cos(yaw)
    let t = 0
    for (let step = 0; step < 60; step++) {
      const free = room(PIVOT[0] + dx * t, PIVOT[2] + dz * t) - CLEARANCE
      if (free < .002) break
      t += free
    }
    return t
  })
  const width = 5, at = (values: number[], i: number) => values[(i + AROUND) % AROUND]!
  const nearest = raw.map((_, i) => Math.min(...Array.from({ length: 2 * width + 1 }, (_, k) => at(raw, i + k - width))))
  return Float64Array.from(nearest, (_, i) => {
    let sum = 0
    for (let k = -width; k <= width; k++) sum += at(nearest, i + k)
    return sum / (2 * width + 1)
  })
}

/** How far the camera can back away from the pivot in a direction before it comes too near the room or the ceiling. */
export function reach([dx, dy, dz]: readonly [number, number, number]) {
  around ??= measureAround()
  const flat = Math.hypot(dx, dz)
  const step = (Math.atan2(dx, dz) / (Math.PI * 2) * AROUND + AROUND) % AROUND
  const i = Math.floor(step), k = step - i
  const plan = around[i]! * (1 - k) + around[(i + 1) % AROUND]! * k
  return Math.min(flat > 1e-6 ? plan / flat : Infinity, dy > 0 ? (CEILING - CLEARANCE - PIVOT[1]) / dy : Infinity)
}

/** Whether a point in plan lies inside a closed outline. */
function inside(outline: readonly Plan[], x: number, z: number) {
  let crossings = 0
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, az] = outline[i]!, [bx, bz] = outline[j]!
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) crossings++
  }
  return crossings % 2 === 1
}

/** 1 at `near` or closer, falling smoothly to 0 at `far`. */
function fade(near: number, far: number, distance: number) {
  const t = Math.min(1, Math.max(0, (distance - near) / (far - near)))
  return 1 - t * t * (3 - 2 * t)
}

/**
 * Behind the tail the shelves leave no room to stand back, so the camera rises over the rim
 * and looks down the strings instead of facing the case from a few centimetres away.
 */
export function lowest(x: number, z: number) {
  return 1.3 * fade(.35, 1, inside(CASE, x, z) ? 0 : toPath([...CASE, CASE[0]!], x, z))
}

const linear = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
const scaled = (hex: string, k: number) => linear(hex).map(v => v * k)

/** Colours of the light, in linear light. The sheet's cream for the lamp, its amber for the cove. */
export const GLOW = {
  cove: scaled("#ffb668", 1.65),
  night: scaled("#12325b", .6),
}

/** Dimensions in x, y, z. Each probe stores the incoming light on six sides. */
export const BOUNCE_GRID = [22, 9, 17] as const
