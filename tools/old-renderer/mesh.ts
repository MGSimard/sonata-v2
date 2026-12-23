// What the meshes animated entirely on the GPU have in common.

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
  instances?: number
  /** Adds its light to what is behind it. */
  glow?: boolean
  /** "cover" also hides what is behind it, by its alpha. */
  blend?: "cover"
}

export const VERTEX = `precision highp float; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform float uTime, uEnergy;`
export const FRAGMENT = `precision highp float; uniform float uTime, uEnergy; uniform vec3 cameraPosition; out vec4 o;`

export function instanced(geometry: Geometry, perInstance: Record<string, Attribute>): Geometry {
  const attributes = { ...geometry.attributes }
  for (const [name, attribute] of Object.entries(perInstance)) attributes[name] = { ...attribute, instanced: true }
  return { attributes, index: geometry.index }
}
