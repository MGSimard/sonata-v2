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
const box = (a: number, b: number, c: number, d: number) => `vec4(${[a, b, c, d].map(v => v.toFixed(3)).join(",")})`
const puckAt = ([a, b, , roof]: readonly number[]) => vec3(wallPoint((a! + b!) / 2, roof! - LIBRARY.thickness - .012, .025))
const libraryBox = box(LIBRARY.from, LIBRARY.to, LIBRARY.boards[0]! - LIBRARY.thickness, LIBRARY.boards.at(-1)!)
const libraryGlsl = () => `
bool inBox(vec2 q, vec4 b) { return q.x > b.x && q.x < b.y && q.y > b.z && q.y < b.w; }
// A small downlight behind the front lip of a cubby, grazing down the spines.
float puck(vec3 p, vec3 n, vec3 at) {
  vec3 d = at - p;
  float r2 = dot(d, d);
  vec3 l = d * inversesqrt(r2);
  return max(dot(n, l), 0.) * smoothstep(.15, .5, l.y) / (r2 + .02);
}
// Inside the book grid the cove reaches only the front of each cubby. Two cubbies have their own small light.
vec3 libraryLight(vec3 p, vec3 n, vec3 cove, vec2 shelf) {
  vec2 q = vec2(shelf.x, p.y);
  vec3 c = cove * (1. - .94 * smoothstep(.0, .06, shelf.y));
  ${LIBRARY.lit.map(cell => `if (inBox(q, ${box(...cell)})) c += 1.1 * SHELF_LIGHT * puck(p, n, ${puckAt(cell)});`).join("\n  ")}
  return c;
}`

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
const fine = (c: readonly number[]) => `vec3(${c.map(v => v.toFixed(6)).join(",")})`
const vec3 = (c: readonly number[]) => `vec3(${c.map(v => v.toFixed(4)).join(",")})`
const scaled = (hex: string, k: number) => linear(hex).map(v => v * k)

// A point in the shaft projects onto the depth map at the same place as
// the patch it illuminates. The curtain edges, lid and furniture break up both.
export const SUNRISE = `
uniform highp sampler2D sunDepth, playerDepth;
uniform float uDawn;
const vec3 MORNING = vec3(${DAYLIGHT.slopeX}, ${DAYLIGHT.slopeY}, 1.);
const vec3 GLASS = vec3(${DAYLIGHT.x}, 0., ${DAYLIGHT.z});
const vec3 BEAM_SIZE = vec3(${DAYLIGHT.width}, ${CEILING}, ${DAYLIGHT.reach.toFixed(1)});
vec3 onPane(vec3 p) {
  float depth = GLASS.z - p.z;
  return vec3(p.xy - GLASS.xy + depth * MORNING.xy, depth) / BEAM_SIZE + vec3(.5, 0., 0.);
}
float sunshine(vec3 q) {
  if (any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.)))) return 0.;
  return step(q.z, min(textureLod(sunDepth, q.xy, 0.).r, textureLod(playerDepth, q.xy, 0.).r));
}`

