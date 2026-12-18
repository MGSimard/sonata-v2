import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Vector3, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, RawShaderMaterial, type Texture,
} from "three"
import { boughTexture } from "./bough"
import type { Quality } from "./protocol"
import { AIR, NIGHT, VALLEY_TREES, groundHeight, seeded, treeRoom } from "./winter-place"

/**
 * The spruce on the concept sheet's props strip, traced at four times the sheet's size from the crop at sheet pixels
 * (995, 830): the foot of its trunk, the top of its leader, and the tips of its tiers as height above the foot and
 * reach from the trunk. The tree is drawn a metre tall, so a pixel is 1 / (FOOT - TOP) of it.
 */
export const SPRUCE_FOOT = [220, 610] as const
export const SPRUCE_TOP = 35
/** The roots of the lowest and highest tiers, where they leave the trunk. */
const ROOTS = [500, 62] as const
const TIPS = [[530, 158], [445, 145], [370, 127], [300, 105], [240, 82], [185, 60], [140, 42], [110, 27], [70, 12]] as const
const PIXEL = 1 / (SPRUCE_FOOT[1] - SPRUCE_TOP)

/** How far the boughs reach at a height between 0 and 1, read off the traced tips. */
function reachAt(height: number) {
  const tips = TIPS.map(([y, x]) => [(SPRUCE_FOOT[1] - y) * PIXEL, x * PIXEL] as const)
  if (height <= tips[0]![0]) return tips[0]![1]
  for (let i = 1; i < tips.length; i++) {
    const [h0, r0] = tips[i - 1]!, [h1, r1] = tips[i]!
    if (height <= h1) return r0 + (r1 - r0) * (height - h0) / (h1 - h0)
  }
  const [h, r] = tips[tips.length - 1]!
  return r * Math.max(0, (1 - height) / (1 - h))
}

/**
 * One spruce, a metre tall: tiers of long boughs that sweep down and out from a thin trunk, their tips curling
 * down. Each bough is one card of the bough texture (see bough.ts), folded along its stem so its sides hang.
 * `kind` is 0 for bark and 1 for a bough. `bough` runs from the root to the tip, then across from -1 to 1.
 */
