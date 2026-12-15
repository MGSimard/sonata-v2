import { HIGHEST_NOTE, LOWEST_NOTE, isSharp } from "../engine/keymap"
import type { Quality } from "./protocol"

// The plain test scene: a box for the piano and a pill for the character. Stems, ripples
// and key movement are computed on the GPU from press and release times alone.

export const MAX_STEMS = 256
/** Seconds a stem stays visible after its key is released. */
const STEM_LIFE = 3
/** Press time of a stem slot that was never used. */
const UNUSED = -1e4
const NOTES = HIGHEST_NOTE - LOWEST_NOTE + 1

interface Attribute {
  size: number
  data: Float32Array
  /** One value per instance instead of per vertex. */
  instanced?: boolean
}

interface Geometry {
  attributes: Record<string, Attribute>
  index: number[]
}

export interface MeshSpec extends Geometry {
  name: string
  vertex: string
  fragment: string
  uniforms?: Record<string, number | number[]>
  position?: [number, number, number]
  instances?: number
  /** Adds its light to what is behind it. */
  glow?: boolean
}

export interface SceneSpec {
  meshes: MeshSpec[]
  /** Per stem: place along the piano from 0 to 1, press time, release time or -1, random seed. */
  stems: Float32Array
  /** Per key: pressed or not, and when that last changed. */
  presses: Float32Array
  noise: { data: Uint8Array<ArrayBuffer>; size: number }
}

const DETAIL: Record<Quality, { mistLayers: number; motes: number; ripples: boolean }> = {
  low: { mistLayers: 0, motes: 40, ripples: false },
  medium: { mistLayers: 2, motes: 100, ripples: true },
  high: { mistLayers: 3, motes: 170, ripples: true },
}

