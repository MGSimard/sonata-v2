// Lays surfaces out flat on one map, so light that never changes can be worked out once and kept there.

/** Texels around each chart, for the blur between neighbouring texels. */
const EDGE = 1.5

/** Triangles standing in the world. `index` is rewritten, because a vertex between two charts needs a place on each. */
export interface Sheet {
  position: Float32Array; index: Uint32Array
  /** How many metres a texel covers. */
  texel: number
  /** No chart reaches farther than this many metres. A skirting board round the whole room would leave its middle empty. */
  most?: number
}
export interface Unfolded {
  /** For each vertex past the old ones, which one it copies. */
  copies: Uint32Array
  /** Where every vertex lies on the map, in texels. */
  at: Float32Array
}

/** Cuts a sheet into charts of neighbouring triangles that face the same way, up, down or along one of the walls, and gives each vertex its chart. */
function cut({ position, index, texel, most = 100 }: Sheet) {
  // Vertices past the old ones are copies. `next` leads from a vertex to its copies, and `ways` says for which triangles each is meant.
  const count = position.length / 3, room = count + index.length, next = new Int32Array(room).fill(-1), ways = new Int32Array(room).fill(-1), owner = new Uint32Array(room), copied = new Uint32Array(index.length)
  let total = count
  const find = (v: number) => {
    while (owner[v] !== v) v = owner[v] = owner[owner[v]!]!
    return v
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]! * 3, b = index[i + 1]! * 3, c = index[i + 2]! * 3, ax = position[a]!, ay = position[a + 1]!, az = position[a + 2]!
    const ux = position[b]! - ax, uy = position[b + 1]! - ay, uz = position[b + 2]! - az, vx = position[c]! - ax, vy = position[c + 1]! - ay, vz = position[c + 2]! - az
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z)
    const axis = Y >= X && Y >= Z ? 1 : X >= Z ? 0 : 2, cell = (from: number, along: number, across: number) => Math.floor((from + (along + across) / 3) / most) + 64
    const way = (((cell(ax, ux, vx) << 7) + cell(ay, uy, vy) << 7) + cell(az, uz, vz)) * 6 + axis * 2 + +((axis === 0 ? x : axis === 1 ? y : z) < 0)
    let root = -1
    for (let k = 0; k < 3; k++) {
      const v = index[i + k]!
      let own = v
      while (ways[own] !== way) {
        if (ways[own] === -1) {
          ways[own] = way
          owner[own] = own
        } else if (next[own] === -1) {
          copied[total - count] = v
          ways[total] = way
          owner[total] = total
          own = next[own] = total++
        } else own = next[own]!
      }
      index[i + k] = own
      const top = find(own)
      if (root < 0) root = top
      else owner[top] = root
    }
  }

  const from = (v: number) => (v < count ? v : copied[v - count]!) * 3, flatX = new Float32Array(total), flatY = new Float32Array(total)
  const left = new Float32Array(total).fill(1e9), low = left.slice(), right = new Float32Array(total).fill(-1e9), high = right.slice(), roots: number[] = []
  for (let v = 0; v < total; v++) {
    if (ways[v] === -1) continue
    const axis = ways[v]! % 6 >> 1, p = from(v), x = flatX[v] = position[p + (axis === 0 ? 2 : 0)]!, y = flatY[v] = position[p + (axis === 1 ? 2 : 1)]!, root = owner[v] = find(v)
    if (root === v) roots.push(v)
    if (x < left[root]!) left[root] = x
    if (x > right[root]!) right[root] = x
    if (y < low[root]!) low[root] = y
    if (y > high[root]!) high[root] = y
  }
  const charts = roots.map(root => {
    // What is thinner than a texel lies over the middle of one, or it could slip between two.
    const wide = (right[root]! - left[root]!) / texel, tall = (high[root]! - low[root]!) / texel, inset = (long: number) => long < 1 ? EDGE - long / 2 : EDGE
    return { root, wide: Math.ceil(wide + EDGE * 2), high: Math.ceil(tall + EDGE * 2), x: inset(wide), y: inset(tall) }
  })
  return {
    charts, place(): Unfolded {
      for (const { root, x, y } of charts) {
        right[root] = x - left[root]! / texel
        high[root] = y - low[root]! / texel
      }
      const at = new Float32Array(total * 2)
      for (let v = 0; v < total; v++) {
        if (ways[v] === -1) continue
        at[v * 2] = right[owner[v]!]! + flatX[v]! / texel
        at[v * 2 + 1] = high[owner[v]!]! + flatY[v]! / texel
      }
      return { copies: copied.slice(0, total - count), at }
    },
  }
}

/** Lays all the sheets' charts on one map of this width. */
export function unfold(sheets: Sheet[], width: number) {
  const made = sheets.map(cut)
  let x = 0, y = 0, row = 0
  for (const chart of made.flatMap(({ charts }) => charts).sort((a, b) => b.high - a.high)) {
    if (x + chart.wide > width) {
      y += row
      x = row = 0
    }
    chart.x += x
    chart.y += y
    x += chart.wide
    row = Math.max(row, chart.high)
  }
  return { width, height: y + row, sheets: made.map(({ place }) => place()) }
}