function spruce() {
  const random = seeded(5)
  const position: number[] = [], bough: number[] = [], kind: number[] = [], index: number[] = []
  const vertex = (p: Vector3, u: number, v: number, k: number) => {
    position.push(p.x, p.y, p.z)
    bough.push(u, v)
    kind.push(k)
    return position.length / 3 - 1
  }
  const up = new Vector3(0, 1, 0)
  const grid = (rows: number[][]) => {
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < rows[i]!.length - 1; j++) {
        const [p, q, r, u] = [rows[i]![j]!, rows[i]![j + 1]!, rows[i + 1]![j]!, rows[i + 1]![j + 1]!]
        index.push(p, r, q, q, r, u)
      }
    }
  }

  // The trunk, with its leader running on to the top.
  const sides = 6
  for (let s = 0; s < sides; s++) {
    const ring = (i: number, y: number, r: number) => {
      const a = (i / sides) * Math.PI * 2
      return vertex(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 0, 0, 0)
    }
    const [a, b, c, d] = [ring(s, 0, .02), ring(s + 1, 0, .02), ring(s, 1, .002), ring(s + 1, 1, .002)]
    index.push(a, c, b, b, c, d)
  }

  const whorls = 12
  const [low, high] = ROOTS.map(y => (SPRUCE_FOOT[1] - y) * PIXEL)
  for (let w = 0; w < whorls; w++) {
    // Tiers crowd together toward the top, as on the sheet.
    const t = w / (whorls - 1)
    const tier = low! + (1 - (1 - t) ** 1.3) * (high! - low!)
    const count = Math.round(12 - 5 * t)
    const gap = (high! - low!) / whorls
    for (let b = 0; b < count; b++) {
      // No two boughs alike: each leaves the trunk a little above or below its tier, and reaches its own length.
      const a = (b / count) * Math.PI * 2 + w * 2.4 + random() * .9
      const y = tier + (random() - .5) * gap * .7
      const along = new Vector3(Math.cos(a), 0, Math.sin(a)), across = new Vector3(-Math.sin(a), 0, Math.cos(a))
      // The traced reach is where the drooping tip ends, a little below the root.
      const droop = .3 + .12 * random()
      const length = reachAt(y - droop * 1.1 * reachAt(y)) * (.7 + .5 * random()) * 1.3
      // The texture holds the bough's taper, so the card keeps its width, a little wider than the texture's half.
      const half = length * (.36 + .06 * random())
      const fall = length * droop, fold = half * (.35 + .2 * random())
      const centre = (s: number) => new Vector3(0, y, 0).addScaledVector(along, length * s * (1 - .12 * s * s))
        .addScaledVector(up, -fall * (.75 * s + .25 * s ** 3))
      const stations = 7, spans = [-1, -.5, 0, .5, 1]
      const card: number[][] = []
      for (let i = 0; i < stations; i++) {
        const s = i / (stations - 1), c = centre(s)
        // The sides hang from the stem, more toward the tip, so the bough shows its face to the low eye.
        card.push(spans.map(v => vertex(c.clone().addScaledVector(across, v * half * (1 - .25 * v * v)).addScaledVector(up, -fold * v * v * (.5 + .5 * s)), s, v, 1)))
      }
      grid(card)
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return { position, normal: Array.from(geometry.getAttribute("normal").array), bough, kind, index }
}

const vertexShader = `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
in vec3 position, normal;
in vec2 bough;
in float kind;
in vec4 aTree;
in vec2 aShape;
out vec3 world, N, hull, along;
out vec2 vBough;
out float vKind, vSeed;
void main() {
  float a = aShape.y * 6.2832;
  mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
  vec3 p = position, n = normal;
  p.xz = turn * p.xz;
  n.xz = turn * n.xz;
  vec3 size = vec3(aTree.w * aShape.x, aTree.w, aTree.w * aShape.x);
  world = aTree.xyz + p * size;
  N = n / size;
  // The crown as one cone: light falls across the whole tree, not card by card.
  vec2 out2 = length(p.xz) > 1e-4 ? normalize(p.xz) : vec2(0.);
  hull = normalize(vec3(out2.x, .55, out2.y) / size);
  along = vec3(out2.x, 0., out2.y);
  vBough = bough;
  vKind = kind;
  vSeed = aShape.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}`

const fragmentShader = `
precision highp float;
uniform vec3 cameraPosition;
uniform sampler2D uNoise, uBough;
in vec3 world, N, hull, along;
in vec2 vBough;
in float vKind, vSeed;
out vec4 o;
${NIGHT} ${AIR}
void main() {
  // A tree the orbiting eye comes close to dissolves, so it never fills the view.
  float near = smoothstep(2.5, 5., length(world - cameraPosition));
  if (near < 1. && fract(dot(gl_FragCoord.xy, vec2(.7548, .5698)) + fract(gl_FragCoord.y * .3819)) > near) discard;
  vec3 n = normalize(N);
  if (!gl_FrontFacing) n = -n;
  vec3 albedo;
  float shade;
  if (vKind < .5) {
    albedo = vec3(.03,.022,.018);
    shade = .3;
  } else {
    vec2 uv = vec2(vBough.x, vBough.y * .5 + .5);
    vec4 t = texture(uBough, uv);
    // Thin needles fade in the smaller mip levels; lift their alpha there so distant boughs keep their mass.
    vec2 texels = uv * vec2(512., 256.);
    float lod = max(0., .5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels)))));
    if (t.a * (1. + .45 * lod) < .5) discard;
    // Seen from below, a bough shows its dark needles: the snow lies on top.
    float snow = t.b * smoothstep(-.35, .1, n.y);
    vec3 side = normalize(cross(n, along) + 1e-4);
    vec3 bump = normalize(n * 1.2 + along * (.5 - t.r) * 2.5 + side * (t.g - .5) * 2.5);
    n = normalize(mix(hull, bump, .55));
    // Deep inside the tree, under the tiers above, the light is weaker.
    shade = mix(.4, 1., smoothstep(0., .7, vBough.x));
    albedo = snow > 0. ? mix(vec3(.38,.40,.62), vec3(.88,.89,.98), sqrt(snow)) : mix(vec3(.006,.012,.016), vec3(.02,.034,.04), vBough.x);
  }
  vec3 light = NIGHTSKY * (.55 + .45 * n.y) * shade + SKYGLOW * max(dot(n, KEY) * .7 + .3, 0.) * shade + lanternLight(world, n) * (.4 + .6 * shade);
  o = vec4(atmosphere(toDisplay(albedo * light), world - cameraPosition), 1.);
}`

/** Spruces of `trees`: x, y, z of the foot and height, then their narrowness and turn, both between 0 and 1. */
export function spruces(noise: Texture, trees: number[][], shapes: number[][]) {
  const shape = spruce()
  const geometry = new InstancedBufferGeometry()
  geometry.instanceCount = trees.length
  geometry.setIndex(shape.index)
  geometry.setAttribute("position", new Float32BufferAttribute(shape.position, 3))
  geometry.setAttribute("normal", new Float32BufferAttribute(shape.normal, 3))
  geometry.setAttribute("bough", new Float32BufferAttribute(shape.bough, 2))
  geometry.setAttribute("kind", new Float32BufferAttribute(shape.kind, 1))
  geometry.setAttribute("aTree", new InstancedBufferAttribute(new Float32Array(trees.flat()), 4))
  geometry.setAttribute("aShape", new InstancedBufferAttribute(new Float32Array(shapes.flat()), 2))
  const mesh = new Mesh(geometry, new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader, fragmentShader, side: DoubleSide,
    uniforms: { environment: { value: null }, uNoise: { value: noise }, uBough: { value: boughTexture() } },
  }))
  mesh.frustumCulled = false
  return mesh
}

/** The forest ringing the clearing, far enough out that the orbiting camera never walks into it. */
export function pineStands(quality: Quality) {
  const count = { low: 180, medium: 320, high: 500 }[quality]
  const random = seeded(7)
  const trees: number[][] = VALLEY_TREES.map(([x, z, height]) => [x, groundHeight(x, z) - .3, z, height])
  for (let tries = 0; trees.length < count && tries < count * 40; tries++) {
    // A wall of trees at the edge of the clearing, thinning toward the hills.
    const r = 17 + 58 * random() ** 1.5
    const a = random() * Math.PI * 2
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    const height = Math.min(8 + 10 * random() + (r < 26 ? 2 * random() : 0), treeRoom(x, z))
    if (height < 4) continue
    const room = 1.1 + height * .1
    if (trees.some(([tx, , tz]) => Math.hypot(tx! - x, tz! - z) < room)) continue
    trees.push([x, groundHeight(x, z) - .3, z, height])
  }
  // Narrower than the props strip's spruce, as the keyframe draws the forest.
  return { trees, shapes: trees.map(() => [.6 + .25 * random(), random()]) }
}

export function pines(noise: Texture, quality: Quality) {
  const { trees, shapes } = pineStands(quality)
  return spruces(noise, trees, shapes)
}
