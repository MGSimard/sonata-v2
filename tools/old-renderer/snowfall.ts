import {
  AddEquation, CustomBlending, Float32BufferAttribute, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor,
  RawShaderMaterial,
} from "three"
import type { Quality } from "../../src/graphics/protocol"
import { NIGHT, seeded } from "../../src/graphics/winter-place"

/** How high the snow starts and how far around the piano it falls, in metres. */
const HEIGHT = 15
const REACH = 24

const vertexShader = `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime, uPixels;
in vec3 position;
in vec4 aFlake;
out vec2 P;
out vec3 C;
${NIGHT}
void main() {
  float seed = aFlake.w, fall = .45 + .4 * seed;
  float y = ${HEIGHT.toFixed(1)} * (1. - fract(aFlake.z + uTime * fall / ${HEIGHT.toFixed(1)}));
  // Each flake drifts on its own lazy curl.
  vec3 p = vec3(aFlake.x, y, aFlake.y);
  p.x += .35 * sin(uTime * .5 + seed * 31.) + .22 * sin(y * .8 + seed * 11.);
  p.z += .35 * cos(uTime * .43 + seed * 23.) + .22 * cos(y * .7 + seed * 7.);
  vec4 q = viewMatrix * vec4(p, 1.);
  float depth = -q.z, size = .006 * (.6 + .8 * seed);
  // Never smaller than about a pixel. A flake that would be smaller keeps its light by growing dimmer instead.
  float pixels = size * uPixels / max(depth, .05), shown = max(pixels, .9);
  q.xy += position.xy * size * shown / pixels;
  gl_Position = projectionMatrix * q;
  P = position.xy;
  float seen = smoothstep(.8, 3., depth) * exp(-depth * .03) * min(1., pixels * pixels / (shown * shown) * 3.);
  C = (SKYGLOW * .5 + NIGHTSKY + lanternGlow(p) * 1.6) * seen;
}`

const fragmentShader = `
precision highp float;
in vec2 P;
in vec3 C;
out vec4 o;
void main() {
  float h = max(1. - length(P), 0.);
  o = vec4(pow(C, vec3(1. / 2.2)) * smoothstep(.1, .7, h), 0.);
}`

/** Snow falling steadily around the piano. */
export function snowfall(quality: Quality, clock: { value: number }) {
  const count = { low: 4000, medium: 8000, high: 14000 }[quality]
  const random = seeded(11)
  const flakes = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const r = REACH * Math.sqrt(random()), a = random() * Math.PI * 2
    flakes.set([Math.cos(a) * r, Math.sin(a) * r, random(), random()], i * 4)
  }
  const geometry = new InstancedBufferGeometry()
  geometry.instanceCount = count
  geometry.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute("aFlake", new InstancedBufferAttribute(flakes, 4))
  const material = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader, fragmentShader,
    uniforms: { uTime: clock, uPixels: { value: 1000 } },
    transparent: true, depthWrite: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  return mesh
}
