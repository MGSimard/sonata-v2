// The whole picture as flat shapes and carved lines, on a sheet of 1600 by 900 units. Nothing here is an image.
import { INKS, type Ink } from "./inks"
import { survey, type Block } from "./survey"

export const SHEET = [1600, 900] as const
/** Where the player's bench, the piano and the notes are. */
export const STAGE = [654, 562] as const
/** Units of the sheet to a metre of the piano, and how far from above the piano and the bridge are both seen. */
export const METRE = 64, PITCH = .2
type Point = [x: number, y: number]
type Line = Point[]

const { sin, cos, PI, pow, abs, max, min, hypot, sqrt, floor, atan2 } = Math
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (x: number, a = 0, b = 1) => min(b, max(a, x))
const smooth = (a: number, b: number, x: number) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }
const random = (seed: number) => () => {
  seed = seed + 0x6D2B79F5 | 0
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
  return ((t ^ t >>> 14) >>> 0) / 4294967296
}
const hash = (i: number, seed: number) => { const x = sin(i * 127.1 + seed * 311.7) * 43758.5453; return x - floor(x) }
const wander = (x: number, seed: number) => { const i = floor(x), f = x - i; return lerp(hash(i, seed), hash(i + 1, seed), f * f * (3 - 2 * f)) * 2 - 1 }
const steps = <T>(n: number, make: (u: number, i: number) => T) => Array.from({ length: n + 1 }, (_, i) => make(i / n, i))

// ---- What the shader is told about each corner.
/** A colour block, a key line, a line whose pigment travels when music reaches it, falling water, whose pigment always does, and mist that is wiped away to nothing. */
const KEY = 1024, RUN = 2048, FALL = 3072, MIST = 4096
const SIZE = 10
/** Everything that takes its ink together, from one note. The first is always printed, and the second is the piano. */
let blocks: Block[] = [], names = new Map<string, number>(), block = 0
export const PIANO = 1, WHALE = 2
/** What `draw` draws belongs to one block. The same name adds to the same block, and the innermost name counts. */
function within(name: string, ink: Ink, draw: () => void) {
  const outside = block
  block = names.get(name) ?? blocks.push({ name, ink: INKS.indexOf(ink), group: 0, size: 0, reach: [0, 0, 0, 0], asleep: [], awake: [] }) - 1
  names.set(name, block)
  draw()
  block = outside
}
let data = new Float32Array(1 << 16), corners = 0, index: number[] = []
function corner(p: Point, along: Point, side: number, wipe: number, s: number, v: number, ink: number, group: number) {
  if ((corners + 1) * SIZE > data.length) { const more = new Float32Array(data.length * 2); more.set(data); data = more }
  data.set([p[0], p[1], along[0], along[1], side, wipe, s, v, ink, group + 16 * block], corners * SIZE)
  return corners++
}
const NOWHERE: Point = [0, 0]
const two = (from: Ink, to: Ink = from) => INKS.indexOf(from) + 32 * INKS.indexOf(to), carved = (ink: Ink) => INKS.indexOf(ink) + KEY, running = (ink: Ink) => INKS.indexOf(ink) + RUN

/** What moves together. Mist sinks as the fish rises, and the fish's lids close over its eye. From `LIMB` on, a shape lives along a bending curve: x runs along it from 0 to 1, and y is the distance from it. The hills live along the fish too, and are washed off by its ink. */
const STILL = 0, FAR = 1, MIDDLE = 2, NEAR = 3, TREE = 4, VEIL = 5, LIMB = 10, EYE = 11, IRIS = 12, HILLS = 13

interface Fill { across?: number; from?: (u: number) => number; to?: (u: number) => number; run?: (i: number, k: number) => Point }
/** A flat shape between two edges. `from` and `to` say how far its wipe from one ink to the other has gone along each edge. */
function fill(one: Line, other: Line, ink: number, group: number, { across = 1, from = () => 0, to = from, run = (i, k) => [i * 10, k * 60] }: Fill = {}) {
  const n = one.length, first = corners
  one.forEach((a, i) => { for (let j = 0; j <= across; j++) {
    const k = j / across, b = other[i]!, u = i / (n - 1), [s, v] = run(i, k)
    corner([lerp(a[0], b[0], k), lerp(a[1], b[1], k)], NOWHERE, 0, lerp(from(u), to(u), k), s, v, ink, group)
  } })
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < across; j++) { const a = first + i * (across + 1) + j, b = a + across + 1; index.push(a, b, a + 1, a + 1, b, b + 1) }
}