const VERTEX = `precision highp float; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform float uTime, uEnergy;`
const FRAGMENT = `precision highp float; uniform float uTime, uEnergy; uniform vec3 cameraPosition; out vec4 o;`
const ARC = `
vec3 arc(float p, float s){ float a = mix(-1.95, 1.95, p), r = 5.4 + (fract(s * 7.13) - .5) * 1.3; return vec3(sin(a) * r, 0., -cos(a) * r * .82); }
// x: seconds held (never below the 100 ms minimum), y: seconds since release
vec2 life(vec4 a){ return a.z < 0. ? vec2(max(uTime - a.y, .1), 0.) : vec2(max(a.z - a.y, .1), uTime - a.z); }`
const BACKGROUND = `const vec3 BG = vec3(.052, .036, .098);`
const LIT_V = `${VERTEX}
in vec3 position, normal; out vec3 N, W;
void main(){ vec4 w = modelMatrix * vec4(position, 1.); W = w.xyz; N = normal; gl_Position = projectionMatrix * viewMatrix * w; }`
const LIT_F = `${FRAGMENT}
uniform vec3 uColor; uniform float uGloss; in vec3 N, W;
void main(){
  vec3 n = normalize(N), v = normalize(cameraPosition - W), l = normalize(vec3(.35, 1., .45));
  float dif = max(dot(n, l), 0.), rim = pow(1. - max(dot(n, v), 0.), 3.), spec = pow(max(dot(n, normalize(l + v)), 0.), 60.) * uGloss;
  vec3 ring = vec3(.34, .40, 1.) * (.25 + uEnergy) * max(.25 - n.z * .5 + .35 * abs(n.x), 0.);
  o = vec4(uColor * (.16 + dif * 1.1 + ring) + rim * vec3(.30, .28, .75) * (.35 + uEnergy * .6) * (.3 + uGloss) + spec, 1.);
}`
export function buildScene(quality: Quality): SceneSpec {
  const detail = DETAIL[quality]
  const stems = new Float32Array(MAX_STEMS * 4).fill(UNUSED)
  const presses = new Float32Array(NOTES * 2)
  const meshes: MeshSpec[] = []

  meshes.push({
    name: "floor",
    ...flat(40),
    vertex: `${VERTEX}
in vec3 position; out vec3 W; void main(){ W = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragment: `${FRAGMENT} ${BACKGROUND}
uniform sampler2D uNoise; in vec3 W;
void main(){
  vec2 p = W.xz; float row = floor(p.x / .42), z = p.y + row * 1.37, b = floor(z / 2.6);
  vec2 f = vec2(fract(p.x / .42), fract(z / 2.6)), fw = fwidth(vec2(p.x / .42, z / 2.6));
  float tone = fract(sin(row * 12.98 + b * 78.2) * 43758.5), grain = texture(uNoise, vec2(p.x * 1.1, p.y * .07) + tone).r;
  float gap = smoothstep(0., .02 + fw.x, f.x) * smoothstep(1., .98 - fw.x, f.x) * smoothstep(0., .004 + fw.y, f.y);
  vec3 wood = mix(vec3(.11, .062, .05), vec3(.25, .15, .105), tone * .55 + grain * .45) * mix(.45, 1., gap);
  float d = length(p), pool = exp(-d * d / 22.), e = (length(p / vec2(1., .82)) - 5.4) / 2.2, ring = exp(-e * e) * smoothstep(3., -3., p.y);
  vec3 v = normalize(cameraPosition - W); float fr = pow(1. - max(v.y, 0.), 4.);
  vec3 c = wood * (pool * 1.25 + .16) + vec3(.16, .20, .62) * ring * (.10 + uEnergy * .5) * (.4 + grain) + fr * vec3(.07, .06, .17);
  vec2 s = p * vec2(1., .7); c *= 1. - .75 * exp(-dot(s, s) * 1.6);
  o = vec4(mix(BG, c, exp(-d * d / 210.)), 1.);
}`,
  })

  const solid = (
    name: string, geometry: Geometry, position: [number, number, number], uColor: number[], uGloss: number,
  ) => meshes.push({ name, ...geometry, position, vertex: LIT_V, fragment: LIT_F, uniforms: { uColor, uGloss } })
  const ink = [0.022, 0.02, 0.03]
  solid("piano", box(1.62, 0.34, 1.9), [0, 0.86, -1.0], ink, 1)
  solid("lip", box(1.62, 0.12, 0.3), [0, 0.68, 0.02], ink, 1)
  for (const [x, z] of [[-0.68, -0.1], [0.68, -0.1], [0, -1.75]] as const) {
    solid("leg", box(0.12, 0.7, 0.12), [x, 0.35, z], ink, 1)
  }
  solid("bench", box(0.7, 0.1, 0.35), [0, 0.5, 0.72], [0.04, 0.03, 0.035], 0.5)
  solid("character", pill(0.21, 0.62), [0, 1.03, 0.7], [0.62, 0.55, 0.5], 0.25)

  meshes.push({
    name: "keys",
    ...instanced(box(1, 1, 1), { aKey: { size: 2, data: keyPlaces() }, aPress: { size: 2, data: presses } }),
    instances: NOTES,
    vertex: `${VERTEX}
in vec3 position, normal; in vec2 aKey, aPress; out vec3 N; out vec2 K;
void main(){
  // aPress: pressed or not, and when that last changed
  float since = uTime - aPress.y, down = aPress.x > .5 ? smoothstep(0., .03, since) : 1. - smoothstep(0., .12, since);
  vec3 s = aKey.y > .5 ? vec3(.015, .03, .10) : vec3(.0265, .025, .17), p = position * s + vec3(aKey.x, .755 + aKey.y * .02 - down * .012, .085 - aKey.y * .035); N = normal; K = vec2(aKey.y, down); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragment: `${FRAGMENT}
in vec3 N; in vec2 K; void main(){ vec3 c = mix(vec3(.86, .85, .9), vec3(.03), K.x) * (.35 + .65 * max(N.y, 0.)); o = vec4(mix(c, vec3(.55, .68, 1.), K.y * .85), 1.); }`,
  })

  if (detail.ripples) {
    meshes.push({
      name: "ripples",
      ...instanced(flat(1), { aStem: { size: 4, data: stems } }),
      instances: MAX_STEMS,
      glow: true,
      vertex: `${VERTEX} ${ARC}
in vec3 position; in vec4 aStem; out vec2 P; out vec3 L;
void main(){ vec2 l = life(aStem); float R = 2.2; if (l.y > ${STEM_LIFE}. || aStem.y < -9e3) { gl_Position = vec4(2., 2., 2., 1.); return; } P = position.xz * R; L = vec3(uTime - aStem.y, l.y, R); gl_Position = projectionMatrix * viewMatrix * vec4(arc(aStem.x, aStem.w) + vec3(P.x, .02, P.y), 1.); }`,
      fragment: `${FRAGMENT}
in vec2 P; in vec3 L;
void main(){ float d = length(P), e = 1. - d / L.z; if (e <= 0.) discard; float f = L.x * 1.9 - d, w = .5 + .5 * cos(6.2832 * f / .3); w *= w; w *= w; w *= w;
  float i = (w * .62 + .085) * smoothstep(0., .06, f) * exp(-max(f - .9, 0.) * 1.1) * e * exp(-L.y * 1.7); o = vec4(vec3(.46, .52, 1.) * i, 0.); }`,
    })
  }

  const mist = [[0.06, 0.16, 0.62], [0.34, 0.11, 0.34], [0.7, 0.075, 0.18]] as const
  for (const [height, scale, strength] of mist.slice(0, detail.mistLayers)) {
    meshes.push({
      name: "mist",
      ...flat(11),
      position: [0, height, 0],
      uniforms: { uS: scale, uA: strength },
      glow: true,
      vertex: `${VERTEX}
in vec3 position; out vec2 P; void main(){ P = position.xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`,
      fragment: `${FRAGMENT}
uniform sampler2D uNoise; uniform float uS, uA; in vec2 P;
void main(){ float d = length(P / vec2(1., .9)), m = smoothstep(10.5, 6., d) * smoothstep(1.6, 4.6, d); if (m <= 0.) discard;
  vec2 q = P * uS; float a = texture(uNoise, q * .6 + uTime * vec2(.011, .006)).g, n = smoothstep(.47, .86, texture(uNoise, q + vec2(a, -a) * .45 + uTime * vec2(-.016, .009)).r);
  o = vec4(mix(vec3(.30, .20, .72), vec3(.62, .74, 1.), n) * n * m * uA * (.35 + uEnergy), 0.); }`,
    })
  }

  meshes.push({
    name: "stems",
    ...instanced(quad(), { aStem: { size: 4, data: stems } }),
    instances: MAX_STEMS,
    glow: true,
    vertex: `${VERTEX} ${ARC}
in vec3 position; in vec4 aStem; out vec2 P; out vec2 L;
void main(){ vec2 l = life(aStem); if (l.y > ${STEM_LIFE}. || aStem.y < -9e3) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float len = l.x * 1.4, H = .26; vec3 c = arc(aStem.x, aStem.w); c.y = .5 + l.y * .55; vec2 t = normalize(cameraPosition.xz - c.xz);
  P = vec2(position.x * H, mix(-H, len + H, position.y * .5 + .5)); L = vec2(len, exp(-l.y * 1.5) * smoothstep(${STEM_LIFE}., 2.2, l.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(c + vec3(t.y, 0., -t.x) * P.x + vec3(0., P.y, 0.), 1.); }`,
    fragment: `${FRAGMENT}
in vec2 P; in vec2 L;
void main(){ float v = clamp(P.y / L.x, 0., 1.), w = .016 + .050 * pow(max(sin(3.1416 * v), 0.), .75) * min(1., .45 + L.x), d = length(vec2(P.x, P.y - clamp(P.y, 0., L.x)));
  float core = smoothstep(w, w * .35, d), h = max(1. - d / .26, 0.); o = vec4((vec3(.86, .93, 1.) * core + vec3(.20, .30, 1.) * h * h * h * .75) * L.y, 0.); }`,
  })

  const motes = Float32Array.from({ length: detail.motes * 4 }, Math.random)
  meshes.push({
    name: "motes",
    ...instanced(quad(), { aMote: { size: 4, data: motes } }),
    instances: detail.motes,
    glow: true,
    vertex: `${VERTEX}
in vec3 position; in vec4 aMote; out vec2 P; out vec3 C;
void main(){ float s = aMote.w, h = fract(aMote.y + uTime * (.02 + s * .03)); vec3 c = vec3((aMote.x - .5) * 17. + sin(uTime * .3 + s * 40.) * .4, h * 5.5 + .1, (aMote.z - .55) * 15.); P = position.xy;
  C = mix(vec3(.45, .5, 1.), vec3(1., .5, .72), step(.6, fract(s * 13.))) * sin(h * 3.1416) * (.35 + .45 * sin(uTime * (1. + s) + s * 60.)); vec4 q = viewMatrix * vec4(c, 1.); q.xy += position.xy * (.03 + .05 * s * s); gl_Position = projectionMatrix * q; }`,
    fragment: `${FRAGMENT}
in vec2 P; in vec3 C; void main(){ float h = max(1. - length(P), 0.); o = vec4(max(C, 0.) * (h * h + smoothstep(.65, .9, h)), 0.); }`,
  })

  return { meshes, stems, presses, noise: noise(256) }
}

/** Per key: place across the keyboard, and 1 for sharps. */
function keyPlaces() {
  const places = new Float32Array(NOTES * 2)
  let naturals = 0
  for (let i = 0; i < NOTES; i++) {
    const sharp = isSharp(LOWEST_NOTE + i)
    places[i * 2] = ((sharp ? naturals : naturals + 0.5) / 52 - 0.5) * 1.5
    places[i * 2 + 1] = sharp ? 1 : 0
    if (!sharp) naturals++
  }
  return places
}

function instanced(geometry: Geometry, perInstance: Record<string, Attribute>): Geometry {
  const attributes = { ...geometry.attributes }
  for (const [name, attribute] of Object.entries(perInstance)) attributes[name] = { ...attribute, instanced: true }
  return { attributes, index: geometry.index }
}

const QUAD_INDEX = [0, 1, 2, 0, 2, 3]

function quad(): Geometry {
  const data = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])
  return { attributes: { position: { size: 3, data } }, index: QUAD_INDEX }
}

