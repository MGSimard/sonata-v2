import { HIGHEST_NOTE, LOWEST_NOTE } from "../engine/keymap"
import { FRAGMENT, VERTEX, instanced, type Geometry, type MeshSpec } from "./mesh"
import { petals } from "./petals"
import type { Quality, SceneId } from "./protocol"

// Key movement is computed on the GPU from press and release times alone.

/** Press time of a key that was never used. */
const UNUSED = -1e4
const NOTES = HIGHEST_NOTE - LOWEST_NOTE + 1

export interface SceneSpec {
  meshes: MeshSpec[]
  /** Per key, then sustain pedal: pressed or not, and when that last changed. */
  presses: Float32Array
  noise: { data: Uint8Array<ArrayBuffer>; size: number }
}

const MOTES: Record<Quality, number> = { low: 40, medium: 100, high: 170 }

export function buildScene(quality: Quality, scene: SceneId = "horizon"): SceneSpec {
  const presses = new Float32Array((NOTES + 1) * 2).fill(UNUSED)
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
  return { meshes, presses, noise: noise(256) }
}

function quad(): Geometry {
  const data = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])
  return { attributes: { position: { size: 3, data } }, index: [0, 1, 2, 0, 2, 3] }
}

/** Seamless layered noise, with a different pattern in the red and green channels. */
function noise(size: number) {
  const data = new Uint8Array(size * size * 4)
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const hash = (x: number, y: number, seed: number) => {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653)) | 0
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295
  }
  const layered = (x: number, y: number, seed: number) => {
    let value = 0
    let total = 0
    for (let octave = 0, grid = 4, weight = 0.5; octave < 5; octave++, grid *= 2, weight /= 2) {
      const [u, v] = [(x * grid) / size, (y * grid) / size]
      const [i, j] = [Math.floor(u), Math.floor(v)]
      const [p, q] = [smooth(u - i), smooth(v - j)]
      const at = (a: number, b: number) => hash(a % grid, b % grid, seed + octave)
      const near = at(i, j) * (1 - p) + at(i + 1, j) * p
      const far = at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p
      value += weight * (near * (1 - q) + far * q)
      total += weight
    }
    return value / total
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      data[i] = layered(x, y, 1) * 255
      data[i + 1] = layered(x, y, 9) * 255
      data[i + 3] = 255
    }
  }
  return { data, size }
}
