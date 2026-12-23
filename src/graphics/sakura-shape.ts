import type { Quality } from "./protocol"
import { Vector3 } from "./space"

// The sakura of the reference painting, grown from outlines traced off it.
// Traced numbers are pixels of the painting, which is 2000 wide.

const TAU = 2 * Math.PI
const GOLDEN = 2.39996
/** Thickness of the finest twigs, in metres. */
const FINEST = .010
const UP = new Vector3(0, 1, 0)
/** Across the painting and out of it, in the Scene. The tree faces the opening view. */
export const ACROSS = new Vector3(.845, 0, -.535)
export const TOWARD = new Vector3(.535, 0, .845)
/** Metres per pixel, and the pixel at the foot of the trunk. */
export const METRE = .0105
export const FOOT = [1145, 880] as const

type Trace = readonly (readonly [number, number])[]
const trace = (points: Trace): Trace => points.map(([x, y]) => [(x - FOOT[0]) * METRE, (FOOT[1] - y) * METRE])
const CROWN_TOP = trace([
  [432, 478], [465, 430], [500, 394], [560, 330], [620, 285], [680, 250], [740, 212], [800, 184], [860, 158], [920, 138], [980, 124],
  [1040, 112], [1100, 100], [1160, 88], [1220, 76], [1290, 68], [1350, 74], [1400, 86], [1460, 112], [1520, 148], [1580, 196],
  [1640, 262], [1690, 336], [1725, 390], [1745, 420],
])
const CROWN_UNDER = trace([
  [432, 482], [500, 545], [560, 600], [620, 640], [680, 680], [740, 702], [800, 706], [850, 704], [885, 676], [910, 630], [945, 580],
  [1000, 545], [1060, 525], [1145, 510], [1200, 520], [1250, 556], [1290, 590], [1340, 580], [1400, 560], [1460, 572], [1520, 600],
  [1580, 596], [1630, 545], [1690, 500], [1745, 424],
])
/** Sprigs that break the outline: where each ends, and the way it points. */
const SPRIGS: readonly (readonly [x: number, y: number, dx: number, dy: number])[] = [
  [925, 88, -.2, 1], [948, 108, .3, 1], [1035, 112, -.1, 1], [1082, 108, .3, 1], [850, 138, -.3, 1], [720, 196, -.5, 1], [790, 178, -.2, 1],
  [1165, 92, -.2, 1], [1235, 64, -.1, 1], [1292, 56, .1, 1], [1392, 78, .4, 1], [1490, 126, .9, .6], [1560, 148, 1, .4], [1545, 240, 1, .3],
  [1632, 272, .7, 1], [1660, 325, .8, .8], [1738, 408, 1, .3], [1700, 372, 1, .6], [1712, 492, 1, -.3], [1650, 330, .6, 1],
  [438, 478, -1, .2], [470, 520, -1, -.5], [512, 398, -.7, .8], [600, 340, -.7, .8], [655, 285, -.6, .9], [455, 440, -1, .5],
  [1285, 632, -.1, -1], [1245, 600, 0, -1], [1330, 612, .4, -1], [1505, 612, -.1, -1], [1545, 606, .3, -1], [1595, 600, .6, -1], [1400, 572, .1, -1],
  [850, 722, .2, -1], [800, 716, 0, -1], [742, 712, -.1, -1], [890, 690, .5, -1], [690, 700, -.3, -1], [630, 655, -.3, -1],
  [560, 620, -.5, -1], [520, 590, -.6, -1],
]
/** Height, then how far the trunk reaches left and right of the foot, in metres. */
const TRUNK = [
  [3.75, .03, .03], [3.6, .20, .16], [3.35, .33, .27], [2.95, .48, .40], [2.5, .49, .48], [2.0, .52, .47], [1.68, .62, .50],
  [1.26, .92, .72], [.95, 1.32, 1.06], [.66, 1.95, 1.50], [.42, 2.60, 1.95], [.2, 3.15, 2.40], [.04, 3.65, 2.85], [-.12, 3.95, 3.10],
] as const
/** Radius in metres, how far the tip ends toward the eye, then the traced line. */
const BOUGHS: [radius: number, toward: number, line: Trace][] = [
  [.215, .5, [[1135, 625], [1092, 594], [1030, 573], [960, 567], [890, 572], [830, 600], [775, 632], [700, 640]]],
  [.175, 1.6, [[1135, 605], [1085, 562], [1040, 536], [985, 526], [900, 490], [800, 455], [690, 425]]],
  [.20, -1.4, [[1135, 590], [1108, 520], [1070, 478], [1020, 430], [930, 350], [830, 290]]],
  [.20, 1.2, [[1140, 590], [1118, 515], [1102, 465], [1085, 370], [1040, 260], [1000, 190]]],
  [.18, -.8, [[1150, 590], [1150, 510], [1185, 410], [1240, 280], [1290, 170]]],
  [.185, .9, [[1155, 610], [1186, 556], [1214, 510], [1275, 496], [1340, 490], [1410, 505], [1480, 535], [1560, 560]]],
  [.15, -1.8, [[1155, 600], [1195, 530], [1260, 450], [1360, 380], [1480, 330], [1590, 300]]],
  [.17, 4.6, [[1145, 600], [1135, 520], [1120, 440], [1105, 380], [1090, 350]]],
  [.17, -4.6, [[1150, 600], [1165, 520], [1190, 430], [1215, 370], [1235, 345]]],
  [.14, 3.9, [[1155, 600], [1200, 500], [1280, 400], [1370, 350], [1430, 340]]],
  [.14, -3.9, [[1140, 600], [1080, 500], [990, 410], [890, 370], [820, 360]]],
]

