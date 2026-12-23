import { Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, type Mesh, Vector3 } from "three"
import { between, blend, jitter, mix, PEARL, type Tint } from "../../src/graphics/palette"
import { translucent, type Surroundings } from "./translucent"

// Tiny points that share a curling path, like ink in water. Each is written once when it is set
// free; the graphics card moves it from then on.

const MOST = 36_000
/** The first few are placed anew each frame: stars riding on something else. */
const RIDERS = 200
const SIZE = 20

export const SPARK = 0, PETAL = 1, STAR = 2, GLOW = 3
type Kind = typeof SPARK | typeof PETAL | typeof STAR | typeof GLOW

const VERTEX = `
in vec3 position; in vec4 aFrom, aWay, aTint, aKind, aMove;
out vec2 P; flat out vec4 T; flat out vec2 K; flat out vec3 W;
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); P = position.xy; K = vec2(aKind.x, 0.); W = aFrom.xyz; T = vec4(aTint.rgb, aKind.w);
  float size = aTint.w;
  if (aWay.w > 0.) {
    float age = uTime - aFrom.w, x = age / aWay.w; if (x < 0. || x >= 1.) return;
    float own = aKind.y * 131. + aKind.z * 17., reach = length(aWay.xyz), s = aKind.y * (1. - exp(-age * aMove.z));
    vec3 up = aWay.xyz / max(reach, .0001), side = normalize(cross(vec3(hash(aKind.z), hash(aKind.z + 1.), hash(aKind.z + 2.)) - .5, up)), over = cross(up, side);
    float spin = hash(aKind.z + 3.) > .5 ? 1. : -1., angle = hash(aKind.z + 4.) * 6.283 + spin * (s * aMove.y * 6.283 + age * .35), r = aMove.x * reach * (.10 + s) * .6 * (1. + .25 * sin(s * 9. + aKind.z));
    vec3 loose = normalize(vec3(hash(own), hash(own + 1.), hash(own + 2.)) * 2. - 1. + .001) * 1.15 * pow(hash(own + 7.), .6);
    W += up * s * reach + side * (cos(angle) * r + (hash(aKind.z + 5.) - .5) * s * s * reach * .6) + over * sin(angle) * r;
    W += loose * (reach * (.035 + .17 * s * hash(own + 3.)) + age * .05);
    W.y += aMove.w * age * (.5 + hash(own + 4.)) + min(aMove.w, 0.) * age * age * .8;
    W.xz += vec2(.34, .50) * .22 * age * hash(own + 5.);
    if (W.y < .01) return;
    T.a *= smoothstep(0., .10, age) * (1. - smoothstep(.45, 1., x)) * (.72 + .28 * sin(age * (3. + 5. * hash(own + 6.)) + own));
    K.y = own + age * (aKind.x > .5 && aKind.x < 1.5 ? 1.4 : 0.);
  }
  vec4 v = viewMatrix * vec4(W, 1.); float least = -v.z * .00078;
  // Keep sparks off the eye itself.
  T.a *= smoothstep(.4, 1.6, -v.z); if (T.a <= .002) return;
  if (K.x < .5) { float drawn = max(size, least); T.a *= min(1., .3 + size / least); v.xy += P * drawn * 2.2; }
  else if (K.x < 1.5) { float flip = cos(K.y * 1.7); vec2 q = vec2(P.x * (.3 + .7 * abs(flip)), P.y) * size; v.xy += mat2(cos(K.y), sin(K.y), -sin(K.y), cos(K.y)) * q; }
  else v.xy += P * size;
  gl_Position = projectionMatrix * v;
}`

const FRAGMENT = `
in vec2 P; flat in vec4 T; flat in vec2 K; flat in vec3 W;
void main() {
  float d = length(P);
  if (K.x < .5) { if (d >= 1.) discard; float core = 1. - smoothstep(.20, .46, d), halo = (1. - d) * (1. - d); o = vec4(mix(T.rgb * halo, T.rgb * .55 + .95, core), max(core, halo * .6)) * T.a; }
  else if (K.x < 1.5) { float shape = length(vec2(P.x * (1.6 - .5 * P.y), P.y)) + .4 * smoothstep(.2, 0., abs(P.x)) * smoothstep(.4, .95, P.y); float a = (1. - smoothstep(.86 - fwidth(shape), .88, shape)) * T.a; o = vec4(T.rgb * (.8 + .25 * P.y) * a, a * .9); }
  else if (K.x < 2.5) { if (d >= 1.) discard; float f = 1. - d, core = exp(-d * d * 260.); vec2 q = abs(P); float ray = (exp(-q.x * 70.) * f * f + exp(-q.y * 70.) * f * f) * .8; o = vec4((T.rgb * (f * f * f * .28) + (T.rgb * .45 + .6) * (core * 2.6 + ray)) * T.a, (core + ray * .6) * T.a * .8); }
  else { if (d >= 1.) discard; float f = 1. - d; o = vec4(T.rgb * f * f * T.a, f * f * T.a * .25); }
}`

export interface Curl {
  wide?: number; alpha?: number; size?: number; turns?: number
  /** Share of the points that are petals. */
  petals?: number
  /** Colour at the far end. */
  tail?: Tint
  /** Seconds it lasts, and how quickly it unfurls. */
  life?: number; rate?: number
  /** Metres per second each point climbs. Falls when negative. */
  rise?: number
  spread?: number
}

