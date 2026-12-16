// What every mesh computed on the GPU from press and release times has in common.

export const MAX_STEMS = 256

export interface Attribute {
  size: number
  data: Float32Array
  /** One value per instance instead of per vertex. */
  instanced?: boolean
}

export interface Geometry {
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
  /** "cover" also hides what is behind it, by its alpha. */
  blend?: "cover"
}

export const VERTEX = `precision highp float; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform float uTime, uEnergy;`
export const FRAGMENT = `precision highp float; uniform float uTime, uEnergy; uniform vec3 cameraPosition; out vec4 o;`
export const LIFE = `
// x: seconds held (never below the 100 ms minimum), y: seconds since release
vec2 life(vec4 a){ return a.z < 0. ? vec2(max(uTime - a.y, .1), 0.) : vec2(max(a.z - a.y, .1), uTime - a.z); }`
export const ARC = `
vec3 arc(float p, float s){ float a = mix(-1.95, 1.95, p), r = 5.4 + (fract(s * 7.13) - .5) * 1.3; return vec3(sin(a) * r, 0., -cos(a) * r * .82); }${LIFE}`

export function instanced(geometry: Geometry, perInstance: Record<string, Attribute>): Geometry {
  const attributes = { ...geometry.attributes }
  for (const [name, attribute] of Object.entries(perInstance)) attributes[name] = { ...attribute, instanced: true }
  return { attributes, index: geometry.index }
}
