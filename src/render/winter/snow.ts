import { groundHeight } from "../../graphics/winter-place"

/** Corners around the piano, rings of them out to the hills, and how many of either the largest square spans. */
const AROUND = 256, RINGS = 128, SQUARE = 16

/** Snow out to the hills, with the ice. Rings around the piano widen with distance, and triangles are only small where the ground bends: tiny ones in the distance would shade each pixel several times. */
export function moldSnow(rough: number) {
  const radii = [0], total = (RINGS + 1) * AROUND, from = new Float32Array(total * 3), leans = new Float32Array(total * 3), id = (ring: number, a: number) => ring * AROUND + (a & AROUND - 1)
  for (let i = 0; i < RINGS; i++) radii.push(radii[i]! + Math.max(.138, radii[i]! * .0345))
  radii.forEach((radius, ring) => {
    for (let a = 0; a < AROUND; a++) {
      const turn = a / AROUND * Math.PI * 2, x = Math.cos(turn) * radius, z = Math.sin(turn) * radius, i = id(ring, a) * 3
      from[i] = x
      from[i + 1] = groundHeight(x, z)
      from[i + 2] = z
    }
  })
  for (let ring = 0; ring <= RINGS; ring++) for (let a = 0; a < AROUND; a++) {
    const o = id(Math.min(ring + 1, RINGS), a) * 3, i = id(Math.max(ring - 1, 0), a) * 3, l = id(Math.max(ring, 1), a - 1) * 3, g = id(Math.max(ring, 1), a + 1) * 3, at = id(ring, a) * 3
    const ux = from[o]! - from[i]!, uy = from[o + 1]! - from[i + 1]!, uz = from[o + 2]! - from[i + 2]!, vx = from[g]! - from[l]!, vy = from[g + 1]! - from[l + 1]!, vz = from[g + 2]! - from[l + 2]!
    const x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, long = Math.hypot(x, y, z)
    leans.set(ring ? [x / long, y / long, z / long] : [0, 1, 0], at)
  }

  // Each corner halves the line between two others. It stays if the ground there is off that line, or leans another way.
  const kept = new Uint8Array(total), keep = (ring: number, a: number) => { if (ring >= 0 && ring <= RINGS) kept[id(ring, a)] = 1 }
  const judge = (at: number, one: number, other: number) => {
    const m = at * 3, a = one * 3, b = other * 3, x = leans[a]! + leans[b]!, y = leans[a + 1]! + leans[b + 1]!, z = leans[a + 2]! + leans[b + 2]!, long = Math.hypot(x, y, z)
    let off = 0
    for (let k = 0; k < 3; k++) off += (from[m + k]! - (from[a + k]! + from[b + k]!) / 2) * leans[m + k]!
    const lean = Math.hypot(x / long - leans[m]!, y / long - leans[m + 1]!, z / long - leans[m + 2]!), far = rough * Math.max(1, Math.hypot(from[m]!, from[m + 2]!) / 12)
    if (Math.abs(off) > .004 * far || lean > .02 * far) kept[at] = 1
  }
  // From the finest squares up, because a corner that stays needs those of the larger squares around it.
  for (let half = 1; half < SQUARE; half *= 2) {
    const whole = half * 2
    for (let ring = 0; ring <= RINGS; ring += half) {
      const along = ring / half % 2 === 0
      for (let a = along ? half : 0; a < AROUND; a += whole) {
        const at = id(ring, a), [r, s] = along ? [0, half] : [half, 0]
        if (!kept[at]) judge(at, id(ring - r, a - s), id(ring + r, a + s))
        if (!kept[at]) continue
        keep(ring - s, a - r)
        keep(ring + s, a + r)
      }
    }
    for (let ring = half; ring < RINGS; ring += whole) for (let a = half; a < AROUND; a += whole) {
      const at = id(ring, a), s = ((ring - half) / whole + (a - half) / whole) % 2 ? -half : half
      if (!kept[at]) judge(at, id(ring - half, a - s), id(ring + half, a + s))
      if (whole === SQUARE) kept[at] = 1
      else if (kept[at]) {
        keep(ring - half, a + s)
        keep(ring + half, a - s)
      }
    }
  }

  const places = new Int32Array(total).fill(-1), used: number[] = [], index: number[] = []
  const corner = (ring: number, a: number) => {
    const at = id(ring, a)
    if (places[at]! < 0) places[at] = used.push(at) - 1
    index.push(places[at]!)
  }
  const face = (r1: number, a1: number, r2: number, a2: number, r3: number, a3: number) => {
    const ring = (r1 + r2) / 2, a = (a1 + a2) / 2
    if (Number.isInteger(ring) && Number.isInteger(a) && kept[id(ring, a)]) {
      face(r3, a3, r1, a1, ring, a)
      face(r2, a2, r3, a3, ring, a)
    } else {
      corner(r1, a1)
      corner(r2, a2)
      corner(r3, a3)
    }
  }
  for (let r = 0, s = SQUARE; r < RINGS; r += s) for (let a = 0; a < AROUND; a += s) {
    const middle = [r + s / 2, a + s / 2] as const
    face(r, a, r, a + s, ...middle)
    face(r, a + s, r + s, a + s, ...middle)
    face(r + s, a + s, r + s, a, ...middle)
    face(r + s, a, r, a, ...middle)
  }
  const pick = (all: Float32Array) => {
    const out = new Float32Array(used.length * 3)
    used.forEach((at, i) => out.set(all.subarray(at * 3, at * 3 + 3), i * 3))
    return out
  }
  return { position: pick(from), normal: pick(leans), index: Uint32Array.from(index) }
}
