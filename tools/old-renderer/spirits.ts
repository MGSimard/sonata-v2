import { BufferGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, type Mesh, Vector3 } from "three"
import { mix, smooth, type Tint } from "../../src/graphics/palette"
import { ROUTE, type Routes } from "./routes"
import { translucent, type Surroundings } from "./translucent"

// The creatures under the water. Each is modelled once, lying straight, in body lengths behind its
// nose. The vertex shader bends it along its route and makes it swim.

export const SHOAL = 16

export interface Spirit {
  row: number
  total: number
  /** How far the nose has come along the route. */
  nose: number
  length: number
  from: Tint; to: Tint
  seed: number; burnt: number; alpha: number; roll: number
  /** Where it is in its swimming stroke. */
  stroke: number
}

const koiGirth = (v: number) => v < .34 ? (1 - (1 - v / .34) ** 2) ** .60 : mix(1, .15, smooth(.26, 1.02, v))
const whaleGirth = (v: number) => v < .40 ? (1 - (1 - v / .40) ** 2) ** .60 : mix(1, .10, smooth(.30, 1.03, v) ** .95)
/** Half the height of each body, in body lengths. */
export const girth = { koi: (v: number) => .10 * koiGirth(v), whale: (v: number) => .10 * whaleGirth(v) }

const BODY = 0, FIN = 1
const V = (along: number, up: number, side: number) => new Vector3(along, up, side)

class Model {
  #position: number[] = []
  #normal: number[] = []
  #uv: number[] = []
  #part: number[] = []
  #look: number[] = []
  #index: number[] = []

  /** `wave` is how far a fin's tip sways; `torn` eats its hem. */
  sheet(across: number, along: number, shape: (u: number, v: number) => Vector3, kind: number, look: { seed?: number; wave?: number; rays?: number; torn?: number; alpha?: number } = {}) {
    const { seed = 0, wave = 0, rays = 1, torn = 0, alpha = 1 } = look
    const position: number[] = [], index: number[] = []
    for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) {
      const p = shape(j / across, i / along)
      position.push(p.x, p.y, p.z)
      if (i && j) { const k = i * (across + 1) + j; index.push(k - across - 2, k - across - 1, k, k - across - 2, k, k - 1) }
    }
    const g = new BufferGeometry()
    g.setAttribute("position", new Float32BufferAttribute(position, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    const n = g.getAttribute("normal")
    if (kind === BODY) {
      // Close the seam along the back, and point everything outward.
      const sum = new Vector3(), b = new Vector3()
      for (let i = 0; i <= along; i++) {
        const first = i * (across + 1), last = first + across
        sum.fromBufferAttribute(n, first).add(b.fromBufferAttribute(n, last)).normalize()
        n.setXYZ(first, sum.x, sum.y, sum.z); n.setXYZ(last, sum.x, sum.y, sum.z)
      }
      if (n.getY(Math.floor(along / 2) * (across + 1)) < 0) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
    }
    const base = this.#position.length / 3
    for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) {
      this.#uv.push(j / across, i / along)
      this.#part.push(kind, seed, wave)
      this.#look.push(rays, torn, alpha)
    }
    for (const value of position) this.#position.push(value)
    for (const value of n.array) this.#normal.push(value)
    for (const i of index) this.#index.push(base + i)
  }

