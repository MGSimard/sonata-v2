import { BufferGeometry, Float32BufferAttribute, GLSL3, Mesh, RawShaderMaterial, type Texture, Vector2 } from "three"
import type { Quality } from "../../src/graphics/protocol"
import { ICE_GLSL } from "./ice"
import { SHADOW_GLSL } from "./shadows"
import { AIR, NIGHT, SHORE_GLSL, groundHeight } from "../../src/graphics/winter-place"

const vertexShader = `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
in vec3 position, normal;
out vec3 world, N;
void main() {
  world = position;
  N = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}`

const fragmentShader = `
precision highp float;
uniform vec3 cameraPosition;
uniform sampler2D uNoise;
uniform int uGroundPass;
in vec3 world, N;
out vec4 o;
${NIGHT} ${AIR} ${SHORE_GLSL} ${SHADOW_GLSL} ${ICE_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// The drawn edge of the snow: broken into lobes and crumbs.
float edgeOf(vec2 p) {
  return shore(p) + (texture(uNoise, p * .11).r - .5) * 1.5 + (texture(uNoise, p * .42 + .2).g - .5) * .55 + (texture(uNoise, p * 1.9).r - .5) * .10;
}
void main() {
  vec3 n = normalize(N), v = normalize(cameraPosition - world);
  // The wind leaves fine ripples in the snow.
  vec2 g = vec2(texture(uNoise, world.xz * .35).r, texture(uNoise, world.xz * .35 + .5).g) - .5;
  vec3 ns = normalize(n + vec3(g.x, 0., g.y) * .3);
  float edge = edgeOf(world.xz);
  float px2 = fwidth(edge);
  float covered = smoothstep(-.012 - px2, .012 + px2, edge);
  // Keep a metre of snow around the moving ice so the antialiased shoreline
  // stays entirely in the live pass, even when viewed at a grazing angle.
  bool live = edge < 1. || covered < 1.;
  if (uGroundPass == 1 && live) discard;
  if (uGroundPass == 2 && !live) discard;
  // The crust ends in a rounded lip a few centimetres high.
  if (abs(edge) < .5) {
    float lip = .09 / .14 * exp(-max(edge, 0.) / .14);
    vec2 out_ = vec2(edgeOf(world.xz + vec2(.03, 0.)), edgeOf(world.xz + vec2(0., .03))) - edge;
    ns = normalize(ns - vec3(out_.x, 0., out_.y) / .03 * lip);
  }
  vec3 open_ = unshaded(world.xz);
  vec3 light = NIGHTSKY * (.55 + .45 * ns.y) * open_.z + SKYGLOW * max(dot(ns, KEY), 0.) * open_.y + lanternLight(world, ns) * open_.x;
  vec3 snow = vec3(.86,.90,1.) * light;
  // Tiny sharp glints that come and go as the eye moves.
  vec2 cell = world.xz * 24., id = floor(cell);
  vec2 at = vec2(hash(id + 3.1), hash(id + 7.3)) * .8 + .1;
  float px = fwidth(cell.x) + fwidth(cell.y);
  float facet = hash(id + floor(dot(v, vec3(13., 7., 11.)) * 1.5));
  float glint = step(.982, hash(id)) * step(.6, facet) * (1. - smoothstep(0., max(.07, px * .6), length(fract(cell) - at))) * min(1., .5 / px);
  snow += glint * (SKYGLOW * 2.2 * open_.y + lanternLight(world, vec3(0., 1., 0.)) * 3. * open_.x);
  vec3 c = snow;
  if (covered < 1.) {
    vec3 sky = NIGHTSKY * open_.z + SKYGLOW * KEY.y * open_.y;
    // Snow has blown onto the ice near its shore, and the bank shades it.
    float drift = smoothstep(-2.6, -.1, edge) * .75 * texture(uNoise, world.xz * .23 + .6).g * 1.5;
    vec3 ice = iceSurface(world, v, sky, drift, open_.x) * (1. - .45 * exp(min(edge, 0.) / .07));
    c = mix(ice, snow, covered);
  }
  o = vec4(atmosphere(toDisplay(c), world - cameraPosition), 1.);
}`

/** Snow out to the hills, with the ice. `mirror` is what the ice reflects, drawn by the view. */
export function snowfield(noise: Texture, mirror: Texture, shadow: Texture, quality: Quality) {
  const segments = { low: 160, medium: 224, high: 288 }[quality]
  const radii = [0]
  for (let r = 0; r < 115;) radii.push(r += Math.max(.12, r * .03))
  const position: number[] = []
  for (const r of radii) {
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2
      const x = Math.cos(a) * r, z = Math.sin(a) * r
      position.push(x, groundHeight(x, z), z)
    }
  }
  const index: number[] = []
  for (let i = 0; i < radii.length - 1; i++) {
    for (let s = 0; s < segments; s++) {
      const a = i * segments + s, b = i * segments + (s + 1) % segments
      const c = a + segments, d = b + segments
      index.push(a, b, c, b, d, c)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const material = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader, fragmentShader,
    uniforms: {
      uGroundPass: { value: 0 },
      environment: { value: null }, uNoise: { value: noise }, uMirror: { value: mirror },
      uScreen: { value: new Vector2(1, 1) }, uMirrorOn: { value: 0 }, uAwake: { value: 0 }, uAurora: { value: null }, uAuroraOn: { value: 0 },
      uShadow: { value: shadow }, uIceRelief: { value: null }, uIceLayers: { value: null },
    },
  })
  const ground = new Mesh(geometry, material)
  ground.frustumCulled = false
  return ground
}
