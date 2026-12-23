// Triangles in groups of neighbours, so those off screen are never sent, and those that nothing dissolves need no fragment shader.

type Vec3 = readonly [number, number, number]
/** Where a point of the model stands in the world. It may only swap, flip, stretch and move the axes, so a box stays a box. */
type Place = (x: number, y: number, z: number) => Vec3

/** A run of triangles, `from` up to `to`, with the ball that holds it. */
export interface Group { from: number; to: number; centre: Vec3; radius: number; low: number; high: number }
export type Run = [from: number, to: number]
export type Plane = readonly [number, number, number, number]

/** Puts the nearer half of all[from..to] along one axis before `half`, the farther half after it, and leaves each unordered. */
function halved(all: Uint32Array, middle: Float32Array, axis: number, from: number, to: number, half: number) {
  const at = (i: number) => middle[all[i]! * 3 + axis]!
  while (from < to) {
    const a = at(from), b = at((from + to) >> 1), c = at(to), pivot = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c))
    let i = from, j = to
    while (i <= j) {
      while (at(i) < pivot) i++
      while (at(j) > pivot) j--
      if (i <= j) { const t = all[i]!; all[i++] = all[j]!; all[j--] = t }
    }
    if (half <= j) to = j
    else if (half >= i) from = i
    else return
  }
}

/** Reorders an index by halving space until a group holds at most `most` triangles. `first` is where the index starts in its buffer, in triangles. */
export function grouped(position: ArrayLike<number>, index: ArrayLike<number>, most: number, place: Place, first = 0) {
  const count = index.length / 3, middle = new Float32Array(count * 3), all = new Uint32Array(count), spans: Run[] = []
  for (let t = 0; t < count; t++) {
    all[t] = t
    for (let k = 0; k < 3; k++) middle[t * 3 + k] = (position[index[t * 3]! * 3 + k]! + position[index[t * 3 + 1]! * 3 + k]! + position[index[t * 3 + 2]! * 3 + k]!) / 3
  }
  const split = (from: number, to: number) => {
    if (to - from <= most) return void spans.push([from, to])
    let x = 1e9, y = 1e9, z = 1e9, X = -1e9, Y = -1e9, Z = -1e9
    for (let i = from; i < to; i++) {
      const t = all[i]! * 3, a = middle[t]!, b = middle[t + 1]!, c = middle[t + 2]!
      if (a < x) x = a
      if (a > X) X = a
      if (b < y) y = b
      if (b > Y) Y = b
      if (c < z) z = c
      if (c > Z) Z = c
    }
    const wide = [X - x, Y - y, Z - z], half = (from + to) >> 1
    halved(all, middle, wide.indexOf(Math.max(...wide)), from, to - 1, half)
    split(from, half)
    split(half, to)
  }
  split(0, count)
  const out = new Uint32Array(index.length)
  const groups = spans.map(([from, to]): Group => {
    let x = 1e9, y = 1e9, z = 1e9, X = -1e9, Y = -1e9, Z = -1e9
    // Inside a group the old order comes back, which suits the card's vertex cache.
    all.subarray(from, to).sort()
    for (let i = from; i < to; i++) for (let c = 0; c < 3; c++) {
      const v = index[all[i]! * 3 + c]!, a = position[v * 3]!, b = position[v * 3 + 1]!, d = position[v * 3 + 2]!
      out[i * 3 + c] = v
      if (a < x) x = a
      if (a > X) X = a
      if (b < y) y = b
      if (b > Y) Y = b
      if (d < z) z = d
      if (d > Z) Z = d
    }
    const one = place(x, y, z), other = place(X, Y, Z), low = one.map((v, k) => Math.min(v, other[k]!)), high = one.map((v, k) => Math.max(v, other[k]!))
    return {
      from: from + first, to: to + first, centre: low.map((l, k) => (l + high[k]!) / 2) as unknown as Vec3, low: low[1]!, high: high[1]!,
      // The sway moves the tree by up to 6 cm.
      radius: Math.hypot(...low.map((l, k) => high[k]! - l)) / 2 + .1,
    }
  })
  return { index: out, groups }
}

/** The four sides of a view, pointing in. */
export const sides = (m: Float32Array) => ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([x, y]): Plane => {
  const [a, b, c, d] = [0, 1, 2, 3].map(k => m[k * 4 + 3]! + x * m[k * 4]! + y * m[k * 4 + 1]!) as [number, number, number, number]
  const long = Math.hypot(a, b, c)
  return [a / long, b / long, c / long, d / long]
})
const outside = (planes: Plane[], [x, y, z]: Vec3, r: number) => planes.some(p => p[0] * x + p[1] * y + p[2] * z + p[3] < -r)

function join(runs: Run[], { from, to }: Group) {
  const last = runs.at(-1)
  if (last?.[1] === from) last[1] = to
  else runs.push([from, to])
}

export function inView(groups: Group[], planes: Plane[]) {
  const runs: Run[] = []
  for (const group of groups) if (!outside(planes, group.centre, group.radius)) join(runs, group)
  return runs
}

/** Metres from a point to the nearest of the groups. */
export const nearest = (groups: Group[], eye: Vec3) => Math.max(0, Math.min(...groups.map(({ centre, radius }) => Math.hypot(centre[0] - eye[0], centre[1] - eye[1], centre[2] - eye[2]) - radius)))

/** The wood in view. What lies near the line from the eye to the piano, or under water, may dissolve and goes apart. */
export function woodInView(groups: Group[], planes: Plane[], eye: Vec3) {
  const whole: Run[] = [], loose: Run[] = [], aim = [0, .9, -.6] as const
  const path = [eye[0] - aim[0], Math.abs(eye[1]) - aim[1], eye[2] - aim[2]] as const, long = path[0] ** 2 + path[1] ** 2 + path[2] ** 2
  for (const group of groups) {
    const { centre, radius } = group
    if (outside(planes, centre, radius)) continue
    const x = centre[0] - aim[0], y = centre[1] - aim[1], z = centre[2] - aim[2]
    const t = Math.min(1, Math.max(0, (x * path[0] + y * path[1] + z * path[2]) / long))
    const off = Math.hypot(x - t * path[0], y - t * path[1], z - t * path[2])
    join(group.low >= 0 && (group.high < 1 || off - radius > 1.9) ? whole : loose, group)
  }
  return { whole, loose }
}

/** Which of the koi or whales a view can see. A body lies along its route, head first. */
export function swimmersInView(numbers: Float32Array, alive: number, routes: Float32Array, planes: Plane[], [long, wide]: readonly [number, number]) {
  const seen: number[] = []
  for (let i = 0; i < alive; i++) {
    const [row, total, at, size] = numbers.subarray(i * 16, i * 16 + 4) as unknown as [number, number, number, number], r = Math.round(row) * 2
    const stop = (distance: number) => {
      const x = Math.min(1, Math.max(0, distance / total)) * 127, k = Math.min(126, Math.floor(x)), w = x - k, a = (r * 128 + k) * 4
      return [0, 1, 2].map(n => routes[a + n]! * (1 - w) + routes[a + 4 + n]! * w)
    }
    // Off either end of its route a body goes on straight, so its own length covers the rest.
    const head = stop(at), tail = stop(at - long * size), over = Math.max(0, at - total, long * size - at)
    const centre = head.map((h, n) => (h + tail[n]!) / 2) as unknown as Vec3
    const radius = Math.hypot(...head.map((h, n) => h - tail[n]!)) / 2 + long * size * .25 + wide * size + over
    if (!outside(planes, centre, radius)) seen.push(i)
  }
  return seen
}
