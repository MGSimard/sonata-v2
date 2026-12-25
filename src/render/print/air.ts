const SIZE = 256

/** Smooth noise that repeats, spread evenly from 0 to 255 so a cut at any height takes the share it says. */
export function air() {
  const sum = new Float32Array(SIZE * SIZE), out = new Uint8Array(SIZE * SIZE * 4)
  let seed = 5
  const next = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32
  for (const [cells, share] of [[8, .5], [16, .28], [32, .15], [64, .07]] as const) {
    const grid = Array.from({ length: cells * cells }, next), at = (x: number, y: number) => grid[y % cells * cells + x % cells]!
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const a = x * cells / SIZE, b = y * cells / SIZE, i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g)
      sum[y * SIZE + x]! += share * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v)
    }
  }
  const sorted = Float32Array.from(sum).sort(), low = sorted[Math.floor(sum.length * .01)]!, high = sorted[Math.floor(sum.length * .99)]!
  sum.forEach((value, i) => out.fill(255 * Math.min(1, Math.max(0, (value - low) / (high - low))), i * 4, i * 4 + 4))
  return out
}
