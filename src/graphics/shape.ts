import type { Matrix4 } from "./space"

/** Triangles, with a normal and a place on its picture for every corner. */
export interface Shape { position: ArrayLike<number>; normal: ArrayLike<number>; uv: ArrayLike<number>; index: ArrayLike<number> }

/** Normals that turn smoothly from each triangle to those that share its corners. */
export function smoothNormals(position: ArrayLike<number>, index: ArrayLike<number>) {
  const normal = new Float32Array(position.length)
  for (let i = 0; i < index.length; i += 3) {
    const [p, q, r] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3] as const
    const a = position[r]! - position[q]!, b = position[r + 1]! - position[q + 1]!, c = position[r + 2]! - position[q + 2]!
    const d = position[p]! - position[q]!, e = position[p + 1]! - position[q + 1]!, f = position[p + 2]! - position[q + 2]!
    for (const at of [p, q, r]) {
      normal[at]! += b * f - c * e
      normal[at + 1]! += c * d - a * f
      normal[at + 2]! += a * e - b * d
    }
  }
  for (let i = 0; i < normal.length; i += 3) {
    const long = Math.hypot(normal[i]!, normal[i + 1]!, normal[i + 2]!) || 1
    for (let k = 0; k < 3; k++) normal[i + k]! /= long
  }
  return normal
}

/** A flat rectangle around the origin that faces along z. */
export const plane = (width: number, height: number): Shape => {
  const x = width / 2, y = height / 2
  return { position: [-x, y, 0, x, y, 0, -x, -y, 0, x, -y, 0], normal: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], uv: [0, 1, 1, 1, 0, 0, 1, 0], index: [0, 2, 1, 2, 3, 1] }
}

/** A box around the origin, one metre each way unless told otherwise. */
export function box(width = 1, height = 1, depth = 1): Shape {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], size = [width, height, depth]
  // For each side: which way it faces, then the ways its picture runs across and up.
  for (const [out, way, across, along, up, rise] of [[0, 1, 2, -1, 1, 1], [0, -1, 2, 1, 1, 1], [1, 1, 0, 1, 2, -1], [1, -1, 0, 1, 2, 1], [2, 1, 0, 1, 1, 1], [2, -1, 0, -1, 1, 1]] as const) {
    const first = position.length / 3
    for (const v of [1, 0]) for (const u of [0, 1]) {
      const corner = [0, 0, 0], facing = [0, 0, 0]
      corner[out] = way * size[out]! / 2
      corner[across] = (u - .5) * along * size[across]!
      corner[up] = (v - .5) * rise * size[up]!
      facing[out] = way
      position.push(...corner)
      normal.push(...facing)
      uv.push(u, v)
    }
    index.push(first, first + 2, first + 1, first + 2, first + 3, first + 1)
  }
  return { position, normal, uv, index }
}

/** What a profile of [radius, height] sweeps out on its way round the y axis. */
export function lathe(profile: (readonly [number, number])[], sides: number): Shape {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], last = profile.length - 1
  const facing = profile.map((_, i) => {
    let [x, y] = [0, 0]
    for (const k of [i - 1, i]) if (k >= 0 && k < last) {
      x += profile[k + 1]![1] - profile[k]![1]
      y -= profile[k + 1]![0] - profile[k]![0]
    }
    const long = Math.hypot(x, y) || 1
    return [x / long, y / long] as const
  })
  for (let i = 0; i <= sides; i++) {
    const angle = i / sides * Math.PI * 2, s = Math.sin(angle), c = Math.cos(angle)
    profile.forEach(([r, y], j) => {
      const [x, up] = facing[j]!
      position.push(r * s, y, r * c)
      normal.push(x * s, up, x * c)
      uv.push(i / sides, j / last)
      if (i === sides || j === last) return
      const a = i * (last + 1) + j, b = a + last + 1
      index.push(a, b, a + 1, b + 1, a + 1, b)
    })
  }
  return { position, normal, uv, index }
}

/** A closed cylinder around the origin, with a radius and a height of one metre. */
export function cylinder(sides: number): Shape {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
  const ring = (y: number, up: number) => {
    const first = position.length / 3
    for (let i = 0; i <= sides; i++) {
      const angle = i / sides * Math.PI * 2, s = Math.sin(angle), c = Math.cos(angle)
      position.push(s, y, c)
      normal.push(...(up ? [0, up, 0] : [s, 0, c]))
      uv.push(...(up ? [c / 2 + .5, s / 2 * up + .5] : [i / sides, y + .5]))
    }
    return first
  }
  const top = ring(.5, 0), foot = ring(-.5, 0)
  for (let i = 0; i < sides; i++) index.push(top + i, foot + i, top + i + 1, foot + i, foot + i + 1, top + i + 1)
  for (const up of [1, -1]) {
    const middle = position.length / 3
    position.push(0, up / 2, 0)
    normal.push(0, up, 0)
    uv.push(.5, .5)
    const rim = ring(up / 2, up)
    for (let i = 0; i < sides; i++) index.push(...(up > 0 ? [rim + i, rim + i + 1, middle] : [rim + i + 1, rim + i, middle]))
  }
  return { position, normal, uv, index }
}

/** A shape in one finish, standing where it was drawn or at each of `places`, which may have a colour each. */
export interface Piece<Finish> { shape: Shape; finish: Finish; places?: Matrix4[]; tints?: number[] }

/** A strip with two points at every sample. Its faces point along (sample direction) × (second point − first). */
export function ribbon(samples: readonly number[], section: (sample: number) => readonly (readonly number[])[], picture: (point: readonly number[]) => readonly number[], place: (point: readonly number[]) => readonly number[]): Shape {
  const position: number[] = [], uv: number[] = [], index: number[] = []
  samples.forEach((sample, i) => {
    for (const point of section(sample)) {
      position.push(...place(point))
      uv.push(...picture(point))
    }
    const j = i * 2
    if (i) index.push(j - 2, j, j + 1, j - 2, j + 1, j - 1)
  })
  return { position, uv, index, normal: smoothNormals(position, index) }
}