  geometry() {
    const g = new InstancedBufferGeometry()
    g.setAttribute("position", new Float32BufferAttribute(this.#position, 3))
    g.setAttribute("normal", new Float32BufferAttribute(this.#normal, 3))
    g.setAttribute("uv", new Float32BufferAttribute(this.#uv, 2))
    g.setAttribute("aPart", new Float32BufferAttribute(this.#part, 3))
    g.setAttribute("aSheet", new Float32BufferAttribute(this.#look, 3))
    g.setIndex(this.#index)
    return g
  }
}

function koi() {
  const model = new Model()
  const fin = (v0: number, v1: number, reach: number, way: (u: number) => Vector3, root: (r: number) => Vector3, wave: number, seed: number, torn = 0) =>
    model.sheet(22, 30, (u, v) => {
      const a = mix(v0, v1, u), l = reach * (.42 + .58 * Math.sin(u * 3.14) ** .6) * v
      return V(a, 0, 0).add(root(koiGirth(a))).addScaledVector(way(u).normalize(), l).add(V(l * .55 * v, -l * .16 * v, 0))
    }, FIN, { seed, wave, torn: .10 + torn })
  // The veil runs on past the tail.
  for (let i = 0; i < 3; i++) model.sheet(6, 40, (u, v) => {
    const lift = (i - 1) * .42, wide = .085 * Math.sin(Math.PI * Math.min(.99, .12 + v * .86)) ** .7
    return V(.98 + v * 1.5, lift * v * (1.1 - .5 * v) + (u * 2 - 1) * wide, .10 * Math.sin(v * 4 + i * 2) * v + wide * .5 * Math.sin(u * 4 + v * 6 + i))
  }, FIN, { seed: 11 + i * 1.7, wave: .13, rays: .4, torn: .05, alpha: .7 })
  const up = (r: number) => V(0, .11 * r, 0)
  fin(.30, .66, .20, u => V(mix(.25, 1.1, u), 1, 0), up, .015, 1)
  for (const s of [1, -1]) {
    fin(.25, .33, .39, u => V(mix(.3, 1.5, u), -.35, s), r => V(0, -.06 * r, s * .062 * r), .04, 2 + s)
    fin(.56, .64, .23, u => V(mix(.5, 1.6, u), -.6, s * .7), r => V(0, -.09 * r, 0), .03, 4 + s)
    fin(.93, 1, .92, u => V(1, s * mix(0, .62, u), .16 * s), () => V(0, s * .012, 0), .14, 6 + s * 1.3)
  }
  model.sheet(36, 64, (u, v) => {
    const a = u * 6.2832, r = koiGirth(v)
    return V(v, Math.cos(a) * .104 * r * (Math.cos(a) > 0 ? 1.08 : .95), Math.sin(a) * .078 * r)
  }, BODY)
  return model.geometry()
}

function whale() {
  const model = new Model()
  model.sheet(72, 160, (u, v) => {
    const a = u * 6.2832, r = whaleGirth(v), c = Math.cos(a)
    const belly = c < 0 ? 1.12 + .22 * Math.exp(-(((v - .22) / .16) ** 2)) : .84 - .12 * Math.exp(-(((v - .08) / .1) ** 2))
    return V(v, c * .098 * r * belly, Math.sin(a) * .088 * r)
  }, BODY)
  /** A long blade: a wing or half a fluke. */
  const blade = (at: number, root: Vector3, out: (v: number) => Vector3, span: number, chord: number, sweep: number, seed: number, wave: number, tip = .8) =>
    model.sheet(22, 48, (u, v) => {
      const wide = chord * (1 - v ** 2.6) ** .62 * mix(1, tip, v) * (1 + .05 * Math.sin(v * 26) * (u < .3 ? 1 : 0))
      const p = V(at, 0, 0).add(root)
      for (let i = 1; i <= 12; i++) p.addScaledVector(out(v * i / 12).normalize(), span * v / 12)
      return p.add(V(sweep * v * v + wide * (u - .35), 0, 0))
    }, FIN, { seed, wave, rays: .12, torn: -.45, alpha: 1.7 })
  for (const s of [1, -1]) {
    blade(.335, V(0, -.045, s * .076), v => V(mix(.2, 1, v), mix(-.75, -.95, v), s * mix(.75, .25, v)), .30, .085, .03, 3 + s, s * .10)
    blade(.985, V(0, 0, 0), v => V(mix(.15, .75, v), mix(.25, -.3, v), s), .185, .085, .02, 6 + s, 0, .5)
  }
  blade(.70, V(0, .045, 0), v => V(.5 + v, 1, 0), .05, .07, .02, 9, 0, .3)
  return model.geometry()
}

const VERTEX = `
in vec3 position, normal, aPart, aSheet; in vec2 uv; in vec4 aRoute, aFrom, aTo, aSwim;
out vec3 W, N; out vec2 U; flat out vec3 vFrom, vTo; flat out vec4 vPart, vLife;
${ROUTE}
void main() {
  float a = position.x, L = aRoute.w, stroke = aSwim.x, v = uv.y; bool fin = aPart.x > .5;
  vec3 p, way, up; route(aRoute.x, aRoute.z - a * L, aRoute.y, p, way, up);
  vec3 back = -way, side = normalize(cross(back, up)); vec3 body = position, bent = normal;
  float roll = aSwim.y;
#ifdef WHALE
  roll -= 1.15 * smoothstep(.52, 1., min(a, 1.));
  // It beats its tail up and down, and its wings a little behind.
  float lift = .075 * a * a * sin(stroke - a * 3.0), tilt = .075 * (2. * a * sin(stroke - a * 3.0) - 3.0 * a * a * cos(stroke - a * 3.0));
  if (fin) body.yz += vec2(abs(aPart.z) * .8, aPart.z) * v * v * sin(stroke - 1.1 - v * 1.2);
#else
  // Fish bend from side to side, more toward the tail, and their fins trail after.
  float t = min(a, 2.6), reach = .012 + .085 * t * t / (1. + .45 * t * t), bend = reach * sin(stroke - t * 4.2);
  if (fin) body.zy += aPart.z * v * vec2(sin(v * 4.6 + uv.x * 3.2 + aPart.y - stroke * .8), .5 * sin(v * 5.2 - uv.x * 4. + aPart.y * 2. - stroke * .65));
  body.z += bend; bent = normalize(vec3(normal.x + normal.z * reach * 4.2 * cos(stroke - t * 4.2), normal.yz));
#endif
  float c = cos(roll), s = sin(roll); vec3 u2 = up * c + side * s, s2 = side * c - up * s;
  W = p + (u2 * body.y + s2 * body.z) * L; N = back * bent.x + u2 * bent.y + s2 * bent.z;
#ifdef WHALE
  W += up * lift * L; N = normalize(N - back * dot(N, up) * tilt);
#endif
  U = uv; vFrom = aFrom.rgb; vTo = aTo.rgb; vPart = vec4(aPart.x, aPart.y, aSheet.xy); vLife = vec4(aFrom.w, aTo.w, aSwim.z, aSheet.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.);
}`

const FRAGMENT = `
in vec3 W, N; in vec2 U; flat in vec3 vFrom, vTo; flat in vec4 vPart, vLife;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  if (W.y < 0.) discard;
  float burnt = vLife.x, seed = vLife.z;
  vec3 n = normalize(N), eye = normalize(W - cameraPosition); float facing = abs(dot(n, eye)), rim = pow(1. - facing, 2.2);
  float near_ = step(dot(n, eye), 0.);
  vec3 c; float a; float u = U.x, v = U.y;
  float left = 1.;
  if (vPart.x > .5) {
    // A fin: rays spreading to a torn, glowing hem.
#ifdef WHALE
    vec3 low = vec3(.26,.24,.78), high = vec3(.58,.64,1.); const float SCALE = .7;
#else
    vec3 low = mix(vTo, vFrom, .35), high = mix(vTo, vec3(.88,.76,1.), .66); const float SCALE = .8;
#endif
    float own = seed + vPart.y, ragged = texture(uNoise, vec2(u * .9, v * .7) * SCALE + own).r, gone = vPart.w + burnt * 1.8;
    left = (1.02 - v) * 1.25 + (ragged - .5) * .9 * smoothstep(.15, 1., v) - gone;
    if (left < 0.) discard;
    float rays = pow(.5 + .5 * cos(u * 6.2832 * 10. + sin(v * 5. + own) * .8), 7.) * vPart.z, fine = pow(.5 + .5 * cos(u * 6.2832 * 33.), 2.);
    float web = texture(uNoise, vec2(u * 1.4, v * .4) + own).g;
    a = (.46 + .16 * rays + .05 * fine + .30 * smoothstep(.40, .70, web)) * mix(1., .62, v) + .25 * rim;
    c = mix(low, high, smoothstep(0., .9, v)) * (.86 + .22 * rays + .25 * web) + (high * .5 + .5) * (rays * .16 * (1. - v * .5) + rim * .28);
    float side = min(u, 1. - u); a = max(a, (1. - smoothstep(0., max(.012, fwidth(u) * 1.3), side)) * .45 * (1. - v));
    float burn = 1. - smoothstep(0., .07, left); c = mix(c, high * 1.1 + .40, burn); a = max(a, burn * .70);
    a *= smoothstep(0., .05, v) * .5 + .5;
  } else {
    // u runs around from the spine, v from nose to tail.
    float back = cos(u * 6.2832) * .5 + .5;
#ifdef WHALE
    const float SCALE = 2.;
#else
    const float SCALE = 1.;
#endif
    left = 1.22 - v * 1.1 + (texture(uNoise, vec2(u * .9, v * .7) * SCALE + seed).r - .5) * .55 - burnt * 1.5;
    if (burnt > 0. && left < 0.) discard;
#ifndef WHALE
    // Koi: pearl, with patches of colour over the back and a net of scales.
    float patch_ = smoothstep(.49, .53, texture(uNoise, vec2(v * .62, abs(u - .5) * .42) + seed).r + back * .16 - .09 - .25 * smoothstep(.12, .0, v));
    vec2 g = vec2(abs(u - .5) * 2. * 13., v * 34.); g.x += .5 * mod(floor(g.y), 2.); vec2 k = fract(g) - vec2(.5, 0.);
    float scale = smoothstep(.10, .0, abs(length(k * vec2(1., .85)) - .62)) * smoothstep(.18, .26, v) * smoothstep(.95, .8, v) * smoothstep(.6, .2, fwidth(g.y));
    c = mix(vFrom, vTo, patch_) * (.55 + .5 * facing); c += (vFrom * .5 + .5) * (scale * .30 + rim * .85); c = mix(c, vFrom * .75 + vec3(.10,.04,.16), .35 * (1. - back)); a = .60 + .24 * patch_ + .40 * rim + .18 * scale;
    vec2 e = vec2((v - .085) * 2.6, (abs(abs(u - .5) * 2. - .60)) * .55); float eyeDot = length(e) + (1. - near_);
    c = mix(c, vec3(.03,.02,.09), smoothstep(.034, .026, eyeDot)); c += smoothstep(.012, .004, length(e - vec2(-.008, .0))) * 1.2; a = max(a, smoothstep(.036, .028, eyeDot));
#else
    // The great one: deep as evening, lit along its edges, carrying its own stars.
    const vec3 DEEP = vec3(.15,.14,.52), EDGE = vec3(.62,.72,1.), BELLY = vec3(.80,.48,.82);
    float low = smoothstep(.55, .1, back), jaw = smoothstep(.60, .30, v) * smoothstep(.02, .07, v) * smoothstep(.40, .24, back);
    float g = abs(fract(abs(u - .5) * 46.) - .5) * 2., pleat = smoothstep(.55, .95, g) * jaw * (.35 + .65 * near_);
    vec2 swirl = vec2(v * 1.3, abs(u - .5) * 1.1) + seed; float cloud = texture(uNoise, swirl + .25 * texture(uNoise, swirl * .6).rg + uTime * .004).r, milk = smoothstep(.42, .72, cloud);
    c = mix(DEEP, EDGE, .55 * milk + .5 * rim); c = mix(c, BELLY, low * .62 + .12 * milk);
    c *= .62 + .5 * facing + .35 * low; c += (EDGE * .5 + .5) * (rim * 1.05 + pleat * .42);
    a = .50 + .22 * milk + .46 * rim + .25 * pleat + .10 * low;
    for (int i = 0; i < 2; i++) {
      vec2 q = vec2(u * 60., v * 95.) * (1. + float(i)), id = floor(q); float h = hash(id + seed * 9.); vec2 off = vec2(hash(id + 2.), hash(id + 5.)) * .6 + .2, dd = (fract(q) - off) * vec2(.9, 1.);
      float w = max(.07 + .09 * h * h, fwidth(q.y) * .55), star = step(.80, h) * exp(-dot(dd, dd) / (w * w)) * (.7 + .3 * sin(uTime * 2. + h * 400.)); c += star * (EDGE * .3 + .9) * (.5 + 2.4 * pow(hash(id + 8.), 5.)); a = max(a, star * .9);
    }
    float b = abs(u - .5) * 2., mouth = .50 - .15 * smoothstep(.06, .20, v) + .03 * sin(v * 22.), gape = near_ * (1. - smoothstep(.004, .014, abs(b - mouth))) * smoothstep(.215, .20, v) * smoothstep(.0, .02, v); c = mix(c, EDGE * .5 + .55, gape * .8); a = max(a, gape * .85);
    vec2 ee = vec2((v - .232) * 6.2, (b - .47) * 1.35); float eyeDot = length(ee) + (1. - near_); c = mix(c, vec3(.02,.02,.10), smoothstep(.052, .040, eyeDot)); c += near_ * smoothstep(.016, .006, length(ee - vec2(-.012, .014))) * 1.5; c += smoothstep(.078, .060, eyeDot) * smoothstep(.046, .060, eyeDot) * (EDGE * .3 + .25); a = max(a, smoothstep(.075, .05, eyeDot));
#endif
    float burn = step(.001, burnt) * (1. - smoothstep(0., .06, left)); c = mix(c, vTo * .6 + vec3(1.), burn); a = max(a, burn * .9);
  }
  // Light gathers where it leaves the water.
  float wet = exp(-W.y * 14.); c += vec3(.5,.65,1.) * wet * .4; a = max(a, wet * .45);
  a = clamp(a * vLife.w, 0., 1.) * vLife.y;
  o = vec4(atmosphere(c, W - cameraPosition) * a, a * (cameraPosition.y < 0. ? 1. : .78));
}`

class Species {
  readonly mesh: Mesh
  #geometry: InstancedBufferGeometry
  #data: Record<"aRoute" | "aFrom" | "aTo" | "aSwim", InstancedBufferAttribute>

  constructor(geometry: InstancedBufferGeometry, define: string, most: number, routes: Routes, around: Surroundings, order: number, bothSides: boolean) {
    this.#geometry = geometry
    const live = () => new InstancedBufferAttribute(new Float32Array(most * 4), 4)
    this.#data = { aRoute: live(), aFrom: live(), aTo: live(), aSwim: live() }
    for (const [name, attribute] of Object.entries(this.#data)) geometry.setAttribute(name, attribute)
    geometry.instanceCount = 0
    this.mesh = translucent(geometry, define + VERTEX, define + FRAGMENT, around, { uRoutes: { value: routes.texture } }, order, bothSides)
  }

  draw(spirits: Spirit[]) {
    const { aRoute, aFrom, aTo, aSwim } = this.#data
    spirits.forEach((s, i) => {
      aRoute.setXYZW(i, s.row, s.total, s.nose, s.length)
      aFrom.setXYZW(i, ...s.from, s.burnt)
      aTo.setXYZW(i, ...s.to, s.alpha)
      aSwim.setXYZW(i, s.stroke, s.roll, s.seed, 0)
    })
    this.#geometry.instanceCount = spirits.length
    this.mesh.visible = spirits.length > 0
    if (spirits.length) for (const attribute of Object.values(this.#data)) attribute.needsUpdate = true
  }
}

export class Spirits {
  readonly group = new Group()
  #koi: Species
  #whale: Species

  constructor(routes: Routes, around: Surroundings) {
    this.#koi = new Species(koi(), "\n", SHOAL, routes, around, 53, false)
    this.#whale = new Species(whale(), "\n#define WHALE\n", 1, routes, around, 52, true)
    this.group.add(this.#koi.mesh, this.#whale.mesh)
  }

  draw(shoal: Spirit[], whales: Spirit[]) {
    this.#koi.draw(shoal)
    this.#whale.draw(whales)
  }
}
