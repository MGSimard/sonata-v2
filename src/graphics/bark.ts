import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from "three"

const SIZE = 512

/**
 * Seamless old bark, with the grain running up the texture. Red and green are the slopes of the surface
 * across and along the grain, blue is its height and alpha is how open it lies, from 0 in a crack to 1.
 * Slopes are baked because slopes measured between screen pixels turn blocky on detail this fine.
 */
export function barkTexture() {
  const hash = (x: number, y: number, seed: number) => {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653)) | 0
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295
  }
  const wrap = (i: number, n: number) => ((i % n) + n) % n
  const smooth = (t: number) => t * t * (3 - 2 * t)
  /** Value noise that repeats after `across` by `along` cells. */
  const noise = (u: number, v: number, across: number, along: number, seed: number) => {
    const x = u * across, y = v * along, i = Math.floor(x), j = Math.floor(y), p = smooth(x - i), q = smooth(y - j)
    const at = (a: number, b: number) => hash(wrap(a, across), wrap(b, along), seed)
    return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q
  }
  /** Distance from the nearest crack between long, irregular plates, and the plate's own number. */
  const plates = (u: number, v: number, across: number, along: number, seed: number) => {
    const x = u * across, y = v * along, i = Math.floor(x), j = Math.floor(y)
    let first = 9, second = 9, own = 0
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const cx = wrap(i + a, across), cy = wrap(j + b, along)
      const d = Math.hypot(i + a + hash(cx, cy, seed) - x, j + b + hash(cx, cy, seed + 1) - y)
      if (d < first) { second = first; first = d; own = hash(cx, cy, seed + 2) } else if (d < second) second = d
    }
    return [second - first, own] as const
  }

  const height = new Float32Array(SIZE * SIZE), open = new Float32Array(SIZE * SIZE)
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u0 = x / SIZE, v0 = y / SIZE
    // Bend the grain first, so that no crack runs straight.
    const u = u0 + .11 * (noise(u0, v0, 3, 4, 11) - .5) + .035 * (noise(u0, v0, 9, 14, 12) - .5)
    const v = v0 + .10 * (noise(u0, v0, 5, 3, 13) - .5)
    const [big, plate] = plates(u, v, 7, 3, 21)
    const [small] = plates(u, v, 17, 9, 31)
    const deep = Math.min(1, big / .34), shallow = Math.min(1, small / .30)
    const fibre = noise(u, v, 64, 10, 41) * .6 + noise(u, v, 128, 26, 42) * .4
    const grit = noise(u0, v0, 90, 110, 43)
    const i = y * SIZE + x
    height[i] = .56 * smooth(deep) * (.72 + .28 * plate) + .22 * smooth(shallow) + .15 * fibre + .07 * grit
    open[i] = smooth(deep) * (.55 + .45 * shallow)
  }

  const pixels = new Uint8Array(SIZE * SIZE * 4)
  const at = (x: number, y: number) => height[wrap(y, SIZE) * SIZE + wrap(x, SIZE)]!
  const signed = (slope: number) => Math.max(0, Math.min(255, Math.round(127.5 + slope * SLOPE_SCALE)))
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = y * SIZE + x
    pixels[i * 4] = signed((at(x + 1, y) - at(x - 1, y)) * SIZE / 2)
    pixels[i * 4 + 1] = signed((at(x, y + 1) - at(x, y - 1)) * SIZE / 2)
    pixels[i * 4 + 2] = height[i]! * 255
    pixels[i * 4 + 3] = open[i]! * 255
  }
  const texture = new DataTexture(pixels, SIZE, SIZE)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

/** Steps of colour per unit of slope. The shader divides it out again. */
const SLOPE_SCALE = 4
export const SLOPE_RANGE = 255 / SLOPE_SCALE