export interface SakuraShape {
  /** `shelter` is how open each point lies, from 0 in a crease to 1. */
  wood: { position: number[]; normal: number[]; grain: number[]; index: number[]; shelter: number[] }
  /**
   * Per spray: centre and half size, then facing and random seed, then light
   * from the sun, the sky and the embers with the nearest ember's phase.
   */
  sprays: { place: Float32Array; facing: Float32Array; light: Float32Array; count: number }
  /** Per ember: centre and random seed. */
  embers: Float32Array
}

const read = (line: Trace, x: number) => {
  let i = 1
  while (i < line.length - 1 && line[i]![0] < x) i++
  const [a, b] = [line[i - 1]!, line[i]!]
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])))
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** More joints than the tree ever has. */
const MOST_JOINTS = 32768

export function growSakura(quality: Quality): SakuraShape {
  let state = 4711
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const jitter = () => random() * 2 - 1
  const scatter = (reach: number) => new Vector3(jitter(), jitter(), jitter()).multiplyScalar(reach)
  /** From across, up and toward the eye to the tree's own space. */
  const place3 = (x: number, y: number, d: number) =>
    new Vector3(0, y, 0).addScaledVector(ACROSS, x).addScaledVector(TOWARD, d)
  const round = (angle: number, radius: number, y: number) => place3(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
  const shelter: number[] = []
  const wood: SakuraShape["wood"] = { position: [], normal: [], grain: [], index: [], shelter }

  /** Joins rings of points into a skin with smooth normals. */
  function skin(rings: Vector3[][], grain: (ring: number) => [along: number, radius: number], open?: (ring: number, side: number) => number) {
    const first = wood.position.length / 3, sides = rings[0]!.length - 1
    const turn = new Vector3(), rise = new Vector3(), out = new Vector3(), middle = new Vector3()
    // The grain winds slowly around, at the same slant on thick wood and thin.
    let wound = 0, before = grain(0)[0]
    rings.forEach((ring, i) => {
      const [along, radius] = grain(i)
      wound += ((along - before) * .10 + .05 * (Math.sin(along * 2.3) - Math.sin(before * 2.3))) / (TAU * Math.max(radius, .05))
      before = along
      middle.set(0, 0, 0)
      for (let j = 0; j < sides; j++) middle.addScaledVector(ring[j]!, 1 / sides)
      ring.forEach((p, j) => {
        turn.subVectors(ring[(j + 1) % sides]!, ring[(j + sides - 1) % sides]!)
        rise.subVectors((rings[i + 1] ?? ring)[j]!, (rings[i - 1] ?? ring)[j]!)
        turn.cross(rise).normalize()
        if (turn.dot(out.subVectors(p, middle)) < 0) turn.negate()
        wood.position.push(p.x, p.y, p.z)
        wood.normal.push(turn.x, turn.y, turn.z)
        wood.grain.push(j / sides + wound, along, radius)
        shelter.push(open?.(i, j) ?? 1)
        if (i && j) {
          const b = first + i * (sides + 1) + j, a = b - 1, under = sides + 1
          wood.index.push(a - under, b - under, b, a - under, b, a)
        }
      })
    })
  }

  function limb(points: Vector3[], radii: number[], sides: number) {
    let axis = new Vector3(1, 0, 0)
    let along = random() * 9
    const lines = points.map((p, i) => {
      if (i) along += p.distanceTo(points[i - 1]!)
      return along
    })
    const gnarl = random() * 9
    skin(points.map((p, i) => {
      const tangent = (points[i + 1] ?? p).clone().sub(points[i - 1] ?? p).normalize()
      const across = tangent.clone().cross(axis).normalize()
      axis = across.clone().cross(tangent).normalize()
      return Array.from({ length: sides + 1 }, (_, j) => {
        const angle = TAU * j / sides
        const knots = sides > 8 ? 1 + .09 * Math.sin(angle * 3 + lines[i]! * 2.2 + gnarl) + .06 * Math.sin(angle * 5 - lines[i]! * 3.7) : 1
        return p.clone().addScaledVector(axis, Math.cos(angle) * radii[i]! * knots).addScaledVector(across, Math.sin(angle) * radii[i]! * knots)
      })
    }), i => [lines[i]!, radii[i]!])
  }

  const curve = (points: Vector3[], steps: number) => {
    const out: Vector3[] = []
    for (let i = 0; i < points.length - 1; i++) {
      const b = points[i]!, c = points[i + 1]!, a = points[i - 1] ?? b, d = points[i + 2] ?? c
      for (let s = 0; s < steps; s++) {
        const t = s / steps, t2 = t * t, t3 = t2 * t
        out.push(new Vector3()
          .addScaledVector(a, -.5 * t3 + t2 - .5 * t).addScaledVector(b, 1.5 * t3 - 2.5 * t2 + 1)
          .addScaledVector(c, -1.5 * t3 + 2 * t2 + .5 * t).addScaledVector(d, .5 * t3 - .5 * t2))
      }
    }
    out.push(points.at(-1)!.clone())
    return out
  }

  // The trunk melts into its roots: one skin whose folds deepen into ridges as it spreads over the water.
  const ridges = Array.from({ length: 11 }, (_, i) => ({
    angle: (i + .38 * jitter()) / 11 * TAU, wide: .17 + .07 * random(), long: .82 + .22 * random(), phase: random() * TAU,
  }))
  const trunkSides = 320
  const outline = curve(TRUNK.map(([y, left, right]) => new Vector3(left, y, right)), 12)
  const lattice = (x: number, y: number, z: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
    return n - Math.floor(n)
  }
  const cloud = (x: number, y: number, z: number) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), eased = (t: number) => t * t * (3 - 2 * t)
    const p = eased(x - i), q = eased(y - j), r = eased(z - k)
    const edge = (b: number, c: number) => mix(lattice(i, j + b, k + c), lattice(i + 1, j + b, k + c), p)
    return mix(mix(edge(0, 0), edge(1, 0), q), mix(edge(0, 1), edge(1, 1), q), r)
  }
  /** Burls and scars of old limbs. The first is the stub on the right of the painted trunk. */
  const knots: readonly (readonly [angle: number, y: number, size: number, out: number])[] = [
    [.05, 2.66, .17, .17], [2.5, 1.72, .20, .10], [1.35, 2.15, .16, .10], [1.9, 1.15, .22, .12],
    [4.2, 2.2, .20, .13], [5.3, 1.5, .22, .12], [.75, 1.45, .18, .09],
  ]
  const apart = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
  /** How far a ridge strays around the trunk at each height. It strays most near the water. */
  const wander = (y: number, phase: number, spread: number) => .20 * Math.sin(y * 2.1 + phase) + .12 * Math.sin(y * 6.5 + phase) * spread
  const folded = (y: number) => {
    const spread = Math.exp(-Math.max(y, 0) / .95), homes = ridges.map(({ angle, phase }) => angle + wander(y, phase, spread))
    return Array.from({ length: trunkSides }, (_, j) => fold(j / trunkSides * TAU, y, spread, homes))
  }
  const fold = (angle: number, y: number, spread: number, homes: number[]) => {
    const turn = angle + .30 * y + .16 * Math.sin(y * 1.9 + Math.sin(angle) * 1.2)
    let ridge = 0
    for (const [i, { wide, long }] of ridges.entries()) {
      const off = apart(angle, homes[i]!)
      ridge = Math.max(ridge, long * Math.exp(-((off / (wide * (1.3 - .45 * spread))) ** 2)))
    }
    // Muscles under the bark, then cords that merge and part, all in a slow twist.
    const x = Math.cos(turn), z = Math.sin(turn)
    const muscle = cloud(x * 1.9 + 7, y * .9, z * 1.9)
    const cord = 1 - Math.abs(2 * cloud(x * 4.2 + 3, y * 1.15 + 5, z * 4.2) - 1)
    const strand = 1 - Math.abs(2 * cloud(x * 10 + 1, y * 2.4, z * 10 + 9) - 1)
    let burl = 0
    for (const [at, high, size, out] of knots) {
      const off = apart(angle, at) * .5
      const d = (off * off + (y - high) ** 2) / (size * size)
      burl += out * (Math.exp(-d) - .55 * Math.exp(-d * 9)) * 2
    }
    return 1 - (.10 + .64 * spread) * (1 - ridge) + .20 * (muscle - .5) + .15 * (cord - .6) * (1 + .5 * spread) + .06 * (strand - .6) * (1 + spread) + burl
  }
  let along = 0
  const lengths = outline.map((p, i) => i ? along += p.distanceTo(outline[i - 1]!) * .8 : 0)
  const folds = outline.map(({ y }) => folded(y))
  skin(outline.map(({ x: left, y, z: right }, i) => Array.from({ length: trunkSides + 1 }, (_, j) => {
    const angle = j / trunkSides * TAU, side = Math.cos(angle)
    const reach = mix(left, right, .5 + .5 * side) * (1 - .12 * Math.sin(angle) ** 2)
    return round(angle, reach * folds[i]![j % trunkSides]!, y)
  })), i => [lengths[i]!, Math.max(.3, (outline[i]!.x + outline[i]!.z) * .5 * .8)], (i, j) => {
    const own = folds[i]!, at = (step: number) => own[(j + step + trunkSides) % trunkSides]!
    const rim = Math.max(at(-7), at(7), at(-13) * .95, at(13) * .95)
    return Math.min(1, Math.max(0, 1 - 3.2 * (rim - at(0)) / rim))
  })

  // Thin roots run on from the ridges, dipping in and out of the water.
  function root(start: Vector3, angle: number, length: number, radius: number, depth: number, inside?: Vector3) {
    const points = [start]
    let heading = angle
    const steps = 6
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      heading += jitter() * .34
      const p = points.at(-1)!.clone().add(round(heading, length / steps, 0))
      p.y = start.y * (1 - t) ** 2 + .03 * Math.sin(i * 2.1 + angle * 3) * (1 - t) - .12 * t * t
      points.push(p)
      if (depth && (i === 2 || i === 3)) {
        const turn = (i === 2 ? .5 : -.5) * (random() > .5 ? 1 : -1)
        root(p.clone(), heading + turn, length * .55, radius * (1 - t) * .8, depth - 1, new Vector3(points.at(-2)!.x, p.y - .04, points.at(-2)!.z))
      }
    }
    if (inside) points.unshift(inside)
    const smooth = curve(points, 5)
    limb(smooth, smooth.map((_, i) => Math.max(.005, radius * (1 - i / (smooth.length - 1)) ** .8 * Math.min(1, .25 + i / 7))), 10)
  }
  for (const { angle: home, long, phase } of ridges) {
    // Where the wandering ridge meets the water.
    const angle = home + wander(0, phase, 1)
    const side = .5 + .5 * Math.cos(angle)
    const reach = mix(2.9, 2.2, side) * long * (1 - .12 * Math.sin(angle) ** 2)
    root(round(angle, reach * .66, .06), angle, 1.9 + 1.3 * random(), .11 + .05 * random(), 1)
  }

  const heart = place3(.3, 2.2, 0)
  /** `most` keeps drawn wood from swelling under the twigs it carries. */
  interface Joint { at: Vector3; parent: number; radius: number; path: number; most: number }
  const joints: Joint[] = []
  // The same places, and which way the wood runs there, as plain numbers: every twig is held against every joint.
  const spots = new Float64Array(MOST_JOINTS * 3), leads = new Float64Array(MOST_JOINTS * 4)
  const join = (at: Vector3, parent: number, radius: number, most = 1) => {
    const from = joints[parent]?.at ?? at, x = at.x - from.x, y = at.y - from.y, z = at.z - from.z, squared = x * x + y * y + z * z
    spots.set([at.x, at.y, at.z], joints.length * 3)
    leads.set([x, y, z, squared > 1e-6 ? Math.sqrt(squared) : 0], joints.length * 4)
    joints.push({ at, parent, radius, most, path: parent < 0 ? 0 : joints[parent]!.path + at.distanceTo(joints[parent]!.at) })
    return joints.length - 1
  }

  // The crown: traced on both sides of the trunk and turned around it, with a gentler arch front and back.
  const lump = (x: number, y: number, z: number) =>
    (Math.sin(x * 1.9 + 1.3 * Math.sin(z * 1.1)) + Math.sin(z * 2.3 + y * 1.4 + 1.1 * Math.sin(x * 1.3)) + Math.sin(y * 2.6 + x * .9)) / 3
  const LEFT = -CROWN_TOP[0]![0], RIGHT = CROWN_TOP.at(-1)![0]
  const rim = .26
  const local = new Vector3()
  const envelope = (p: Vector3) => {
    local.set(p.dot(ACROSS), p.y, p.dot(TOWARD))
    const far = Math.hypot(local.x, local.z * 1.1) + 1e-4
    const side = local.x / far, w = .5 + .5 * side, reach = mix(LEFT, RIGHT, w) - rim
    const u = far / reach, flat = Math.min(u, 1)
    const bumps = lump(p.x, p.y * .5, p.z)
    const top = mix(read(CROWN_TOP, -flat * LEFT), read(CROWN_TOP, flat * RIGHT), w) - .36 + .20 * bumps
    const traced = mix(read(CROWN_UNDER, -flat * LEFT), read(CROWN_UNDER, flat * RIGHT), w)
    const arch = mix(4.35, 4.5, flat * flat)
    const under = mix(Math.max(arch, traced), traced, Math.abs(side) ** 1.5) + .14 - .22 * lump(p.z * 1.5, 0, p.x * 1.5)
    return { top, under, u, reach }
  }
  /** Metres below the surface of the crown. Negative outside it. */
  const depth = (p: Vector3) => {
    const { top, under, u, reach } = envelope(p)
    return Math.min(top - p.y, p.y - under, (1 - u) * reach)
  }

  const base = join(place3(0, 2.6, 0), -1, .3)
  /** A curling branch that tapers to a twig, with smaller ones parting from it. */
  function sprout(from: Vector3, parent: number, ahead: Vector3, sideways: Vector3, long: number, radius: number, forks: number) {
    const reach = (forward: number, aside: number) => from.clone().addScaledVector(ahead, forward * long).addScaledVector(sideways, aside * long)
    const points = [from, reach(.24, .07), reach(.46, .24), reach(.62, .50), reach(.70, .80)]
    points.forEach((p, i) => { if (i) p.add(scatter(.045 * i * Math.min(1, long))) })
    for (let i = 1; i < points.length; i++) for (let k = 0; k < 6 && depth(points[i]!) < .12; k++) points[i]!.lerp(points[i - 1]!, .3)
    const line = curve(points, 4)
    let last = parent
    line.slice(1).forEach((p, i) => {
      const t = (i + 1) / (line.length - 1), thick = Math.max(FINEST, radius * (1 - t) ** 1.1)
      last = join(p, last, thick, thick * 1.25 + .003)
      if (!forks || (i !== 4 && i !== 8)) return
      const on = p.clone().sub(line[i]!).normalize()
      const away = sideways.clone().multiplyScalar(i === 4 ? -.7 : .5).addScaledVector(on.clone().cross(sideways), jitter()).normalize()
      sprout(p, last, on, away, long * (.55 - .1 * t), thick * .7, forks - 1)
    })
  }
  const traced: Vector3[] = [], shown: { across: number; up: number; toward: number; wide: number }[] = []
  /** Whether blossom here would hide a main bough from the opening view. */
  const hides = (p: Vector3, near: number) => {
    const across = p.dot(ACROSS), toward = p.dot(TOWARD)
    return shown.some(q => toward > q.toward && (q.up - p.y) ** 2 + (q.across - across) ** 2 < (near * q.wide) ** 2)
  }
  for (const [radius, toward, line] of BOUGHS) {
    const points = curve(trace(line).map(([x, y], i) => {
      const t = i / (line.length - 1)
      return place3(x, y, toward * (t * .55 + t * t * .45))
    }), 5)
    let parent = base
    points.forEach((p, i) => {
      const t = i / (points.length - 1)
      p.add(scatter(.035 * Math.min(1, t * 4)))
      const thick = radius * (1 - t) ** 1.25 + .012
      parent = join(p, parent, thick, thick * 1.12)
      if (t < .62) traced.push(p)
      if (t < .86 && Math.abs(toward) < 1.7) shown.push({ across: p.dot(ACROSS), up: p.y, toward: p.dot(TOWARD) - .1, wide: Math.min(1, .15 + (1 - t) * 1.5) })
      // Side branches leave along the bough, then curl away and thin out into the blossom.
      if (t < .24 || t > .94 || (i + Math.round(radius * 100)) % 3) return
      const ahead = (points[i + 1] ?? p).clone().sub(points[i - 1]!).normalize()
      const flat = ahead.clone().cross(UP).normalize()
      const spin = i * GOLDEN + random() * 1.2
      const sideways = flat.multiplyScalar(Math.cos(spin)).addScaledVector(UP, .25 + .7 * Math.sin(spin)).normalize()
      sprout(p, parent, ahead, sideways, 1.3 + 1.2 * random(), radius * .46 * (1 - t * .55), 2)
    })
  }

  // Start the crown from a fixed seed, so reshaping the wood leaves the blossom where it is.
  state = 1863114084
  // Twig tips crowd the surface. Tufts break the outline and tassels hang from the rim.
  const tips: { at: Vector3; off: number }[] = []
  const cell = .24, seats = new Map<string, Vector3[]>()
  const seat = (p: Vector3) => [Math.floor(p.x / cell), Math.floor(p.y / cell), Math.floor(p.z / cell)] as const
  const crowded = (p: Vector3) => {
    const [x, y, z] = seat(p)
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
      if (seats.get(`${x + i},${y + j},${z + k}`)?.some(q => q.distanceToSquared(p) < cell * cell)) return true
    }
    return false
  }
  const wanted = 3300
  for (let tries = 0; tries < 60000 && tips.length < wanted; tries++) {
    const angle = random() * TAU, u = random() ** .46
    const p = round(angle, u * (mix(LEFT, RIGHT, .5 + .5 * Math.cos(angle)) - rim) * (1 - .09 * Math.sin(angle) ** 2), 0)
    const { top, under } = envelope(p)
    if (top <= under) continue
    const pick = random()
    p.y = pick < .60 ? top - 1.3 * random() ** 1.6 : pick < .84 ? under + .9 * random() ** 1.5 : mix(under, top, random())
    const tuft = lump(p.x * 2.4, p.y * 2, p.z * 2.4)
    if (tuft > .12 && random() < .4) {
      const reach = (.12 + .42 * random()) * Math.min(1, tuft * 2.4)
      if (pick < .60) p.add(place3(p.dot(ACROSS) * .07, 1, p.dot(TOWARD) * .07).multiplyScalar(reach))
      else if (pick < .84 && u > .4) p.y -= reach * .8
    } else if (depth(p) < 0) continue
    if (p.y < 1.6 || crowded(p)) continue
    // Leave the arch under the boughs open.
    if (traced.some(q => p.y < q.y + .15 && Math.hypot(p.x - q.x, p.z - q.z) < .5 && Math.hypot(q.x, q.z) < 2.6)) continue
    if (hides(p, .22)) continue
    let off = 1e9
    for (let i = 0; i < joints.length * 3; i += 3) {
      const x = spots[i]! - p.x, y = spots[i + 1]! - p.y, z = spots[i + 2]! - p.z, far = x * x + y * y + z * z
      if (far < off) off = far
    }
    const key = seat(p).join()
    seats.set(key, [...seats.get(key) ?? [], p])
    tips.push({ at: p, off })
  }
  for (const [x, y, dx, dy] of SPRIGS) {
    for (let copy = 0; copy < 2; copy++) {
      const foot = place3((x - FOOT[0]) * METRE, (FOOT[1] - y) * METRE, jitter() * .9)
      const back = place3(-dx, -dy, 0).normalize()
      const long = .55 + .35 * random()
      if (copy) foot.addScaledVector(back, .15).add(place3(dy * jitter() * .3, dx * jitter() * .3, 0))
      for (let k = 0; k < 6; k++) {
        const at = foot.clone().addScaledVector(back, long * k / 5).add(scatter(.03 + .02 * k))
        tips.push({ at, off: 50 - k * .01 + copy })
      }
    }
  }
  tips.sort((a, b) => a.off - b.off)

  // Each tip joins the nearest wood that already leads its way, so twigs fan outward.
  const twigs: number[] = []
  for (const { at } of tips) {
    let best = 1e9, nearest = 1e18, parent = base
    for (let i = 1; i < joints.length; i++) {
      const x = at.x - spots[i * 3]!, y = at.y - spots[i * 3 + 1]!, z = at.z - spots[i * 3 + 2]!, squared = x * x + y * y + z * z
      if (squared > nearest) continue
      const far = Math.sqrt(squared), k = i * 4, long = leads[k + 3]!
      const forward = long ? (leads[k]! * x + leads[k + 1]! * y + leads[k + 2]! * z) / (long * far) : 1
      const cost = far * (1.7 - .7 * forward) + joints[i]!.path * .03
      if (cost < best) { best = cost; nearest = best * best; parent = i }
    }
    const from = joints[parent]!.at, gap = from.distanceTo(at)
    const steps = gap > .5 ? Math.ceil(gap / .35) : 1
    let last = parent
    for (let s = 1; s < steps; s++) last = join(from.clone().lerp(at, s / steps).add(scatter(.045)), last, .004)
    twigs.push(join(at, last, .004))
  }

  // Wood is as thick as everything it carries.
  const children: number[][] = joints.map(() => [])
  const load = joints.map(() => 0)
  for (let i = joints.length - 1; i > 0; i--) {
    const joint = joints[i]!
    const own = children[i]!.length ? Math.min(.16, load[i]! ** (1 / 2.5)) : FINEST
    joint.radius = Math.min(joint.most, Math.max(joint.radius, own))
    load[joint.parent]! += own ** 2.5
    children[joint.parent]!.push(i)
  }
  const starts: [from: number, next: number][] = children[base]!.map(kid => [base, kid])
  while (starts.length) {
    const [from, next] = starts.pop()!
    const chain = from === base ? [] : [from]
    let at: number | undefined = next
    while (at !== undefined) {
      chain.push(at)
      const kids: number[] = children[at]!.sort((a, b) => joints[b]!.radius - joints[a]!.radius)
      for (const kid of kids.slice(1)) starts.push([at, kid])
      at = kids[0]
    }
    if (chain.length < 2) continue
    const radius = joints[next]!.radius
    const radii = chain.map((i, k) => k || from === base ? joints[i]!.radius : Math.min(radius * 1.2, joints[i]!.radius))
    const steps = radius > .05 ? 3 : 2
    const points = curve(chain.map(i => joints[i]!.at), steps)
    limb(points, points.map((_, i) => {
      const k = Math.min(Math.floor(i / steps), radii.length - 2)
      return mix(radii[k]!, radii[k + 1]!, i / steps - k)
    }), radius > .1 ? 16 : radius > .05 ? 8 : radius > .02 ? 5 : 3)
  }

  // A lace of finest twigs over the blossom, fanning the way each twig grew.
  if (quality !== "low") for (const twig of twigs) {
    const { at, parent } = joints[twig]!
    const ahead = at.clone().sub(joints[parent]!.at).normalize().addScaledVector(at.clone().sub(heart).normalize(), .5)
    for (let k = 0; k < 2; k++) {
      const start = at.clone().lerp(joints[parent]!.at, .55 * random())
      const bend = start.clone().addScaledVector(ahead, .10).add(scatter(.07))
      const end = bend.clone().addScaledVector(ahead, .12).add(scatter(.11))
      limb([start, bend, end], [FINEST * .9, FINEST * .7, FINEST * .35], 3)
    }
  }

  // Embers smoulder a little way inside the crown, in loose groups.
  const lights: Vector3[] = []
  for (let i = 0; i < 2500 && lights.length < 150; i++) {
    const p = joints[twigs[Math.floor(random() * twigs.length)]!]!.at
    const inside = depth(p)
    if (inside < .02 || inside > .4 || random() < (p.y - 2.5) / 8.5) continue
    const group = 1 + Math.floor(random() * 3)
    for (let k = 0; k < group; k++) lights.push(p.clone().add(scatter(.08 + .3 * k)))
  }
  const embers = new Float32Array(lights.flatMap(({ x, y, z }) => [x, y, z, random()]))

  const density = (p: Vector3) => Math.min(1, Math.max(0, (depth(p) + .1) / .3))
  const buried = (p: Vector3, toward: Vector3) => {
    const at = p.clone()
    let sum = 0
    for (let step = .22; step < 5; step *= 1.35) {
      at.addScaledVector(toward, step)
      sum += density(at) * step
    }
    return sum
  }
  // The painting's sun: low on the left and a little behind.
  const sun = new Vector3(0, .05, 0).addScaledVector(ACROSS, -.85).addScaledVector(TOWARD, -.5).normalize()
  const each = { low: 5, medium: 8, high: 11 }[quality]
  const bare = joints.filter(({ radius }, i) => i && radius > .035).map(({ at: { x, y, z }, radius }) => ({ x, y, z, room: (radius * 2.2 + .04) ** 2 }))
  const place: number[] = [], facing: number[] = [], light: number[] = []
  for (const twig of twigs) {
    const tip = joints[twig]!.at, before = joints[joints[twig]!.parent]!.at
    const tone = jitter() * .06
    const outward = tip.clone().sub(heart).normalize()
    const soaked = buried(tip, sun), shaded = buried(tip, UP)
    const deep = depth(tip)
    for (let k = 0; k < each; k++) {
      const p = tip.clone().lerp(before, Math.max(0, random() * 1.15 - .25)).add(scatter(.17))
      // Blossom sits just behind its twig, which leaves the twig drawn over it.
      p.addScaledVector(outward, deep < .25 ? 0 : -.09)
      if (bare.some(q => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 < q.room)) continue
      if (hides(p, .23)) continue
      const out = outward.clone().add(scatter(.8)).normalize()
      const size = (.115 + .065 * random()) * Math.sqrt(11 / each)
      let warm = 0, phase = 0, nearest = 1e9
      for (let n = 0; n < lights.length; n++) {
        const d = lights[n]!.distanceToSquared(p)
        warm += 1 / (1 + d * 17) ** 2
        if (d < nearest) { nearest = d; phase = embers[n * 4 + 3]! }
      }
      place.push(p.x, p.y, p.z, size)
      facing.push(out.x, out.y, out.z, random())
      light.push(Math.exp(-soaked * .72) + tone, Math.exp(-shaded * .9), warm, phase)
    }
  }
  return {
    wood, embers,
    sprays: {
      place: new Float32Array(place), facing: new Float32Array(facing), light: new Float32Array(light), count: place.length / 4,
    },
  }
}