const SUNLIGHT = `
uniform int sunTaps, shaftSteps;
float sunlit(vec3 p, vec3 n) {
  vec3 q = onPane(p + n * .004);
  if (abs(q.x - .5) > .39 || q.y > 1. || q.z <= 0.) return 0.;
  // The solar disc blurs the edge farther into the room.
  float r = .0015 + .024 * q.z;
  float lit = 0.;
  for (int i = 0; i < sunTaps; i++) {
    float a = float(i) * 2.39996;
    vec2 d = vec2(cos(a), sin(a)) * r * sqrt(float(i) / float(sunTaps - 1));
    // Move the receiver along its tangent plane for each tap on the solar disc.
    float slope = dot(d, n.xy) / max(.12, dot(n, MORNING));
    lit += sunshine(q + vec3(d, slope - .005) / BEAM_SIZE);
  }
  return lit / float(sunTaps);
}
// Only integrate the part of the sight line inside the narrow shaft. Stop
// at the visible surface, so a hand or the edge of the case cuts off the haze.
vec3 sunShaft(vec3 eye, vec3 toSurface) {
  if (uDawn <= 0.) return vec3(0.);
  vec3 from = onPane(eye), delta = onPane(eye + toSurface) - from;
  vec2 t = (vec2(.18, .82) - from.x) / (abs(delta.x) < 1e-5 ? 1e-5 : delta.x);
  float start = max(0., min(t.x, t.y)), end = min(1., max(t.x, t.y));
  if (end <= start) return vec3(0.);
  float density = 0.;
  float offset = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
  for (int i = 0; i < shaftSteps; i++) {
    vec3 q = from + delta * mix(start, end, (float(i) + offset) / float(shaftSteps));
    float veil = (1. - smoothstep(.12, .32, abs(q.x - .5))) * (1. - .74 * q.z);
    veil *= smoothstep(.035, .25, q.y) * (1. - smoothstep(.84, .94, q.y));
    density += sunshine(q) * veil * (.78 + .15 * sin(51. * q.y + q.x * 8.) + .07 * cos(183. * q.y));
  }
  float forward = max(0., dot(normalize(toSurface), normalize(MORNING)));
  float air = length(toSurface) * (end - start) * density / float(shaftSteps);
  return uDawn * vec3(.223, .107, .034) * (1. - exp(-air * (.93 + .8 * pow(forward, 6.))));
}`

/** Colours of the light, in linear light. The sheet's cream for the lamp, its amber for the cove. */
export const GLOW = {
  cove: scaled("#ffb668", 1.65),
  night: scaled("#12325b", .6),
}

/** Dimensions in x, y, z. Each probe stores the incoming light on six sides. */
export const BOUNCE_GRID = [22, 9, 17] as const

// Everything in the room shares these lights. Colours are linear light; objects store display-encoded colours.
// The piano and bench occupy this box. Each height stores two horizontal
// slices, one for each sign of the three axes.
export const PIANO_GRID = [48, 48, 80] as const
export const PIANO_BOX = `
const vec3 grid = vec3(${PIANO_GRID.join(", ")});
const vec3 lower = vec3(-.9, -.02, -2.8), extent = vec3(1.8, 2.2, 3.8);
`