export class Sparks {
  readonly mesh: Mesh
  #data = new Float32Array(MOST * SIZE)
  #buffer = new InstancedInterleavedBuffer(this.#data, SIZE)
  #next = RIDERS
  #sent = RIDERS
  #riders = 0
  #rode = 0
  #time = 0

  constructor(around: Surroundings) {
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    ;["aFrom", "aWay", "aTint", "aKind", "aMove"].forEach((name, i) => geometry.setAttribute(name, new InterleavedBufferAttribute(this.#buffer, 4, i * 4)))
    geometry.instanceCount = MOST
    // Never set free: already over.
    for (let i = 0; i < MOST; i++) this.#data.set([0, 0, 0, -1e4, 0, 1, 0, 1], i * SIZE)
    this.mesh = translucent(geometry, VERTEX, FRAGMENT, around, {}, 60)
  }

  begin(time: number) {
    this.#time = time
    this.#rode = this.#riders
    this.#riders = 0
  }

  /** Sends what this frame set free to the graphics card. */
  end() {
    // Riders left over from the last frame go dark.
    for (let i = this.#riders; i < this.#rode; i++) this.#data[i * SIZE + 15] = 0
    const send = (from: number, to: number) => {
      if (to <= from) return
      this.#buffer.addUpdateRange(from * SIZE, (to - from) * SIZE)
      this.#buffer.needsUpdate = true
    }
    send(0, Math.max(this.#riders, this.#rode))
    if (this.#next >= this.#sent) send(this.#sent, this.#next)
    else {
      send(this.#sent, MOST)
      send(RIDERS, this.#next)
    }
    this.#sent = this.#next
  }

  /** A light carried by something else, for this frame only. */
  ride(p: Vector3, size: number, c: Tint, alpha: number, kind: Kind) {
    if (this.#riders >= RIDERS || alpha <= .003) return
    this.#data.set([p.x, p.y, p.z, 0, 0, 1, 0, -1, c[0], c[1], c[2], size, kind, 0, 0, alpha, 0, 0, 0, 0], this.#riders++ * SIZE)
  }

  #free(p: Vector3, way: Vector3, reach: number, life: number, c: Tint, size: number, kind: Kind, along: number, shared: number, alpha: number, wide: number, turns: number, rate: number, rise: number, late = 0) {
    const i = this.#next
    this.#next = i + 1 < MOST ? i + 1 : RIDERS
    this.#data.set([
      p.x, p.y, p.z, this.#time + late, way.x * reach, way.y * reach, way.z * reach, life,
      c[0], c[1], c[2], size, kind, along, shared, alpha, wide, turns, rate, rise], i * SIZE)
  }

  curl(from: Vector3, way: Vector3, reach: number, count: number, c: Tint, o: Curl = {}) {
    const { wide = .32, alpha = 1, size = 1, petals = .05, turns = 1.1, tail = c, life = 2.6, rate = 1.7, rise = .10, spread = 0 } = o
    const shared = Math.random() * 90, up = way.clone().normalize(), p = new Vector3()
    for (let i = 0; i < count; i++) {
      const t = Math.random() ** .8, show = alpha * (1 - t ** 2.2 * .8) * between(.45, 1)
      p.copy(from); if (spread) p.add(new Vector3(jitter(spread), jitter(spread), jitter(spread)))
      const petal = Math.random() < petals
      this.#free(p, up, reach, life * between(.6, 1.25) * (petal ? 1.6 : 1), petal ? blend([1, .42, .60], [1, .80, .86], Math.random()) : blend(c, tail, t),
        petal ? between(.035, .065) : size * (.011 + .026 * Math.random() ** 2), petal ? PETAL : SPARK, t, shared, petal ? Math.min(1, show * 1.3) : show, wide, turns, rate, petal ? Math.min(rise, -.12) : rise, Math.random() * .12)
    }
  }

  /** Dust left hanging where something passed. */
  dust(p: Vector3, spread: number, c: Tint, size = 1, life = 2.8) {
    const q = new Vector3(jitter(), jitter(), jitter()).normalize().multiplyScalar(spread * 1.2 * Math.random() ** .6).add(p)
    this.#free(q, new Vector3(jitter(), jitter(), jitter()).normalize(), .25, life * between(.5, 1.4), c, size * (.009 + .02 * Math.random() ** 2), SPARK, Math.random(), Math.random() * 90, between(.2, .95), .3, 1, .8, .05)
  }

  flash(p: Vector3, size: number, c: Tint, life = .7, alpha = 1, kind: Kind = STAR) {
    this.#free(p, new Vector3(0, 1, 0), .001, life, c, size, kind, 0, 0, alpha, 0, 0, 1, 0)
  }

  /** Climbs, thins out and turns into stars. */
  ascend(from: Vector3, to: Vector3, count: number, c: Tint, spread = 1, life = 9) {
    const way = to.clone().sub(from), reach = way.length(), shared = Math.random() * 90
    way.normalize()
    for (let i = 0; i < count; i++) {
      const t = Math.random() ** .75, star = Math.random() < .10 * t + .02, p = from.clone().add(new Vector3(jitter(spread), jitter(spread * .6), jitter(spread)).multiplyScalar(.15 + .7 * t))
      this.#free(p, way, reach, life * between(.6, 1.15), blend(c, PEARL, t * .7), star ? mix(.16, .42, Math.random() ** 2) : .012 + .022 * Math.random() ** 2,
        star ? STAR : SPARK, t, shared, star ? .9 : between(.5, 1), .12, .6, .55, .16, Math.random() * .8)
    }
  }
}
