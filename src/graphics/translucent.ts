import {
  AddEquation, type BufferGeometry, type CubeTexture, CustomBlending, DoubleSide, GLSL3, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, RawShaderMaterial, type Texture,
} from "three"
import { ATMOSPHERE } from "./atmosphere"

export interface Surroundings { environment: CubeTexture; clock: { value: number }; noise: Texture }

/** Something that glows and also covers what is behind it, so its colour survives a bright sky. */
export function translucent(
  geometry: BufferGeometry, vertex: string, fragment: string, { environment, clock, noise }: Surroundings,
  uniforms: Record<string, { value: unknown }> = {}, order = 50, bothSides = false,
) {
  const mesh = new Mesh(geometry, new RawShaderMaterial({
    glslVersion: GLSL3, side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: !bothSides,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    uniforms: { environment: { value: environment }, uNoise: { value: noise }, uTime: clock, ...uniforms },
    vertexShader: `precision highp float; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform float uTime; ${vertex}`,
    fragmentShader: `precision highp float; uniform vec3 cameraPosition; uniform sampler2D uNoise; uniform float uTime; out vec4 o; ${ATMOSPHERE} ${fragment}`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = order
  return mesh
}