export const ROOM = `
${SUNRISE}
${SUNLIGHT}
uniform float uElectric;
const vec3 LAMP = ${vec3(LAMP)};
// The piano's shading calls its key light SUN. Here that is the lamp, seen from the strings.
const vec3 SUN = ${vec3(SUN)};
#define BULB (${vec3(scaled("#ffdaa9", 1.95))} * uElectric)
const vec3 COVE_LIGHT = ${vec3(scaled("#ffd197", 1.32))};
const vec3 NIGHT = ${vec3(scaled("#5477ae", .22))};
const vec3 WINDOW = vec3(${((WINDOW.parting[0]! + WINDOW.parting[1]!) / 2).toFixed(3)}, 1.3, ${(WALLS.curtains - .05).toFixed(3)});
uniform highp samplerCube bulbDepth;
uniform highp sampler2D bounce, morningBounce;
uniform int shadowSteps, shadowRays, shadeTaps;
const int COVES = ${COVE.length};
#ifdef PIANO_LIGHTING
// Fixed bounds let the bake use constant strip coordinates.
const int coveCount = COVES, lampSearch = 8, lampTaps = 20;
#else
uniform int coveCount, lampSearch, lampTaps;
#endif
const vec3 COVE_A[COVES] = vec3[](${COVE.map(([[x, z]]) => vec3([x, COVE_HEIGHT, z])).join(",")});
// Each strip's direction and length, the wall it faces, the way the slot aims, and its direction for
// averaging (every run turns between +x and -z, so the sign keeps them from cancelling).
const vec3 COVE_U[COVES] = vec3[](${COVE_STRIPS.map(s => fine(s.u)).join(",")});
const float COVE_LEN[COVES] = float[](${COVE_STRIPS.map(s => s.length.toFixed(5)).join(",")});
const vec3 COVE_WALL[COVES] = vec3[](${COVE_STRIPS.map(s => fine(s.wall)).join(",")});
const vec3 COVE_AIM[COVES] = vec3[](${COVE_STRIPS.map(s => fine(s.aim)).join(",")});
const vec3 COVE_DIR[COVES] = vec3[](${COVE_STRIPS.map(s => fine(s.dir)).join(",")});
// The run along the wall behind the opening view is dimmer: it is there for the lacquer to mirror.
const float COVE_W[COVES] = float[](${COVE.map(([[ax], [bx]]) => (ax > WALLS.front - .2 && bx > WALLS.front - .2 ? ".35" : "1.")).join(",")});
const vec3 SHELF_LIGHT = ${vec3(scaled("#ffcc98", .232))};
const vec2 BEND = vec2(${CORNER.x.toFixed(3)}, ${CORNER.z.toFixed(3)});
const float RADIUS = ${CORNER.radius.toFixed(3)};
vec3 toLight(vec3 c) { return pow(max(c, vec3(0.)), vec3(2.2)); }
vec3 toDisplay(vec3 c) { return pow(max(c, vec3(0.)), vec3(1. / 2.2)); }
vec3 atmosphere(vec3 c, vec3 fromEye) {
  if (uDawn <= 0.) return c;
  return toDisplay(toLight(c) + sunShaft(cameraPosition, fromEye));
}

// The extended source softens the shadow as it moves away from the blocker.
float lampVisibility(vec3 p, vec3 n) {
  // Every use of the lamp's light scales with BULB, which is dark at sunrise.
  if (uElectric <= 0.) return 1.;
  vec3 delta = p - LAMP;
  float dist = length(delta);
  if (dist < .19) return 1.;
  vec3 ray = delta / dist;
  if (dot(n,ray) >= 0.) return 0.;
  vec3 tangent = normalize(cross(ray, abs(ray.y) < .93 ? vec3(0., 1., 0.) : vec3(1., 0., 0.)));
  vec3 bitangent = cross(ray, tangent);
  // Search both sides of an edge. A single centre sample leaves the lit half of the penumbra sharp.
  const mat2 turn = mat2(-.73737, .67549, -.67549, -.73737);
  vec2 tap = vec2(1., 0.);
  float spread = .004;
  float slope = max(.22, -dot(ray,n));
  for (int i = 0; i < lampSearch; i++) {
    vec3 offset = (tap.x * tangent + tap.y * bitangent) * (.013 * float(i));
    float hit = textureLod(bulbDepth, ray + offset, 0.).r;
    float receiver = dist * (1. + dot(offset,n) / slope);
    if (hit > .01 && receiver > hit)
      spread = max(spread, .104 * (1. / max(hit,.24) - 1. / receiver));
    tap = turn * tap;
  }
  spread = min(spread, .12);
  float lit = 0.;
  float rotation = 6.283185 * fract(dot(floor(ray * 640.),vec3(.06711,.00584,.317)));
  tap = vec2(cos(rotation),sin(rotation));
  for (int i = 0; i < lampTaps; i++) {
    vec3 offset = (tap.x * tangent + tap.y * bitangent) * spread * sqrt((float(i) + .5) / float(lampTaps));
    float hit = textureLod(bulbDepth, ray + offset, 0.).r;
    // Project the neighbouring sample back onto the receiving plane.
    float receiver = dist * (1. + dot(offset,n) / slope);
    float bias = .003 + .003 * dist;
    lit += hit < .01 ? 1. : smoothstep(receiver - 2. * bias, receiver - bias, hit);
    tap = turn * tap;
  }
  return lit / float(lampTaps);
}

// The lower and upper rims are 105 and 129 mm from the bulb, with radii 192 and 110 mm.
float transmission(float vertical) {
  float opening = max(1. - smoothstep(-.56, -.40, vertical), smoothstep(.70, .82, vertical));
  return mix(.31, 1., opening);
}

vec3 lampLight(vec3 p, vec3 n, float visibility) {
  vec3 d = LAMP - p;
  float r2 = dot(d, d);
  vec3 l = d * inversesqrt(max(r2, .00001));
  float cosine = dot(n,l);
  if (cosine <= 0.) return vec3(0.);
  return BULB * transmission(-l.y) * visibility * cosine / (r2 + .02);
}


// The furniture against the walls as plain solids, a centimetre inside the real pieces. They shade the
// cove's wash and the light bounced round the room. The lamp's own shadows come from its depth map.
float solidBox(vec3 p, vec3 size) {
  vec3 q = abs(p) - size;
  return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.);
}
float solidDisc(vec3 p, float radius, float bottom, float top) {
  vec2 d = vec2(length(p.xz) - radius, abs(p.y - .5 * (bottom + top)) - .5 * (top - bottom));
  return min(max(d.x, d.y), 0.) + length(max(d, 0.));
}
float entryFurniture(vec3 p) {
  vec3 c = p - vec3(${CONSOLE.x.toFixed(3)}, 0., ${CONSOLE.z.toFixed(3)});
  float d = solidBox(c - vec3(0., .736, 0.), vec3(${(CONSOLE.halfDepth - .01).toFixed(3)}, .024, ${(CONSOLE.halfWidth - .01).toFixed(3)}));
  d = min(d, solidDisc(vec3(c.x, c.y, abs(c.z) - ${CONSOLE.legOffset.toFixed(3)}), .11, 0., .72));
  // The frame's mouldings stand 46 mm off the wall round a recessed mount.
  vec3 f = p - vec3(${(WALLS.front - .024).toFixed(3)}, ${FRAME.height.toFixed(3)}, ${CONSOLE.z.toFixed(3)});
  d = min(d, max(solidBox(f, vec3(.022, ${(FRAME.halfHeight - .005).toFixed(3)}, ${(FRAME.halfWidth - .005).toFixed(3)})),
    -solidBox(f, vec3(.1, ${(FRAME.halfHeight - .045).toFixed(3)}, ${(FRAME.halfWidth - .045).toFixed(3)}))));
  return d;
}
float seatFurniture(vec3 p) {
  vec3 t = p - vec3(${TEA_TABLE.x.toFixed(3)}, 0., ${TEA_TABLE.z.toFixed(3)});
  float d = min(solidDisc(t, ${(TEA_TABLE.radius - .01).toFixed(3)}, .5, .535), solidDisc(t, .02, 0., .5));
  vec3 l = p - vec3(${TABLE[0].toFixed(3)}, 0., ${TABLE[1].toFixed(3)});
  d = min(d, min(solidDisc(l, ${(table.radius - .01).toFixed(3)}, ${(table.height - .04).toFixed(3)}, ${(table.height - .005).toFixed(3)}), solidDisc(l, ${table.base.toFixed(3)}, 0., ${table.height.toFixed(3)})));
  // The banquette: a tall back round the outside of the arc and the seat inside it.
  vec2 r = p.xz - vec2(${seat.x.toFixed(3)}, ${seat.z.toFixed(3)});
  float radius = length(r);
  float beyond = max(abs(atan(-r.x, r.y) - ${((seat.start + seat.sweep / 2) * Math.PI / 180).toFixed(4)}) - ${(seat.sweep / 2 * Math.PI / 180).toFixed(4)}, 0.) * radius;
  float back = max(max(radius - ${(seat.radius - .01).toFixed(3)}, ${(seat.radius - .24).toFixed(3)} - radius), abs(p.y - .44) - .44);
  float cushion = max(max(radius - ${(seat.radius - .2).toFixed(3)}, ${(seat.radius - seat.depth + .01).toFixed(3)} - radius), abs(p.y - .21) - .21);
  float banquette = min(back, cushion);
  return min(d, beyond > 0. ? length(vec2(beyond, max(banquette, 0.))) : banquette);
}

// Lower bounds on distance to the two groups, including the entire banquette
// circle. A distance beyond the requested limit cannot change the result.
float entryBound(vec3 p) {
  return max(${(CONSOLE.x - CONSOLE.halfDepth).toFixed(3)} - p.x,
    max(p.y - ${(FRAME.height + FRAME.halfHeight).toFixed(3)}, abs(p.z - ${CONSOLE.z.toFixed(3)}) - ${CONSOLE.halfWidth.toFixed(3)}));
}
float seatBound(vec3 p) {
  return max(p.y - .88, max(abs(p.x - ${seat.x.toFixed(3)}), abs(p.z - ${seat.z.toFixed(3)})) - ${seat.radius.toFixed(3)});
}
float furniture(vec3 p, float limit) {
  float d = limit;
  if (entryBound(p) < limit) d = min(d, entryFurniture(p));
  if (seatBound(p) < limit) d = min(d, seatFurniture(p));
  return d;
}

// How much of the way from p to a point of light is clear of the furniture, with a soft edge.
float furnitureShadow(vec3 p, vec3 to) {
  vec3 d = to - p;
  float len = length(d), lit = 1., t = .03;
  d /= len;
  for (int i = 0; i < shadowSteps; i++) {
    // Outside the penumbra the only use of h is to advance by at most .3 m.
    float h = furniture(p + d * t, max(.3, t * lit / 3.5 + .0001));
    lit = min(lit, 3.5 * h / t);
    t += clamp(h, .012, .3);
    if (lit < .01 || t > len) break;
  }
  return clamp(lit, 0., 1.);
}

// How much of the room's bounced light reaches p past the furniture beside it.
float furnitureShade(vec3 p, vec3 n) {
  float hidden = 0.;
  for (int i = 0; i < shadeTaps; i++) {
    float h = .04 + .12 * float(i * i);
    hidden += (1. - .3 * float(i)) * (h - clamp(furniture(p + n * h, h), 0., h)) / h;
  }
  return clamp(1. - .36 * hidden, .12, 1.);
}


vec3 coveLight(vec3 p, vec3 n) {
  float sum = 0., lines = 0.;
  vec3 centre = vec3(0.), along = vec3(0.);
  for (int i = 0; i < coveCount; i++) {
    // One straight piece of the strip, sent down and toward its wall, in closed form.
    vec3 a = COVE_A[i], u = COVE_U[i], d = a - p;
    float len = COVE_LEN[i], t = dot(d, u), c = dot(d, d), h = max(c - t * t, 1e-4);
    float r0 = sqrt(max(c, .0001)), r1 = sqrt(max(len * len + 2. * t * len + c, .0001));
    float e = (dot(n, d) * ((len + t) / r1 - t / r0) - dot(n, u) * ((t * len + c) / r1 - c / r0)) / h;
    // The slot faces down and a little toward its wall, judged from its nearest point.
    vec3 q = a + u * clamp(-t, 0., len), toSlot = q - p;
    float far = length(toSlot);
    float aim = max(dot(-toSlot / far, COVE_AIM[i]), 0.);
    float spill = 1. - smoothstep(.18, 1.45, max(dot(toSlot, COVE_WALL[i]), 0.));
    float line = COVE_W[i] * max(e, 0.) * aim * sqrt(aim) * mix(.18, 1., spill);
    // The washed wall sends some of the light back up across the ceiling, brightest just over the slot.
    sum += line + .5 * COVE_W[i] * max(-n.y, 0.) * exp(-far * 2.2);
    lines += line;
    centre += line * q;
    along += line * COVE_DIR[i];
  }
  // The slot is long, so a piece of furniture under it casts a soft wedge rather than a column.
  // Look toward where the runs light p from, weighted by how much each gives, and to either side along them.
  // The grand sits clear of the perimeter furniture. Keep its own lamp
  // shadows, but skip tracing the cove through the tables and banquette.
  #ifndef PIANO_LIGHTING
  if (lines > 1e-4 && furniture(p, 1.6) < 1.6) {
    vec3 from = p + n * .02, nearest = centre / lines;
    vec3 spread = .38 * (nearest.y - p.y) * normalize(along + vec3(1e-6, 0., 0.));
    float shadow = 0.;
    for (int i = 0; i < shadowRays; i++) {
      vec3 to = nearest + float(i - 2) * spread;
      float weight = i == 2 ? .28 : i == 1 || i == 3 ? .2 : .16;
      shadow += weight * furnitureShadow(from, to);
    }
    sum *= shadow;
  }
  #endif
  // The top few centimetres of wood catch the light bouncing off the slot.
  float top = exp(-max(${CEILING.toFixed(3)} - p.y, 0.) * 22.) * (1. - abs(n.y));
  float lit = max(1. - smoothstep(-1.1, -.9, p.z), smoothstep(4., 4.3, p.x));
  return COVE_LIGHT * (sum + 9. * top * lit);
}

// The lamps sit behind the lip of the opening. Each board shelters the bay below.
vec2 panelPosition(vec3 p) {
  vec2 radial = vec2(min(p.x - BEND.x, 0.), p.z - BEND.y);
  return vec2(max(BEND.x, p.x) + RADIUS * atan(radial.x, -radial.y), length(radial) - RADIUS);
}
float panelRoof(float u) {
  float t = max(0., (u - ${NICHE.crown}) / ${(NICHE.right - NICHE.crown).toFixed(3)});
  return ${NICHE.spring} + ${(NICHE.top - NICHE.spring).toFixed(3)} * sqrt(max(0., 1. - t * t));
}
${libraryGlsl()}
vec3 panelLight(vec3 p, vec3 n) {
  vec3 cove = coveLight(p, n);
  // The book grid lies on the corner's curve.
  if (p.z < BEND.y && p.x < BEND.x) {
    vec2 shelf = panelPosition(p);
    if (shelf.y > -.04 && inBox(vec2(shelf.x, p.y), ${libraryBox})) return libraryLight(p, n, cove, shelf);
  }
  if (p.z > BEND.y || p.y < ${NICHE.counter - .001} || p.y > ${NICHE.top}) return cove;
  vec2 along = panelPosition(p);
  float u = along.x, depth = along.y;
  if (u < ${NICHE.left.toFixed(3)} || u > ${NICHE.right.toFixed(3)} || depth < -.04) return cove;
  float roof = panelRoof(u);
  if (p.y > roof) return cove;
  float board = p.y < ${NICHE.boards[0]} ? ${NICHE.boards[0]} : p.y < ${NICHE.boards[1]} ? ${NICHE.boards[1]} : roof;
  float strip = min(roof, board);
  vec2 inward = normalize(vec2(max(BEND.x - p.x, 0.), BEND.y - p.z));
  float offset = depth - ${NICHE.strip};
  vec3 d = vec3(inward.x * offset, strip - p.y, inward.y * offset);
  float aim = smoothstep(-.08, .024, offset) * smoothstep(.0, .046, d.y);
  aim *= (1. - .93 * smoothstep(.15, .44, depth)) * smoothstep(.0, .25, roof - min(board, ${NICHE.boards[1]}));
  float shade = smoothstep(.0, .06, depth);
  float light = 2. * max(dot(n, d), 0.) / (dot(d, d) + .004);
  float rim = exp(-pow(abs(depth - .019) * 17., 2.)) * max(n.y, 0.);
  return cove * (1. - .94 * shade) + SHELF_LIGHT * (aim * light + 4. * rim);
}

// A little of the night comes in through the gap in the curtains.
vec3 windowLight(vec3 p, vec3 n) {
  vec3 d = WINDOW - p;
  float r2 = dot(d, d);
  vec3 l = d * inversesqrt(r2);
  float aperture = max(dot(n, l), 0.) * max(l.z, 0.) / (r2 + .3);
  if (uDawn <= 0.) return NIGHT * aperture;
  vec3 sky = vec3(4.4, 3.7, 3.35) * aperture;
  float beam = max(dot(n, normalize(MORNING)), 0.) * sunlit(p, n);
  return mix(NIGHT * aperture, sky + vec3(16., 7.6, 3.18) * beam, uDawn);
}

// Light straight from the lamp, the cove, the shelf strips and the window.
vec3 directLight(vec3 p, vec3 n, float visibility) {
  vec3 electric = uElectric > 0. ? uElectric * panelLight(p, n) : vec3(0.);
  return lampLight(p, n, visibility) + electric + windowLight(p, n);
}

// Each horizontal slice occupies one row of the atlas. Interpolate between heights
// and combine the three incoming hemispheres that face the surface.
vec3 incoming(highp sampler2D field, vec3 p, vec3 sides, vec3 weight) {
  const vec2 tiles = vec2(6., ${BOUNCE_GRID[1]}.);
  vec2 uv = (p.xz + vec2(0., floor(p.y))) / tiles;
  vec3 a = textureLod(field, uv + vec2(sides.x / 6., 0.), 0.).rgb;
  vec3 b = textureLod(field, uv + vec2(sides.y / 6., 0.), 0.).rgb;
  vec3 c = textureLod(field, uv + vec2(sides.z / 6., 0.), 0.).rgb;
  return a * weight.x + b * weight.y + c * weight.z;
}
vec3 fillLight(vec3 p, vec3 n) {
  const vec3 lo = vec3(${WALLS.back}, 0., ${WALLS.shelves});
  const vec3 hi = vec3(${WALLS.front}, ${CEILING}, ${WALLS.curtains});
  const vec3 size = vec3(${BOUNCE_GRID.join(", ")});
  vec3 st = clamp((p - lo) / (hi - lo), .5 / size, 1. - .5 / size);
  st.y = clamp(st.y * size.y - .5, 0., size.y - 1.001);
  vec3 sides = vec3(0., 1., 2.) + 3. * (1. - step(0.,n));
  vec3 above = st + vec3(0.,1.,0.);
  vec3 indirect = uElectric * mix(incoming(bounce, st, sides, n*n), incoming(bounce, above, sides, n*n), fract(st.y));
  if (uDawn > 0.) {
    vec3 sun = mix(incoming(morningBounce, st, sides, n*n), incoming(morningBounce, above, sides, n*n), fract(st.y));
    indirect += uDawn * (1.55 * sun + vec3(.105, .074, .053));
  }
  // A single bounce, with a little more for the light that goes on bouncing round a dark walnut room.
  #ifdef PIANO_LIGHTING
    return 1.4 * indirect;
  #else
    return 1.4 * indirect * furnitureShade(p, n);
  #endif
}

vec3 roomLight(vec3 p, vec3 n) {
  return directLight(p, n, lampVisibility(p,n)) + fillLight(p, n);
}

// Corners gather less of the fill: low on the walls, along the ceiling's edge, and across the ceiling near the walls.
float cornerShade(vec3 p, vec3 n) {
  float plan = min(min(p.x - ${WALLS.back.toFixed(3)}, ${WALLS.front.toFixed(3)} - p.x), min(p.z - ${WALLS.shelves.toFixed(3)}, ${WALLS.curtains.toFixed(3)} - p.z));
  if (p.x < ${CORNER.x.toFixed(3)} && p.z < ${CORNER.z.toFixed(3)}) plan = min(plan, ${CORNER.radius.toFixed(3)} - length(p.xz - vec2(${CORNER.x.toFixed(3)}, ${CORNER.z.toFixed(3)})));
  float upright = 1. - abs(n.y);
  float walls = mix(.45, 1., smoothstep(0., .55, p.y)) * mix(.62, 1., smoothstep(0., .45, ${CEILING.toFixed(3)} - p.y));
  float ceiling = mix(.5, 1., smoothstep(0., .7, plan));
  return mix(1., walls, upright) * mix(1., ceiling, step(.5, -n.y));
}`
