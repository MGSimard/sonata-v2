/** Seamless layered noise, with a different pattern in the red and green channels. */
export function noise() {
  const size = 256
  const data = new Uint8Array(size * size * 4)
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const hash = (x: number, y: number, seed: number) => {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653)) | 0
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295
  }
  // Interpolate each lattice row once, then blend the rows vertically.
  // Keep full precision until the final conversion to texture bytes.
  const values = new Float64Array(size * size)
  const grids = [4, 8, 16, 32, 64] as const
  const rows = new Float64Array(size * grids[grids.length - 1]!)
  for (let channel = 0; channel < 2; channel++) {
    values.fill(0)
    let total = 0
    for (const [octave, grid] of grids.entries()) {
      const weight = .5 ** (octave + 1)
      const seed = (channel === 0 ? 1 : 9) + octave
      const step = size / grid
      for (let y = 0; y < grid; y++) {
        for (let x = 0; x < grid; x++) {
          const left = hash(x, y, seed), right = hash((x + 1) % grid, y, seed)
          for (let k = 0; k < step; k++) {
            const p = smooth(k / step)
            rows[y * size + x * step + k] = left * (1 - p) + right * p
          }
        }
      }
      for (let y = 0; y < size; y++) {
        const row = Math.floor(y / step)
        const near = row * size, far = ((row + 1) % grid) * size
        const q = smooth(y / step - row)
        for (let x = 0; x < size; x++) {
          const i = y * size + x
          values[i] = values[i]! + weight * (rows[near + x]! * (1 - q) + rows[far + x]! * q)
        }
      }
      total += weight
    }
    for (let i = 0; i < values.length; i++) data[i * 4 + channel] = values[i]! / total * 255
  }
  for (let i = 3; i < data.length; i += 4) data[i] = 255
  return { data, size }
}
