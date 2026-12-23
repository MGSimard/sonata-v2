// Lays surfaces out flat on one map, so light that never changes can be worked out once and kept there.

/** Texels between the charts, for the blur between neighbouring texels. */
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

/**
 * Cuts each sheet into charts of neighbouring triangles that face the same way, up, down or along one of the walls,
 * and packs them all onto one map of this width.
 */
export function unfold(sheets: Sheet[], width: number) {
  interface Chart { wide: number; high: number; x: number; y: number; left: number; low: number }
  const charts: Chart[] = [], made = sheets.map(({ position, index, texel, most = 100 }) => {
    const count = position.length / 3, places = new Map<number, number>(), copies: number[] = [], ways: number[] = [], owners: number[] = []
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i]! * 3, b = index[i + 1]! * 3, c = index[i + 2]! * 3
      const ux = position[b]! - position[a]!, uy = position[b + 1]! - position[a + 1]!, uz = position[b + 2]! - position[a + 2]!
      const vx = position[c]! - position[a]!, vy = position[c + 1]! - position[a + 1]!, vz = position[c + 2]! - position[a + 2]!
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z)
      const axis = Y >= X && Y >= Z ? 1 : X >= Z ? 0 : 2, way = axis * 2 + +((axis === 0 ? x : axis === 1 ? y : z) < 0)
      const cell = (k: number) => Math.floor((position[a + k]! + position[b + k]! + position[c + k]!) / 3 / most) + 64, from = ((cell(0) * 128 + cell(1)) * 128 + cell(2)) * 6 + way
      for (let k = 0; k < 3; k++) {
        const v = index[i + k]!, key = v + from * count
        let own = places.get(key)
        if (own === undefined) {
          // The first way a vertex faces keeps the old one.
          const taken = ways[v] !== undefined
          own = taken ? count + copies.length : v
          if (taken) copies.push(v)
          places.set(key, own)
          ways[own] = way
          owners[own] = own
        }
        index[i + k] = own
      }
    }
    const find = (v: number) => {
      while (owners[v] !== v) v = owners[v] = owners[owners[v]!]!
      return v
    }
    for (let i = 0; i < index.length; i += 3) {
      const a = find(index[i]!), b = find(index[i + 1]!), c = find(index[i + 2]!)
      owners[b] = a
      owners[c] = a
    }
    const total = count + copies.length, boxes = new Map<number, [left: number, low: number, right: number, high: number]>(), flat = (v: number): [number, number] => {
      const from = (v < count ? v : copies[v - count]!) * 3, axis = ways[v]! >> 1
      return [position[from + (axis === 0 ? 2 : 0)]!, position[from + (axis === 1 ? 2 : 1)]!]
    }
    for (let v = 0; v < total; v++) {
      if (ways[v] === undefined) continue
      const owner = find(v), [x, y] = flat(v), box = boxes.get(owner)
      if (!box) boxes.set(owner, [x, y, x, y])
      else {
        if (x < box[0]) box[0] = x
        if (y < box[1]) box[1] = y
        if (x > box[2]) box[2] = x
        if (y > box[3]) box[3] = y
      }
    }
    const own = new Map<number, Chart>()
    for (const [owner, [left, low, right, high]] of boxes) {
      // What is thinner than a texel lies over the middle of one, or it could slip between two.
      const wide = (right - left) / texel, tall = (high - low) / texel, inset = (long: number) => long < 1 ? long / 2 * texel : 0
      const chart = { wide: Math.ceil(wide + EDGE * 2), high: Math.ceil(tall + EDGE * 2), x: 0, y: 0, left: left + inset(wide), low: low + inset(tall) }
      own.set(owner, chart)
      charts.push(chart)
    }
    return { copies: Uint32Array.from(copies), total, ways, find, flat, own, texel }
  })

  let x = 0, y = 0, row = 0
  for (const chart of charts.sort((a, b) => b.high - a.high)) {
    if (x + chart.wide > width) {
      y += row
      x = row = 0
    }
    chart.x = x
    chart.y = y
    x += chart.wide
    row = Math.max(row, chart.high)
  }
  return {
    width, height: y + row, charts: charts.length,
    sheets: made.map(({ copies, total, ways, find, flat, own, texel }): Unfolded => {
      const at = new Float32Array(total * 2)
      for (let v = 0; v < total; v++) {
        if (ways[v] === undefined) continue
        const chart = own.get(find(v))!, [a, b] = flat(v)
        at[v * 2] = chart.x + EDGE + (a - chart.left) / texel
        at[v * 2 + 1] = chart.y + EDGE + (b - chart.low) / texel
      }
      return { copies, at }
    }),
  }
}