function flat(reach: number): Geometry {
  const data = new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1].map((value) => value * reach))
  return { attributes: { position: { size: 3, data } }, index: QUAD_INDEX }
}

function solidGeometry(positions: number[], normals: number[], index: number[]): Geometry {
  return {
    attributes: {
      position: { size: 3, data: new Float32Array(positions) },
      normal: { size: 3, data: new Float32Array(normals) },
    },
    index,
  }
}

function box(width: number, height: number, depth: number): Geometry {
  const size = [width, height, depth]
  const positions: number[] = []
  const normals: number[] = []
  const index: number[] = []
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [1, -1]) {
      const first = positions.length / 3
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const corner = [0, 0, 0]
        corner[axis] = side
        corner[(axis + 1) % 3] = u * side
        corner[(axis + 2) % 3] = v
        positions.push(...corner.map((value, i) => (value * size[i]!) / 2))
        normals.push(...[0, 1, 2].map((i) => (i === axis ? side : 0)))
      }
      index.push(...QUAD_INDEX.map((i) => first + i))
    }
  }
  return solidGeometry(positions, normals, index)
}

function pill(radius: number, height: number): Geometry {
  const segments = 28
  const rings = 16
  const positions: number[] = []
  const normals: number[] = []
  const index: number[] = []
  for (let ring = 0; ring <= rings; ring++) {
    const tilt = (ring / rings) * Math.PI
    const offset = ring <= rings / 2 ? height / 2 : -height / 2
    for (let segment = 0; segment <= segments; segment++) {
      const turn = (segment / segments) * 2 * Math.PI
      const [x, y, z] = [Math.sin(tilt) * Math.cos(turn), Math.cos(tilt), Math.sin(tilt) * Math.sin(turn)]
      normals.push(x, y, z)
      positions.push(x * radius, y * radius + offset, z * radius)
    }
  }
  for (let ring = 0; ring < rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const a = ring * (segments + 1) + segment
      const b = a + segments + 1
      index.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  return solidGeometry(positions, normals, index)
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
