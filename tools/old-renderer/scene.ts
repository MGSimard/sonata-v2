import { HIGHEST_NOTE, LOWEST_NOTE } from "../../src/engine/keymap"
import { FRAGMENT, VERTEX, instanced, type Geometry, type MeshSpec } from "./mesh"
import { petals } from "./petals"
import type { Quality, SceneId } from "../../src/graphics/protocol"



/** Press time of a key that was never used. */
const UNUSED = -1e4
const NOTES = HIGHEST_NOTE - LOWEST_NOTE + 1

export interface SceneSpec {
  meshes: MeshSpec[]
  /** Onset, release and velocity per key, then pedal state and transition time. */
  presses: Float32Array
  noise: { data: Uint8Array<ArrayBuffer>; size: number }
}

const MOTES: Record<Quality, number> = { low: 40, medium: 100, high: 170 }

export function buildScene(quality: Quality, scene: SceneId = "horizon"): SceneSpec {
  const presses = new Float32Array(NOTES * 3 + 2).fill(UNUSED)
  const motes = Float32Array.from({ length: MOTES[quality] * 4 }, Math.random)
  const rising: MeshSpec = {
    name: "motes",
    ...instanced(quad(), { aMote: { size: 4, data: motes } }),
    instances: MOTES[quality],
    glow: true,
    vertex: `${VERTEX}
in vec3 position; in vec4 aMote; out vec2 P; out vec3 C;
void main(){ float s = aMote.w, h = fract(aMote.y + uTime * (.02 + s * .03)); vec3 c = vec3((aMote.x - .5) * 17. + sin(uTime * .3 + s * 40.) * .4, h * 5.5 + .1, (aMote.z - .55) * 15.); P = position.xy;
  C = mix(vec3(.45, .5, 1.), vec3(1., .5, .72), step(.6, fract(s * 13.))) * sin(h * 3.1416) * (.35 + .45 * sin(uTime * (1. + s) + s * 60.)); vec4 q = viewMatrix * vec4(c, 1.); q.xy += position.xy * (.03 + .05 * s * s); gl_Position = projectionMatrix * q; }`,
    fragment: `${FRAGMENT}
in vec2 P; in vec3 C; void main(){ float h = max(1. - length(P), 0.); o = vec4(max(C, 0.) * (h * h + smoothstep(.65, .9, h)), 0.); }`,
  }

  // The rising motes and the petals belong to Infinite Horizon.
  const meshes = scene === "horizon" ? [rising, petals(quality)] : []
  return { meshes, presses, noise: noise() }
}

function quad(): Geometry {
  const data = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])
  return { attributes: { position: { size: 3, data } }, index: [0, 1, 2, 0, 2, 3] }
}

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