interface Stroke { group?: number; ink?: number; long?: number; width?: (u: number) => number; into?: number; out?: number; seed?: number }
/** A carved line that swells and tapers. `long` is the length of the curve it lives along, `into` and `out` how much of it the tapers take. */
function line(path: Line, half: number, { group = STILL, ink = carved("key"), long = 1, into = .16, out = .3, seed = 1, width }: Stroke = {}) {
  const n = path.length, runs = ink >= RUN, wide = width ?? (runs ? () => 1 : (u: number) => .22 + .78 * sqrt(clamp(min(u / into, (1 - u) / out)))), reached = [0]
  if (n < 2) return
  for (let i = 1; i < n; i++) reached.push(reached[i - 1]! + hypot((path[i]![0] - path[i - 1]![0]) * long, path[i]![1] - path[i - 1]![1]))
  const total = reached[n - 1]! || 1, first = corners
  path.forEach((p, i) => {
    const a = path[max(0, i - 1)]!, b = path[min(n - 1, i + 1)]!, l = hypot((b[0] - a[0]) * long, b[1] - a[1]) || 1, s = reached[i]!
    const h = max(.02, half * wide(s / total) * (runs ? 1 : 1 + .16 * wander(s / 26, seed))), along: Point = [(b[0] - a[0]) / l * 1.5, (b[1] - a[1]) / l * 1.5]
    for (const side of [1, -1]) corner(p, along, side * h, runs ? h : 0, s, seed, ink, group)
  })
  for (let i = 0; i < n - 1; i++) { const a = first + i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
}
/** A curl whose turn tightens toward its tip, which a circle never does. */
function curl(x: number, y: number, angle: number, long: number, loose: number, tight: number, how = 2): Line {
  const n = max(14, floor(long / 3)), path: Line = [[x, y]]
  for (let i = 0; i < n; i++) {
    angle += (loose + (tight - loose) * pow(i / n, how)) * long / n
    path.push([x += cos(angle) * long / n, y += sin(angle) * long / n])
  }
  return path
}
const bezier = (points: Line, n = 30): Line => {
  const path: Line = []
  for (let s = 0; s + 3 < points.length; s += 3) for (let i = s ? 1 : 0; i <= n; i++) {
    const a = i / n, b = 1 - a, [p, q, r, t] = points.slice(s, s + 4) as [Point, Point, Point, Point], at = (k: 0 | 1) => b * b * b * p[k] + 3 * b * b * a * q[k] + 3 * b * a * a * r[k] + a * a * a * t[k]
    path.push([at(0), at(1)])
  }
  return path
}

// ---- Clouds: rows of lobes, each covering the one behind. Their tops are bare paper, and the colour is wiped in underneath.
interface Cloud { rim?: Ink; ink?: Ink; thick?: number; curls?: number; inks?: readonly Ink[] }
/** What a bank's lobes are wiped into underneath. The first also fills the space between them. */
const COOL: readonly Ink[] = ["aqua", "skyMid", "aqua", "aqua", "skyMid"], WARM: readonly Ink[] = ["peach", "blush", "peach", "peach", "blush"]
/** How wide a piece of a bank takes its ink together. */
const PART = 240
function lobe(x: number, y: number, r: number, group: number, next: () => number, { inks = COOL, ink = "keySoft", thick = 1.05, curls = 34 }: Cloud) {
  const wash = two(inks[floor(hash(floor(x), 9) * inks.length)]!, "mist"), under = (k: number) => (u: number) => 1 - clamp(.86 + .95 * k * sin(u * 2 * PI))
  const turn = next() * 7, bumps = r > 58 ? 7 : r > 30 ? 5 : 0, n = bumps ? 64 : 32, stroke = { group, ink: carved(ink) }
  const reach = bumps ? (th: number) => r * (.93 + .05 * sin(2 * th + turn) + .125 * pow(abs(sin(bumps * th / 2 + turn)), .75)) : (th: number) => r * (1 + .055 * sin(2 * th + turn) + .035 * sin(3 * th + turn * 2))
  const at = (th: number, k: number): Point => [x + cos(th) * reach(th) * 1.22 * k, y + sin(th) * reach(th) * k], ring = (k: number) => steps(n, u => at(u * 2 * PI, k))
  const run = (from: number, to: number) => (i: number, k: number): Point => [i / n * 2 * PI * r * 1.3 + x, lerp(from, to, k) * r]
  for (const [a, b] of [[0, .5], [.5, 1]] as const) fill(ring(a), ring(b), wash, group, { across: 2, from: under(a), to: under(b), run: run(a, b) })
  const way = next() < .5 ? 1 : -1, big = r > curls, start = way > 0 ? -PI * 1.12 : PI * .12, span = PI * (big ? 1.32 : 1.06), path = steps(bumps ? 80 : 40, u => at(start + way * span * u, 1))
  if (big) {
    const a = path.at(-1)!, b = path.at(-3)!
    path.push(...curl(a[0], a[1], atan2(a[1] - b[1], a[0] - b[0]), r * 1.75, way * 1.25 / r, way * 6.2 / r, 1.5).slice(1))
  }
  line(path, thick * lerp(.75, 1.2, clamp(r / 70)), { ...stroke, into: .2, out: .45, seed: x })
  // A hook curls in from every notch of the edge.
  if (bumps) for (let j = -9; j < 9; j++) {
    const th = (j * PI - turn) * 2 / bumps
    if (th < -PI * 1.02 || th > PI * .02) continue
    const p = at(th, .995), up = th < -PI / 2 ? -1 : 1
    line(curl(p[0], p[1], up > 0 ? th + PI / 2 + .75 : th - PI / 2 - .75, r * lerp(.42, .8, next()), up * .9 / r, up * 7 / r, 1.6), thick * .72, { ...stroke, into: .05, out: .7, seed: j + x })
  }
}
function bank(y: number, r: number, group: number, seed: number, { rows = 3, lift = () => 0, left = -60, right = 1660, rim = "blush", inks = COOL, ...cloud }: Cloud & { rows?: number; lift?: (x: number) => number; left?: number; right?: number } = {}) {
  const next = random(seed)
  for (let k = 0; k < rows; k++) {
    const row = r * lerp(.8, 1.12, k / max(1, rows - 1)), base = y + k * r * .78, heap = (x: number) => base - row * 2.1 * pow(.5 + .5 * wander(x / (r * 3.3) + k * 7.3, seed), 1.6) + lift(x), lobes: [x: number, y: number, r: number][] = []
    // What shows between the lobes takes its ink with the lobes in front of it.
    for (let part = floor((left - r * 2) / PART); part * PART < right + r * 2; part++) {
      const edge = steps(10, (u): Point => { const x = clamp((part + u) * PART, left - r * 2, right + r * 2); return [x, heap(x) + row * .35] })
      within(`bank ${seed} ${part}`, rim, () => fill(edge, edge.map(([x]) => [x, 960]), two(inks[0]!), group, { across: 3, run: (i, k) => [part * 300 + i * 30, k * 200] }))
    }
    for (let x = left - r * next(); x < right + r;) {
      const u = next(), q = row * (u < .24 ? lerp(1.15, 1.7, next()) : u < .6 ? lerp(.55, .85, next()) : lerp(.24, .42, next())), at = x + q * .6, high = heap(at) + q * .18
      lobes.push([at, high + (next() - .5) * row * .2, q])
      if (q > row) for (let j = 0; j < 2; j++) { const th = -PI * lerp(.1, .9, next()); lobes.push([at + cos(th) * q * 1.2, high + sin(th) * q * .82, q * lerp(.22, .36, next())]) }
      x += q * lerp(.95, 1.35, next())
    }
    lobes.sort((a, b) => a[1] + a[2] * .55 - b[1] - b[2] * .55)
    for (const [x, y, q] of lobes) within(`bank ${seed} ${floor(x / PART)}`, rim, () => lobe(x, y, q, group, next, { ...cloud, inks }))
  }
}
/** One long cloud: a flat foot, and a scalloped top whose swells grow smaller until only a thin tail is left. */
function streak(x: number, y: number, long: number, r: number, way: 1 | -1, group: number, seed: number, { rim = "skyMid", ink = "keySoft", thick = 1 }: Cloud = {}) {
  const next = random(floor(seed * 97)), n = 220, swells: [at: number, r: number][] = [], stroke = { group, ink: carved(ink) }, phase = next() * 6
  for (let at = r * .8, q = r * .8, k = 0; q > r * .16; k++) {
    swells.push([at, q])
    const then = r * (k < 1 ? 1.25 : 1.3 * pow(.74, k)) * lerp(.72, 1.15, next())
    at += (q + then) * lerp(.66, .8, next())
    q = then
  }
  const bend = (h: number) => r * .5 * (sin(h / long * 4 + phase) - sin(phase)), put = ([h, v]: Point): Point => [x + way * h, y + v + bend(h)], reach = (i: number) => long * pow(i / n, 1.35)
  const tail = (h: number) => r * .3 * pow(1 - h / long, .8), crest = (h: number) => swells.reduce((best, [at, q], k) => { const d = abs(h - at); return d < q && q * .82 * sqrt(1 - d * d / q / q) > best[0]! ? [q * .82 * sqrt(1 - d * d / q / q), k] : best }, [tail(h) * smooth(0, r * .8, h), -1])
  const foot = (h: number) => r * .5 * (h < r * .9 ? sqrt(1 - pow(1 - h / r / .9, 2)) : pow(1 - (h - r * .9) / (long - r * .9), .7))
  const above = steps(n, (_, i): Point => [reach(i), -crest(reach(i))[0]!]), below = steps(n, (_, i): Point => [reach(i), foot(reach(i))])
  fill(above.map(put), below.map(put), two(rim, "mist"), group, { across: 4, from: u => .1 + .5 * u, to: () => 1, run: (i, k) => [reach(i) + seed * 90, k * r * 2] })
  // The outline comes back along the top, goes around the head and rolls up inside it.
  const turn = below.findIndex(p => p[0] > r * 1.2), head = [...above].reverse().concat(below.slice(1, turn + 1)), q = head.at(-1)!
  line(head.concat(curl(q[0], q[1], -.15, r * 2.9, -.95 / r, -5 / r, 1.4).slice(1)).map(put), thick * lerp(.85, 1.2, clamp(r / 40)), { ...stroke, into: .5, out: .16, seed })
  line(below.slice(turn).map(put), thick * .8, { ...stroke, into: .2, out: .75, seed: seed + 1 })
  // A hook rolls in from every notch between two swells.
  for (let i = 1; i <= n; i++) {
    const [, was] = crest(reach(i - 1)), [high, is] = crest(reach(i))
    if (was === is || was! < 0) continue
    const [at, size] = swells[was!]!, h = reach(i), slope = atan2((h - at) * .82, sqrt(max(1, size * size - (h - at) ** 2)))
    line(curl(h, -high!, slope, size * lerp(.8, 1.25, next()), .8 / size, 6 / size, 1.5).map(put), thick * .75, { ...stroke, into: .04, out: .7, seed: seed + i })
  }
  line(steps(40, (u): Point => { const h = lerp(r * 3.4, long * .82, u); return [h, foot(h) * .1 - tail(h) * .35] }).map(put), thick * .6, { ...stroke, into: .4, out: .6, seed: seed + 2 })
}
/** A long flat drift: a few of them laid over each other, each starting somewhere else. */
function drift(x: number, y: number, long: number, r: number, way: 1 | -1, group: number, seed: number, cloud: Cloud = {}) {
  for (const [at, high, far, size] of [[.24, -1.0, .66, .85], [0, 0, 1, 1], [.17, .85, .6, .6]] as const) within(`drift ${seed} ${high}`, cloud.rim ?? "skyMid", () => streak(x + way * long * at, y + high * r, long * far, r * size, way, group, seed + high, cloud))
}
/** Mist that hides what is behind it, more and more from `top` to `foot`, and all of it below. */
function fade(top: (x: number) => number, foot: (x: number) => number, group: number) {
  const at = (y: (x: number) => number) => steps(60, (u): Point => { const x = lerp(-900, 2500, u); return [x, y(x)] })
  fill(at(top), at(foot), INKS.indexOf("mist") + MIST, group, { across: 10, to: () => 1, run: (i, k) => [i * 57, k * 160] })
  fill(at(x => foot(x) - 2), at(() => 960), two("mist"), group, { across: 3, run: (i, k) => [i * 57, 160 + k * 300] })
}

// ---- Rock: a dark crest wiped to a pale foot, with cracks cut down its face.
interface Rock { crest: Ink; foot: Ink; shade?: Ink; ink?: Ink; thick?: number; cracks?: number }
function pillar(x: number, top: number, foot: number, wide: number, seed: number, { crest, foot: pale, shade = crest, ink = "key", thick = 1.2, cracks = 11 }: Rock) {
  const next = random(seed), n = 46, left: Line = [], right: Line = [], ridge: Line = [], lean = (next() - .5) * wide * .35, tall = foot - top
  let a = 0, b = 0
  for (let i = 0; i <= n; i++) {
    const u = i / n, cap = sqrt(clamp(i / 3.4)), w = wide * (.40 + .16 * u + .07 * sin(u * 9 + seed)), y = top + tall * u, c = x + lean * sin(u * 3)
    if (next() < .34) a = (next() - .4) * wide * .15
    if (next() < .34) b = (next() - .4) * wide * .15
    left.push([c - cap * (w + a), y])
    right.push([c + cap * (w * .94 + b), y])
    ridge.push([c + cap * wide * (.06 + .12 * wander(u * 7, seed)), y])
  }
  const run = (i: number, k: number): Point => [i * tall / n, k * wide + seed * 30], stroke = { ink: carved(ink) }
  fill(left, ridge, two(crest, pale), STILL, { from: u => pow(u, .8), run })
  fill(ridge, right, two(shade, pale), STILL, { from: u => clamp(pow(u, .8) - .18), run })
  line([...left].reverse().concat(right.slice(1)), thick, { ...stroke, seed, width: u => .25 + .95 * sin(PI * u) })
  line(ridge.slice(1, floor(n * .72)), thick * .75, { ...stroke, into: .1, out: .6, seed: seed + 3 })
  const at = (k: number, i: number): Point => [lerp(left[i]![0], right[i]![0], k), left[i]![1]]
  for (let k = 0; k < cracks; k++) {
    let z = .07 + .86 * (k + next() * .8) / cracks
    const first = floor(lerp(2, n * .42, next())), long = floor(lerp(6, 22, next())), path: Line = []
    for (let i = first; i < min(n, first + long); i++) path.push(at(clamp(z += (next() - .5) * .035, .04, .96), i))
    line(path, thick * lerp(.35, .75, next()), { ...stroke, into: .12, out: .75, seed: k + seed })
    const [px, py] = at(clamp(z, .05, .95), min(n, first + floor(long * .35))), way = next() < .5 ? -1 : 1
    if (next() < .8) line([[px, py], [px + way * wide * .05, py + wide * .06], [px + way * wide * .07, py + wide * .16]], thick * .5, { ...stroke, into: .1, out: .8 })
  }
  // Short cuts across the shaded face, closest together near the crest.
  if (shade !== crest || cracks > 12) for (let k = 0; k < 34; k++) {
    const i = 3 + floor(pow(next(), 1.5) * n * .75), [mx] = ridge[i]!, [rx, y] = right[i]!, from = lerp(mx, rx, .08 + .75 * next()), long = (rx - mx) * lerp(.10, .26, next())
    line([[from, y], [from + long * .55, y + long * .5], [from + long * .8, y + long * 1.5]], thick * .42, { ...stroke, into: .1, out: .8, seed: k })
  }
}

// ---- Pines: flat pads with fans of needles.
function pad(x: number, y: number, wide: number, high: number, group: number, seed: number, thick = 1) {
  const next = random(seed), n = max(4, floor(wide / (high * .62)))
  const lobes = steps(n - 1, (_, i) => { const u = (i + .5) / n, e = sin(PI * u); return [x + (u - .5) * wide * 1.75, y - high * .35 * e + (next() - .5) * high * .2, high * (.42 + .42 * e) * (.85 + .3 * next())] as const }).sort((a, b) => a[1] - b[1])
  for (const [a, b, r] of lobes) {
    const at = (th: number): Point => [a + cos(th) * r * 1.35 * (1 + .05 * sin(5 * th + a)), b + sin(th) * r * (sin(th) > 0 ? .62 : 1)], tone = .05 + .32 * hash(floor(a), 4), above = steps(20, u => at(PI * (u - 1)))
    fill(above, steps(20, u => at(PI * (1 - u))), two("pine", "needle"), group, { across: 2, from: () => tone, to: () => 0, run: (i, k) => [i * 6 + a, k * r + b] })
    line(above, thick * .95, { group, into: .25, out: .25, seed: a })
    const fan = max(5, floor(r / 2.6))
    for (let i = 0; i < fan; i++) {
      const th = -PI * lerp(.06, .94, (i + .5 * next()) / fan), from = r * lerp(.12, .3, next()), to = r * lerp(.72, .93, next()), on = (d: number, down: number): Point => [a + cos(th) * d * 1.35, b + sin(th) * d + r * down]
      line([on(from, .12), on((from + to) / 2, .03), on(to, 0)], thick * .62, { group, ink: carved("needle"), into: .6, out: .3 })
    }
  }
}
function branch(path: Line, wide: (u: number) => number, thick: number) {
  const n = path.length - 1, edge = (way: number) => path.map((p, i): Point => { const a = path[max(0, i - 1)]!, b = path[min(n, i + 1)]!, l = hypot(b[0] - a[0], b[1] - a[1]) || 1, h = wide(i / n) * way; return [p[0] + (b[1] - a[1]) / l * h, p[1] - (b[0] - a[0]) / l * h] })
  const one = edge(1), other = edge(-1)
  fill(one, other, two("bark", "key"), TREE, { across: 2, to: () => .55 })
  line(one, thick, { group: TREE, seed: 3 })
  line(other, thick, { group: TREE, seed: 4 })
}

// ---- Halls with roofs that turn up at the corners.
function hall(x: number, y: number, size: number, tiers: number, far = false) {
  const ink = carved(far ? "keySoft" : "key"), thick = far ? .6 : .95, tile = two(far ? "far" : "near", far ? "farFoot" : "mid")
  let wide = 34 * size, foot = y
  fill([[x - wide * 1.25, foot], [x + wide * 1.25, foot]], [[x - wide * 1.25, foot + 7 * size], [x + wide * 1.25, foot + 7 * size]], two("stone", "shade"), STILL)
  for (const h of [0, 7 * size]) line([[x - wide * 1.25, foot + h], [x + wide * 1.25, foot + h]], thick, { ink, into: .05, out: .05 })
  for (let t = 0; t < tiers; t++) {
    const tall = (t ? 11 : 17) * size, roof = (tiers > 1 ? 13 : 19) * size, eave = wide * 1.62, crown = t === tiers - 1 ? wide * (tiers > 2 ? .06 : .62) : wide * .74, lift = 8 * size, under = foot - tall
    fill([[x - wide, under - 2], [x + wide, under - 2]], [[x - wide, foot], [x + wide, foot]], two(far ? "farFoot" : "paper", "shade"), STILL, { to: () => .35 })
    const posts = 6
    for (let k = 0; k <= posts; k++) {
      const px = lerp(x - wide, x + wide, k / posts), w = 1.7 * size
      fill([[px - w, under], [px + w, under]], [[px - w, foot], [px + w, foot]], two(far ? "blush" : "red"), STILL)
      if (!far) for (const way of [-1, 1]) line([[px + way * w, under], [px + way * w, foot]], .5, { ink, into: .05, out: .05 })
      if (k < posts && !far) for (let j = 1; j < 3; j++) { const lx = px + j * wide * 2 / posts / 3; line([[lx, under + tall * .3], [lx, foot - 2]], .34, { ink, into: .05, out: .05 }) }
    }
    line([[x - wide, foot - tall * .30], [x + wide, foot - tall * .30]], .5, { ink, into: .05, out: .05 })
    const slope = (d: number) => { const k = clamp((abs(d) - crown) / (eave - crown)); return under - roof * pow(1 - k, 1.7) - lift * pow(k, 6) }, sag = (d: number) => { const k = abs(d) / eave; return under + 5 * size * (1 - pow(k, 4)) - lift * pow(k, 6) }
    const top = steps(40, (u): Point => { const d = lerp(-eave, eave, u); return [x + d, slope(d)] }), hem = top.map(([px]): Point => [px, sag(px - x)])
    fill(top, hem, tile, STILL, { across: 2, to: () => .8, run: (i, k) => [k * 60, i * 5] })
    const rows = far ? 9 : 19
    for (let k = 1; k < rows; k++) { const u = k / rows * 2 - 1, d = u * crown * .98, e = u * eave * .97; line(steps(8, (v): Point => { const h = lerp(d, e, pow(v, 1.15)); return [x + h, lerp(slope(d), sag(e), v) + roof * .20 * sin(PI * v) * (1 - abs(u) * .4)] }), thick * .55, { ink, into: .1, out: .2, seed: k }) }
    line(top, thick * 1.25, { ink, into: .04, out: .04 })
    line(hem, thick, { ink, into: .04, out: .04 })
    line(hem.map(([px, py]): Point => [px, py - 2.6 * size]), thick * 1.1, { ink: carved("gold"), into: .1, out: .1 })
    if (crown > 4) line([[x - crown * 1.08, under - roof - 3 * size], [x - crown, under - roof], [x + crown, under - roof], [x + crown * 1.08, under - roof - 3 * size]], thick * 2, { ink, into: .05, out: .05 })
    foot = under - roof * .82
    wide *= .74
  }
  const tip = foot - (tiers > 1 ? 4 : 7) * size
  line([[x, tip + 5 * size], [x, tip - 10 * size]], thick * 1.3, { ink: far ? ink : carved("gold"), into: .1, out: .6 })
}

// ---- The great fish: a body around one curve, with fins that trail like veils. Bending a curve carries everything drawn along it.
/** For each limb: its four curve points, then how far, how tightly, how fast and from where it waves. */
export const limbs: number[][] = []
/** Where on the body each limb grows. */
export const roots: number[][] = []
function limb(curve: Line, wave: [far: number, tight: number, fast: number, from: number], root: Point = [0, 0]) {
  limbs.push([...curve.flat(), ...wave])
  roots.push(root)
  return LIMB + limbs.length - 1
}
type Profile = [at: number, value: number][]
function along(profile: Profile, a: number) {
  let i = 0
  while (i < profile.length - 2 && a > profile[i + 1]![0]) i++
  const p = profile[max(0, i - 1)]!, q = profile[i]!, r = profile[i + 1]!, s = profile[min(profile.length - 1, i + 2)]!, h = r[0] - q[0], u = clamp((a - q[0]) / h), m = (r[1] - p[1]) / (r[0] - p[0] || 1) * h, o = (s[1] - q[1]) / (s[0] - q[0] || 1) * h, uu = u * u, uuu = uu * u
  return (2 * uuu - 3 * uu + 1) * q[1] + (uuu - 2 * uu + u) * m + (-2 * uuu + 3 * uu) * r[1] + (uuu - uu) * o
}
/** The fish is too large for the sheet: most of it is past the edges or under the clouds. */
const GREAT = 2.9
export const BODY = 735 * GREAT
const back = (a: number) => GREAT * (a < .05 ? 43 * pow(clamp(a / .05), .46) : along([[.05, 43], [.11, 60], [.18, 73], [.32, 86], [.5, 78], [.7, 50], [.88, 21], [1, 6]], a))
const belly = (a: number) => GREAT * (a < .05 ? 38 * pow(clamp(a / .05), .46) : along([[.05, 38], [.14, 80], [.28, 116], [.42, 108], [.6, 70], [.8, 28], [1, 6]], a))
/** Where the dark back meets the pale belly. */
const seam = (a: number) => GREAT * along([[0, 2], [.08, 14], [.17, 12], [.24, 34], [.36, 50], [.55, 42], [.75, 22], [1, 8]], a)

/** Draws something standing upright on the fish's back, whose foot is at 0, 0. */
function grow(group: number, a: number, slope: number, draw: () => void) {
  const first = corners, c = cos(slope), d = sin(slope)
  draw()
  for (let i = first; i < corners; i++) {
    const o = i * SIZE, [x, y, u, v] = data.slice(o, o + 4) as unknown as [number, number, number, number]
    data.set([a + (x * c + y * d) / BODY, y * c - x * d - back(a) + 4, (u * c + v * d) / BODY, v * c - u * d], o)
    data[o + 9] = group + 16 * block
  }
}
function sapling(high: number, seed: number) {
  const next = random(seed), lean = (next() - .5) * high * .5, trunk = bezier([[0, 8], [-lean * .6, -high * .3], [lean * 1.4, -high * .55], [lean, -high * .92]], 16)
  branch(trunk, u => high * lerp(.055, .018, u), .9)
  for (const [x, y, w] of [[-.34, -.52, .62], [.36, -.66, .58], [.02, -.98, .72]] as const) pad(lean * -y + x * high, y * high, w * high, high * .27, TREE, seed + w * 100, .75)
}
function fish() {
  const group = limb([[505, 408], [1190, 176], [1870, -10], [2570, -120]], [26, 5.2, .3, 0]), n = 150, long = BODY, G = GREAT
  // Closest together at the snout, which is the roundest part.
  const reach = (u: number) => pow(u, 1.8), edge = (y: (a: number) => number) => steps(n, (u): Point => [reach(u), y(reach(u))]), top = edge(a => -back(a)), middle = edge(seam), under = edge(belly)
  roots.push([.232, 8 * G, G / long, G])
  // Pines and a hall stand on its back, so that asleep it is a hill.
  for (const [a, high, seed] of [[.128, 30, 3], [.165, 52, 8], [.19, 34, 5], [.222, 70, 11], [.30, 62, 21], [.325, 44, 24], [.36, 74, 29], [.41, 56, 33]] as const) within(`tree ${seed}`, "pine", () => grow(group, a, -.30, () => sapling(high, seed)))
  within("shrine", "red", () => grow(group, .262, -.28, () => hall(0, -6, .62, 2)))
  fill(top, middle, two("back", "flank"), group, { across: 5, to: () => .92, run: (i, k) => [reach(i / n) * long, k * 110 * G] })
  fill(middle, under, two("water", "belly"), group, { across: 4, from: () => .62, to: () => 1, run: (i, k) => [reach(i / n) * long, (130 + k * 110) * G] })
  const cut = (path: Line, half: number, stroke: Stroke = {}) => line(path, half, { group, long, ...stroke })
  // The pleats of the throat.
  for (let k = 0; k < 21; k++) {
    const f = .06 + .92 * k / 21, end = lerp(.70, .50, f) - .05 * (k % 3)
    cut(steps(110, (u): Point => { const a = lerp(.03 + .0018 * k, end, u), q = smooth(0, .10, a); return [a, lerp(lerp(8 * G, belly(a) * .8, f), lerp(seam(a), belly(a), f), q)] }), k % 3 ? .8 : 1.25, { ink: carved("keySoft"), into: .06, out: .55, seed: k + 9 })
  }
  // The back is cut with long lines that follow it, closest together along the brow.
  for (let k = 0; k < 9; k++) {
    const f = .10 + .085 * k, start = .035 + .012 * k + .02 * (k % 2), end = .23 + .11 * hash(k, 4)
    cut(steps(60, (u): Point => { const a = lerp(start, end, u); return [a, -back(a) * (1 - f) + 5 * wander(u * 5 + k * 3, 8)] }), .95, { into: .2, out: .6, seed: k + 40 })
  }
  cut(middle.slice(28, 140), 1.4, { into: .1, out: .6 })
  cut([...top].reverse().concat(under.slice(1)), 2.5, { width: u => .55 + .6 * sin(PI * u), seed: 5 })
  cut(steps(60, (u): Point => { const a = .004 + .205 * u; return [a, seam(a) + (-4 + 5.4 * sin(u * PI)) * G] }), 3.2, { into: .1, out: .5 })
  cut(curl(.2 * long, seam(.2) - 3 * G, .5, 30 * G, .02 / G, .09 / G).map(([x, y]) => [x / long, y]), 1.8, { out: .7 })
  // The eye, in units of its own. The lids cut off whatever reaches past them.
  const near = (points: Line): Line => points.map(([x, y]) => [.232 + x * G / long, (8 + y) * G]), wide = steps(36, (u): Point => [lerp(-12.5, 14.5, u), 0]), high = wide.map(([x]): Point => [x, -99]), deep = wide.map(([x]): Point => [x, 99])
  const disc = (radius: number, ink: Ink, x = 0, y = 0) => fill(steps(28, u => [x - cos(PI * u) * radius, y - sin(PI * u) * radius]), steps(28, u => [x - cos(PI * u) * radius, y + sin(PI * u) * radius]), two(ink), IRIS)
  fill(high, deep, two("key"), EYE)
  disc(6.3, "gold")
  for (let k = 0; k < 22; k++) { const th = k / 22 * 2 * PI, far = 4.1 + k % 2 * .6; line([[cos(th) * 5.9, sin(th) * 5.9], [cos(th) * far, sin(th) * far]], .7, { group: IRIS, into: .1, out: .5 }) }
  disc(3.3, "key")
  disc(.95, "paper", -1.5, -1.7)
  line(high, 2.7, { group: EYE, into: .3, out: .3 })
  line(deep, 1.7, { group: EYE, into: .3, out: .3 })
  for (let k = 0; k < 4; k++) cut(near(bezier([[-14 - k * 1.5, -3 - k * 3.4], [-6, -11 - k * 4.2], [10, -12 - k * 4.2], [24 + k * 2, 1 - k * 3]])), 1.4 - k * .2, { seed: k })
  for (let k = 0; k < 3; k++) cut(near(bezier([[-9 + k * 3, 8 + k * 2.6], [-1 + k * 2, 11 + k * 3.4], [9, 10.6 + k * 3], [17 + k * 2, 5 + k * 2.4]])), 1.2 - k * .2, { seed: k })
  // A gold scroll winds back from the eye, with a curl in the crook of every bend and leaves along it.
  const gold = (path: Line, half: number, seed: number) => cut(path.map(([x, y]) => [x / long, y]), half * 1.4, { ink: running("gold"), seed, width: u => .3 + .7 * sqrt(clamp(min(u / .12, (1 - u) / .3))) })
  const z = 84, first = .282 * long, turn = 40, stem = (x: number): Point => [x, seam(x / long) - 112 - z * .43 * sin((x - first) / turn)]
  gold(steps(150, u => stem(lerp(first, .7 * long, u))), 4.8, .1)
  for (let k = 0; k < 7; k++) {
    const [x, y] = stem(first + turn * PI * (k + .5)), up = k % 2 ? 1 : -1
    gold(curl(x - z * .55, y - up * z * .10, -up * .55, z * 4.1, -up * .5 / z, -up * 6.6 / z, 1.3), 4.6, .2 + k * .13)
    gold(curl(x + z * .1, y, up * .25, z * 1.25, up * 1.2 / z, up * 5.4 / z, 1.3), 3.4, .3 + k * .17)
    gold(curl(x + z * .5, y - up * z * .05, up * .1, z * .8, up * 1.6 / z, up * 6 / z, 1.2), 2.8, .41 + k * .15)
    gold(curl(x - z * .2, y - up * 2, -up * 1.1, z * .95, up * .8 / z, up * 6 / z, 1.6), 3, .5 + k * .11)
  }
}

/** Asleep, the fish is a range of hills: rows of them, each in front of the last, with folds down their sides and small trees along their crests. */
function hills() {
  const long = BODY, group = HILLS, c = cos(-.3), d = sin(-.3), top = (x: number) => -back(clamp(x / long, .002, 1))
  // The same grain as the fish has under it, so that both wash along one edge.
  const cover = (one: Line, other: Line, ink: number, from: (u: number) => number, to: (u: number) => number) => fill(one.map(([x, y]) => [x / long, y]), other.map(([x, y]) => [x / long, y]), ink, group, { across: 4, from, to, run: (i, k) => {
    const x = lerp(one[i]![0], other[i]![0], k), y = lerp(one[i]![1], other[i]![1], k)
    return [x, (y - top(x)) / (seam(clamp(x / long)) - top(x)) * 110 * GREAT]
  } })
  const cut = (path: Line, half: number, stroke: Stroke = {}) => line(path.map(([x, y]) => [x / long, y]), half, { group, long, ink: carved("keySoft"), ...stroke })
  // Small round trees, in clumps with bare ground between them.
  const tufts = (at: (u: number) => Point, clumps: number, reach: number, size: number, seed: number) => {
    const next = random(seed * 31 + 7)
    for (let k = 0; k < clumps; k++) {
      const middle = (k + .15 + .7 * next()) / clumps, many = 1 + floor(next() * 4)
      for (let i = 0; i < many; i++) {
        const [x, y] = at(clamp(middle + (i - many / 2) * reach * lerp(.7, 1.1, next()))), r = size * lerp(.55, 1.3, next()), dome = steps(10, (u): Point => { const px = -cos(PI * u) * r, py = -pow(sin(PI * u), .8) * r * 1.5; return [x + px * c + py * d, y + 1.5 + py * c - px * d] })
        cover(dome, dome.map((_, i): Point => { const px = lerp(-r, r, i / 10); return [x + px * c, y + 1.5 - px * d] }), two("pine", "needle"), () => 0, () => .5)
        cut(dome, .45, { ink: carved("key"), into: .1, out: .1, seed: k })
      }
    }
  }
  const crest = (x: number) => top(x) - 5 - 19 * pow(.5 + .5 * wander(x / 96, 6), 1.4) - 3 * wander(x / 23, 8)
  within("hills 0", "pine", () => {
    const ridge = steps(150, (u): Point => { const x = lerp(20, 1500, u); return [x, crest(x)] }), pale = ridge.map(([x, y]): Point => [x, y + 88])
    cover(ridge, pale, two("hill", "hillFoot"), () => 0, () => 1)
    cover(pale, ridge.map(([x]) => [x, seam(x / long) + 60]), two("hillFoot"), () => 0, () => 0)
    tufts(u => { const x = lerp(230, 1300, u); return [x, crest(x)] }, 21, .0062, 4.4, 3)
    cut(ridge, 1.5, { ink: carved("key"), into: .1, out: .1, seed: 2 })
  })
  const rows = [[[300, 40, 120, 38], [560, 30, 165, 46], [850, 24, 190, 56], [1130, 34, 170, 50], [1400, 40, 150, 50]], [[400, 82, 130, 40], [700, 70, 175, 60], [985, 84, 160, 48], [1290, 90, 170, 60]], [[560, 126, 150, 46], [835, 122, 190, 70], [1150, 140, 180, 60], [1420, 140, 150, 60]], [[690, 180, 160, 52], [1000, 180, 190, 72], [1300, 200, 170, 70]]] as const
  rows.forEach((row, depth) => row.forEach(([x0, down, wide, high], k) => within(`hills ${depth + 1} ${floor(k / 2)}`, "pine", () => {
    const seed = depth * 10 + k + 5, next = random(seed), y0 = top(x0) + down + high, way = next() < .5 ? -1 : 1, lean = .16 * way * next(), side = -way * lerp(.38, .5, next()), low = lerp(.45, .7, next())
    // A top and a lower shoulder, whose sides flatten as they fall.
    const bell = (u: number, wide: number) => pow(.5 + .5 * cos(PI * clamp(u / wide, -1, 1)), 1.2)
    const rise = (u: number) => high * pow(pow(bell(u - lean, 1 - abs(lean)), 4) + pow(low * bell(u - side, .5), 4), .25) + 2.6 * wander(u * 6, seed) * (1 - u * u)
    /** A place on the hill in its own upright frame: 1 is its foot. */
    const at = (u: number, fallen = 0): Point => { const px = u * wide, py = -rise(u) * (1 - fallen); return [x0 + px * c + py * d, y0 + py * c - px * d] }
    cover(steps(56, u => at(u * 2 - 1)), steps(56, u => at(u * 2 - 1, 1)), two("hill", "hillFoot"), u => .7 * pow(abs(u * 2 - 1), 2), () => 1)
    cut(steps(56, u => at(u * 2 - 1)), 1.1 + depth * .12, { into: .3, out: .3, seed })
    tufts(u => at(u * 1.5 - .75), 4, .028, 3.6 + depth * .5, seed)
    // Folds run down from the crest and away from the top. Some of them fork.
    for (let j = 0; j < 8; j++) {
      const from = lerp(-.6, .6, (j + next()) / 8), start = lerp(.06, .3, next()), end = lerp(start + .25, .95, next()), out = (from - lean) * lerp(.25, .55, next()), bend = .03 * (next() - .5), path = steps(16, u => at(from + out * u * u + bend * sin(u * 6), lerp(start, end, u)))
      cut(path, .6, { into: .12, out: .7, seed: j + seed })
      if (next() < .45) { const u = from + out * .16 + bend * .6, turn = -.05 * (out < 0 ? -1 : 1) * lerp(.7, 1.4, next()); cut(steps(8, t => at(u + turn * t, lerp(lerp(start, end, .4), min(.95, lerp(start, end, .8)), t))), .5, { into: .1, out: .7, seed: j }) }
    }
  })))
}

// ---- The bridge where the piano stands, seen exactly from the side and as far from above as the piano is.
const LEFT = 440, RIGHT = 868
/** The middle of the deck, and how far the edges lie above and below it on the sheet. */
const deck = (x: number) => 588 - 26 * (1 - pow(abs((x - LEFT) / (RIGHT - LEFT) * 2 - 1), 3.6)), EDGE = 1.75 * METRE * sin(PITCH)
function railing(side: 1 | -1) {
  const near = side > 0, foot = (x: number) => deck(x) + side * EDGE, tall = .6 * METRE * cos(PITCH), thick = near ? 1.05 : .75, along = (up: number) => steps(60, (u): Point => { const x = lerp(LEFT, RIGHT, u); return [x, foot(x) - up] })
  for (const [up, down] of [[tall, tall - 5], [9, 5.5]] as const) {
    fill(along(up), along(down), two("pale", "stone"), STILL, { to: () => .4 })
    for (const h of [up, down]) line(along(h), thick * (h === tall ? 1.1 : .75), { into: .02, out: .02 })
  }
  // Two of the posts frame the player, so that none stands in front of the legs or the pedals.
  for (let k = 0; k <= 4; k++) {
    const x = lerp(LEFT + 4, RIGHT - 4, k / 4), y = foot(x) + (near ? 1 : 0), top = y - tall - 5, w = near ? 4 : 3.4
    fill([[x - w, top], [x + w, top]], [[x - w, y], [x + w, y]], two("pale", "stone"), STILL, { to: () => 1 })
    line([[x - w, y], [x - w, top], [x + w, top], [x + w, y]], thick, { into: .02, out: .02 })
    fill(steps(10, u => [x - cos(PI * u) * w * 1.15, top - 3.4 - sin(PI * u) * w * 1.15]), steps(10, u => [x - cos(PI * u) * w * 1.15, top - 3.4 + sin(PI * u) * w]), two("gold"), STILL)
    line(steps(16, u => [x + cos(PI * 2 * u) * w * 1.15, top - 3.4 + sin(PI * 2 * u) * w * 1.08]), thick * .75, { into: .02, out: .02 })
  }
}
function bridge() {
  const left = LEFT, right = RIGHT, middle = STAGE[0], span = 158, edge = (x: number) => deck(x) + EDGE, crown = edge(middle)
  const arch = (x: number) => { const u = (x - middle) / span; return abs(u) < 1 ? crown + 24 + 126 * (1 - sqrt(1 - u * u)) : 930 }
  const across = (side: number) => steps(60, (u): Point => { const x = lerp(left, right, u); return [x, deck(x) + side * EDGE] }), top = across(1)
  // Planks laid across it, no two of quite the same wood.
  const planks = 38, plank = (k: number, side: number): Point => { const x = lerp(left, right, k / planks); return [x, deck(x) + side * EDGE] }
  for (let k = 0; k < planks; k++) {
    const tone = .34 * hash(k, 12)
    fill([plank(k, -1), plank(k + 1, -1)], [plank(k, 1), plank(k + 1, 1)], two("stone", "shade"), STILL, { across: 2, from: () => .12 + tone, to: () => .6 + tone, run: (i, j) => [(k + i) * 11, j * 60] })
    if (k) line([plank(k, -1), plank(k, 1)], .55, { into: .05, out: .05, seed: k })
  }
  line(across(-1), .7, { into: .05, out: .05 })
  railing(-1)
  fill(top, top.map(([x]) => [x, min(930, arch(x))]), two("stone", "shade"), STILL, { across: 3, to: () => 1 })
  fill(top, top.map(([x, y]) => [x, y + 7]), two("pale", "stone"), STILL, { to: () => .5 })
  const inner = steps(48, (u): Point => [middle - cos(PI * u) * span, crown + 150 - 126 * sin(PI * u)]), outer = inner.map(([x, y]): Point => { const dx = x - middle, dy = y - crown - 150, l = hypot(dx, dy * 1.2) || 1; return [x + dx / l * 17, y + dy / l * 17] })
  for (let i = 0; i < 48; i += 3) {
    fill(inner.slice(i, i + 4), outer.slice(i, i + 4), two(i % 2 ? "pale" : "stone", "shade"), STILL, { from: () => .15, to: () => .6 })
    line([inner[i]!, outer[i]!], .85, { into: .1, out: .1 })
  }
  line([[middle - span, 930], ...inner, [middle + span, 930]], 1.6, { into: .1, out: .1 })
  line(outer, 1, { into: .05, out: .05 })
  for (const x of [left, right]) line([[x, deck(x) - EDGE], [x, 740], [x, 930]], 1.5, { into: .02, out: .3 })
  line(top, 1.6, { into: .05, out: .05 })
  line(top.map(([x, y]) => [x, y + 7]), .8, { into: .05, out: .05 })
  // Courses of cut stone, each joint set over the middle of the block below.
  for (let r = 0; r < 12; r++) for (let k = 0; k < 14; k++) {
    const x = left + 2 + k * 34 + r % 2 * 17, y = edge(x) + 20 + r * 15, clear = (px: number) => px < right && y + 15 < arch(px) - 14 * (abs(px - middle) < span + 16 ? 1.3 : 0) && (abs(px - middle) > span + 18 || y < arch(px) - 20)
    if (!clear(x) || !clear(x + 32)) continue
    line([[x, y], [x + 34, edge(x + 34) + 20 + r * 15]], .55, { into: .1, out: .15, seed: r + k })
    line([[x + 17, y], [x + 17, y + 14]], .5, { into: .1, out: .3, seed: r })
  }
}

function pine() {
  const trunk = bezier([[-40, 860], [60, 700], [-10, 560], [70, 430], [120, 330], [60, 250], [150, 150]], 26)
  branch(trunk, u => lerp(40, 9, pow(u, .8)) + 3 * wander(u * 14, 2), 1.9)
  for (let k = 0; k < 5; k++) line(trunk.slice(2 + k * 3, 40 - k * 2).map(([x, y], i) => [x + lerp(-20, 20, (k + .5) / 5) * (1 - i / 52) + 3 * sin(i * .6 + k), y]), .9, { group: TREE, into: .3, out: .5, seed: k })
  for (const [curve, wide] of [[[[62, 440], [120, 420], [170, 372], [250, 392]], 11], [[[92, 330], [160, 300], [190, 262], [262, 262]], 10], [[[118, 210], [190, 170], [230, 128], [352, 140]], 8], [[[30, 560], [90, 560], [140, 510], [216, 528]], 11]] as [Line, number][]) branch(bezier(curve, 24), u => lerp(wide, 2.4, u) + 1.2 * wander(u * 9, wide), 1.4)
  for (const [x, y, w, h, s] of [[40, 150, 150, 58, 1], [170, 112, 150, 60, 2], [300, 138, 150, 52, 3], [384, 150, 84, 34, 4], [210, 238, 150, 50, 5], [262, 264, 96, 40, 6], [34, 300, 130, 56, 7], [178, 368, 130, 46, 8], [282, 392, 110, 42, 9], [20, 470, 120, 50, 10], [142, 508, 110, 42, 11], [228, 530, 92, 36, 12]] as const) within(`bough ${s + 200}`, "pine", () => pad(x, y, w * .78, h, TREE, s + 200, 1.25))
}

function compose() {
  // Wide enough for any screen, with every block reaching a little under the next.
  const wash = (from: number, to: number, a: Ink, b: Ink, s: number) => fill(steps(40, u => [lerp(-900, 2500, u), from]), steps(40, u => [lerp(-900, 2500, u), to]), two(a, b), STILL, { across: 4, to: () => 1, run: (i, k) => [i * 85, s + k * 300] })
  within("sky", "skyMid", () => {
    wash(-80, 150, "skyTop", "skyMid", 0)
    wash(148, 432, "skyMid", "mist", 300)
    wash(429, 1000, "mist", "blush", 600)
  })
  drift(425, 98, 420, 16, 1, FAR, 3); drift(395, 258, 260, 11, -1, FAR, 5)
  const distant: Rock = { crest: "far", foot: "farFoot", ink: "keySoft", thick: .8, cracks: 7 }
  for (const [x, y, w, s] of [[118, 250, 74, 3], [212, 330, 52, 9], [1262, 120, 62, 5], [1345, 190, 84, 12], [1430, 96, 58, 21], [700, 420, 46, 17], [1530, 220, 72, 31]] as const) within(`far ${x}`, "far", () => pillar(x, y, 760, w, s, distant))
  within("far 1345", "far", () => hall(1345, 192, .5, 3, true))
  within("far 118", "far", () => hall(118, 254, .42, 2, true))
  for (const [x, y, s] of [[1262, 128, .5], [1430, 104, .5], [1318, 200, .32], [1374, 202, .3], [1530, 228, .5]] as const) within(`far ${abs(x - 1345) < 50 ? 1345 : x}`, "far", () => pad(x, y, 78 * s, 30 * s, STILL, x, .6))
  within("whale", "flank", fish)
  hills()
  // The clouds take the fish from below: mist first, then drifts across it, then the banks.
  const low = (x: number) => 366 + 14 * sin(x / 150) + 34 * (1 - smooth(520, 760, x))
  fade(low, x => low(x) + 88, VEIL)
  drift(560, 452, 400, 27, -1, FAR, 19, { rim: "blush", ink: "keyWarm" })
  bank(585, 40, FAR, 41, { rows: 2, rim: "skyMid", thick: .85, lift: x => 30 * sin(x / 170) })
  drift(1130, 206, 620, 33, 1, MIDDLE, 7)
  drift(745, 414, 720, 34, 1, MIDDLE, 12)
  bank(560, 46, MIDDLE, 83, { rows: 2, left: 470, rim: "skyMid", thick: 1, lift: x => 170 * (1 - smooth(640, 880, x)) - 26 * smooth(900, 1200, x) })
  const cliff: Rock = { crest: "mid", foot: "midFoot", shade: "near", thick: 1.35, cracks: 15 }
  within("hall", "red", () => hall(1392, 322, 1.05, 2))
  within("cliff", "mid", () => pillar(1385, 326, 900, 150, 8, cliff))
  within("far cliff", "mid", () => pillar(1540, 410, 900, 120, 14, { ...cliff, cracks: 11 }))
  within("far hall", "red", () => hall(1552, 402, .8, 1))
  const fall = (x: number, lean: number) => steps(30, (u): Point => [x + lean * u, lerp(372, 800, u)]), one = fall(1452, -6), other = fall(1487, 10)
  within("falls", "water", () => {
    fill(one, other, two("paper"), STILL, { run: (i, k) => [i * 14, k * 30] })
    for (const edge of [one, other]) line(edge, .9, { into: .2, out: .5 })
    for (let k = 0; k < 7; k++) line(one.map(([x, y], i) => [lerp(x, other[i]![0], (k + .6) / 7.3), y]), 2.2, { ink: INKS.indexOf("water") + FALL, seed: k * .41 })
  })
  const bough = (x: number, y: number, wide: number, high: number, group: number, seed: number, thick = 1) => within(`bough ${seed}`, "pine", () => pad(x, y, wide, high, group, seed, thick))
  bough(1318, 346, 70, 32, STILL, 51); bough(1468, 370, 66, 30, STILL, 54); bough(1318, 384, 60, 28, STILL, 52); bough(1606, 432, 58, 28, STILL, 53); bough(1508, 428, 40, 20, STILL, 55)
  bank(735, 46, MIDDLE, 61, { rows: 2, left: 980, rim: "blush", inks: WARM, ink: "keyWarm", lift: x => -26 * sin((x - 900) / 210) })
  const abutment: Rock = { crest: "near", foot: "nearFoot", thick: 1.6, cracks: 15 }
  within("left rock", "near", () => pillar(392, 560, 960, 190, 19, abutment))
  within("right rock", "near", () => pillar(905, 575, 960, 170, 27, abutment))
  within("bridge", "stone", bridge)
  const played = index.length
  within("bridge", "stone", () => railing(1))
  bough(330, 558, 120, 48, STILL, 71); bough(955, 566, 130, 48, STILL, 72); bough(1010, 610, 70, 32, STILL, 73)
  bank(845, 70, NEAR, 97, { rows: 2, rim: "blush", inks: WARM, ink: "keyWarm", thick: 1.3, lift: x => 26 * cos((x - 640) / 260) })
  within("trunk", "bark", pine)
  return played
}

/** The picture's corners, ten numbers each, in the order they are drawn, its triangles and its blocks. The first `solid` indices are the shapes nothing shows through, from front to back. Then comes the rest from back to front, with the piano after `behind`. */
export function drawPicture() {
  blocks = []
  names = new Map()
  within("paper", "mist", () => {})
  within("piano", "key", () => {})
  within("whale", "flank", () => {})
  const behind = compose(), drawn = data.slice(0, corners * SIZE)
  survey({ corners: drawn, index, behind, limbs, blocks })
  const front: number[] = [], rest: number[] = [], stage = index[behind]!
  let before = 0
  for (let t = 0; t < index.length; t += 3) {
    const o = index[t]! * SIZE, solid = !drawn[o + 4] && drawn[o + 8]! < KEY && drawn[o + 9]! % 16 !== HILLS
    if (t === behind) before = rest.length
    for (const k of [0, 1, 2]) (solid ? front : rest).push(index[t + k]!)
  }
  const solid = front.length, order = new Uint32Array(index.length)
  for (let t = 0; t < solid; t += 3) order.set(front.slice(t, t + 3), solid - 3 - t)
  order.set(rest, solid)
  const made = { corners: drawn, index: order, solid, behind: solid + before, stage, limbs, roots, blocks }
  data = new Float32Array(0)
  index = []
  return made
}
