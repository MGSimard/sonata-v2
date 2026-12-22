import {
  AdditiveBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial,
  Vector3,
} from "three"
import { HIGHEST_NOTE, isSharp, LOWEST_NOTE } from "../engine/keymap"
import { smooth } from "./palette"

// Seconds of playing, then the time the sky takes to warm and cool.
const PASSAGE = 30, RISE = 10, RETURN = 12, REST = 45
const GAP = 2, QUIET = 4.5, STAY = 65

/** How fast a Stem rises, in metres a second. Its length is how long the key was held. */
const SPEED = .22
/** Heights above the keys, in metres, where a Stem starts to dissolve and where it has gone. */
const FADE = [.95, 1.45] as const
/** Seconds the sparks rising from a key can outlive it. */
const SPARKS = 2.6
/** How deep a Stem is, for its width. */
const DEPTH = .9
// Corners 0–7 of a box, numbered by their x, y and z sides, then a quad for the flare.
const QUAD = [0, 1, 2, 2, 3, 0]
const BOX = [
  [0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5],
].flatMap(([a, b, c, d]) => [a!, c!, b!, a!, d!, c!]).concat(QUAD.map(v => v + 8))
/** Stems that can be in the air at once, and sparks for each. */
const SLOTS = 128, PER = 256

/** The window and every Stem, including those already held, see the same dawn. */
export class AfterHoursMusic {
  readonly dawn = { value: 0 }
  readonly tint = { value: MOONLIGHT.clone() }
  readonly pixels = { value: 600 }
  readonly beams: Mesh<InstancedBufferGeometry, ShaderMaterial>
  readonly sparks: Mesh<InstancedBufferGeometry, ShaderMaterial>
  // Each Stem: key x, key top, half width and a seed; then press and release times.
  #notes = new Float32Array(SLOTS * 4)
  #times = new Float32Array(SLOTS * 2).fill(-1)
  #freeAt = new Float64Array(SLOTS)
  #attributes: InstancedBufferAttribute[] = []
  #slots = new Map<number, number>()
  #held = new Set<number>()
  #lastRelease = -Infinity
  #passage = 0
  #last = 0
  #sunrise?: number
  #return?: number
  #readyAt = 0

  constructor(_presses: Float32Array, time: { value: number }) {
    const uniforms = { uTime: time, uTint: this.tint, uPixels: this.pixels }
    const shape = (index: number[], per: number, vertexShader: string, fragmentShader: string, additive: boolean) => {
      const geometry = new InstancedBufferGeometry()
      const note = new InstancedBufferAttribute(this.#notes, 4, false, per).setUsage(DynamicDrawUsage)
      const times = new InstancedBufferAttribute(this.#times, 2, false, per).setUsage(DynamicDrawUsage)
      this.#attributes.push(note, times)
      geometry.setAttribute("aNote", note)
      geometry.setAttribute("aTime", times)
      geometry.setIndex(index)
      geometry.instanceCount = SLOTS * per
      const mesh = new Mesh(geometry, new ShaderMaterial({
        uniforms, vertexShader: COMMON + vertexShader, fragmentShader,
        transparent: true, premultipliedAlpha: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
        blending: additive ? AdditiveBlending : undefined,
      }))
      mesh.frustumCulled = false
      return mesh
    }
    // The Stem, then the flare where it meets the keys.
    this.beams = shape(BOX, 1, STEM_VERTEX, STEM_FRAGMENT, false)
    this.beams.renderOrder = 10
    this.sparks = shape(QUAD, PER, SPARK_VERTEX, SPARK_FRAGMENT, true)
    this.sparks.renderOrder = 11
    this.beams.add(this.sparks)
  }

  press(id: number, place: number, time: number) {
    if (!this.#held.size && time - this.#lastRelease > GAP) this.#last = time
    this.#held.add(id)
    const note = Math.round(place * (HIGHEST_NOTE - LOWEST_NOTE))
    // Reuse the Stem that left longest ago, or failing that the one released first.
    let slot = 0
    for (let i = 1; i < SLOTS; i++) if (this.#freeAt[i]! < this.#freeAt[slot]!) slot = i
    this.#slots.set(id, slot)
    this.#freeAt[slot] = Infinity
    this.#notes.set([KEYS[note * 3]!, KEYS[note * 3 + 1]!, KEYS[note * 3 + 2]!, Math.random()], slot * 4)
    this.#times.set([time, 1e6], slot * 2)
    this.#changed()
  }

  release(id: number, time: number) {
    this.#held.delete(id)
    this.#lastRelease = time
    const slot = this.#slots.get(id)
    if (slot === undefined) return
    this.#slots.delete(id)
    this.#times[slot * 2 + 1] = time
    this.#freeAt[slot] = time + Math.max(FADE[1] / SPEED, SPARKS) + .2
    this.#changed()
  }

  resize(height: number) {
    this.pixels.value = height / 2
  }

  #changed() {
    for (const attribute of this.#attributes) attribute.needsUpdate = true
  }

  update(time: number) {
    const quiet = this.#held.size ? 0 : time - this.#lastRelease
    const elapsed = Math.max(0, time - this.#last)
    this.#last = time
    if (this.#sunrise === undefined) {
      this.#passage = Math.max(0, this.#passage + (quiet > GAP ? -3 : 1) * elapsed)
      if (this.#passage < PASSAGE || !this.#held.size || time < this.#readyAt) return
      this.#sunrise = time
    }
    const age = time - this.#sunrise
    if (this.#return === undefined && (age >= STAY || (age >= RISE && quiet >= QUIET))) this.#return = time
    const light = this.#return === undefined ? smooth(0, RISE, age) : 1 - smooth(0, RETURN, time - this.#return)
    this.dawn.value = light
    this.tint.value.lerpVectors(MOONLIGHT, SILVER, smooth(0, .48, light)).lerp(SUNLIGHT, smooth(.35, 1, light))
    if (this.#return !== undefined && light === 0) {
      this.#sunrise = this.#return = undefined
      this.#passage = 0
      this.#readyAt = time + REST
    }
  }
}

// Display colours, like the room before the glare pass.
const MOONLIGHT = new Vector3(.47, .73, 1)
const SILVER = new Vector3(.91, .94, 1)
const SUNLIGHT = new Vector3(1, .69, .36)

// Centres at the back of the key tops, in mm from the left edge of each C.
// Sharps on the grand are offset to leave room for the narrower natural keys.
const OCTAVE = [8.04, 21.90, 35.34, 48.77, 62.63, 78.71, 92.32, 105.06, 117.80, 130.18, 142.56, 156.72]
/** Each key's centre, top and the half width of its Stem. */
const KEYS = (() => {
  const keys = []
  for (let note = LOWEST_NOTE; note <= HIGHEST_NOTE; note++) {
    const sharp = isSharp(note)
    const mm = (Math.floor(note / 12) - 5) * 164.9 - 70.67 + OCTAVE[note % 12]!
    const x = note === LOWEST_NOTE ? -.601 : note === HIGHEST_NOTE ? .601 : mm / 1000
    keys.push(x, sharp ? .719 : .707, sharp ? .0068 : .0099)
  }
  return new Float32Array(keys)
})()

const COMMON = `
attribute vec4 aNote;
attribute vec2 aTime;
uniform float uTime;
#define SPEED ${SPEED.toFixed(3)}
#define FADE_LOW ${FADE[0].toFixed(3)}
#define FADE_HIGH ${FADE[1].toFixed(3)}
// The far end of the key, just clear of the lip over the red felt.
#define BACK .040
#define DEPTH ${DEPTH.toFixed(2)}
vec4 hidden() { return vec4(2., 2., 2., 1.); }
`

const STEM_VERTEX = `
uniform float uPixels;
varying vec3 vWorld, vFoot;
varying vec4 vShape;
varying vec3 vBar;
varying vec2 vLocal;
varying float vFlare, vPixel;
void main() {
  float age = uTime - aTime.x, released = max(0., uTime - aTime.y);
  float halfWidth = aNote.z;
  // Even a tap leaves a square. While the key is down the foot stays on it and the top climbs.
  float held = age - released;
  float len = max(SPEED * held, 2.2 * halfWidth);
  float bottom = SPEED * released;
  bool flare = gl_VertexID >= 8;
  vFlare = flare ? 1. : 0.;
  vec3 foot = vec3(aNote.x, aNote.y, BACK);
  vFoot = foot;
  vPixel = 1. / (uPixels * projectionMatrix[1][1]);
  if (aTime.x < 0. || age < 0. || bottom > FADE_HIGH) { gl_Position = hidden(); return; }
  if (flare) {
    int corner = gl_VertexID - 8;
    vec2 side = vec2(corner == 0 || corner == 3 ? -1. : 1., corner < 2 ? -1. : 1.);
    float strength = (1. - smoothstep(0., .22, released)) * (.8 + .75 * exp(-age * 6.));
    if (strength <= 0.) { gl_Position = hidden(); return; }
    // Face the eye a little in front of the keys, so the glow spills over them rather than under.
    vec4 view = viewMatrix * vec4(foot + vec3(0., .003, 0.), 1.);
    vec2 size = vec2(.16, .09);
    view.xy += side * size;
    view.xyz *= 1. - .07 / max(-view.z, .2);
    vLocal = side * size;
    vShape = vec4(halfWidth, 0., aNote.w, strength);
    gl_Position = projectionMatrix * view;
    return;
  }
  // A box round the bar with room for its halo. The bar itself is traced inside it.
  float pad = .045;
  vec3 corner = vec3(gl_VertexID & 1, (gl_VertexID >> 1) & 1, (gl_VertexID >> 2) & 1) * 2. - 1.;
  vBar = vec3(halfWidth, len * .5, halfWidth * DEPTH);
  vShape = vec4(halfWidth, len, bottom, aNote.w);
  vec3 p = foot + vec3(corner.x * (vBar.x + pad), bottom + (corner.y < 0. ? -pad : len + pad), corner.z * (vBar.z + pad));
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`

const STEM_FRAGMENT = `
#define FADE_LOW ${FADE[0].toFixed(3)}
#define FADE_HIGH ${FADE[1].toFixed(3)}
uniform vec3 uTint;
uniform float uTime;
varying vec3 vWorld, vFoot;
varying vec4 vShape;
varying vec3 vBar;
varying vec2 vLocal;
varying float vFlare, vPixel;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}

// From a point in the room to the bar's own frame.
vec3 local(vec3 p) {
  return p - vFoot - vec3(0., vShape.z + vBar.y, 0.);
}
float bar(vec3 p) {
  vec3 q = local(p);
  float r = min(vBar.x * .72, vBar.y);
  vec3 d = abs(q) - vBar + r;
  return length(max(d, 0.)) + min(max(d.x, max(d.y, d.z)), 0.) - r;
}

void main() {
  vec3 white = vec3(1.);
  if (vFlare > .5) {
    // White heat where the Stem leaves the key, a thin glint along the keys and light pooling over them.
    vec2 f = vLocal;
    float r = length(f);
    float core = exp(-r * r / (.0055 * .0055));
    float glow = exp(-r / .016);
    float corona = exp(-r / .045);
    float glint = exp(-abs(f.y) / .0014) * exp(-abs(f.x) / .035);
    float ray = exp(-abs(f.x) / .0012) * exp(-abs(f.y) / .022);
    // Keep the pool to about the key itself: a pressed key sits lower than its neighbours.
    float pool = exp(-length(f * vec2(2.3, 1.5)) / .04) * step(f.y, .0);
    float flicker = .92 + .08 * sin(uTime * 31. + vShape.z * 60.);
    float edge = (1. - smoothstep(.11, .16, abs(f.x))) * (1. - smoothstep(.06, .09, abs(f.y)));
    vec3 light = white * (3.4 * core + .6 * glint) + uTint * (1.2 * glow + .3 * corona + .4 * ray + .35 * glint + .32 * pool);
    gl_FragColor = vec4(light * vShape.w * flicker * edge, 0.);
    return;
  }
  // Shade each pixel once, from the near side of its box. Its far side can sit behind the fallboard.
  if (!gl_FrontFacing) discard;
  float w = vShape.x, len = vShape.y, bottom = vShape.z, seed = vShape.w;
  vec3 ray = normalize(vWorld - cameraPosition);
  float t = length(vWorld - cameraPosition);
  float far = t + 2. * length(vBar + .045);
  float closest = 1e3, closestAt = t;
  bool hit = false;
  for (int i = 0; i < 48; i++) {
    float d = bar(cameraPosition + ray * t);
    if (d < closest) { closest = d; closestAt = t; }
    if (d < 1e-4) { hit = true; break; }
    t += d * .85;
    if (t > far) break;
  }
  vec3 p = cameraPosition + ray * closestAt;
  vec3 q = local(p);
  float height = bottom + vBar.y + q.y;
  // High above the keys the light comes apart from the top down.
  float frayed = height + .12 * (noise(vec2(q.x * 220. + q.z * 140., height * 40. - uTime * .7) + seed * 17.) - .5);
  float fade = 1. - smoothstep(FADE_LOW, FADE_HIGH, frayed);
  // Soften the outline over about a pixel.
  float pixel = closestAt * vPixel * 1.2;
  float inside = hit ? 1. : 1. - smoothstep(0., pixel, closest);
  float gap = max(closest, 0.);
  float halo = (.7 * exp(-gap / .005) + .3 * exp(-gap / .014) * (1. - smoothstep(.02, .043, gap))) * (1. - inside);

  vec2 e = vec2(.0004, -.0004);
  vec3 n = normalize(e.xyy * bar(p + e.xyy) + e.yyx * bar(p + e.yyx) + e.yxy * bar(p + e.yxy) + e.xxx * bar(p + e.xxx));
  float facing = abs(dot(n, ray));
  // Like glass lit from within, its edges burn brightest whichever way it is seen.
  float glass = pow(1. - facing, 2.);
  float rim = pow(1. - facing, 7.);

  // Solid at night and at sunrise, a little brighter down the middle.
  float across = clamp(q.x / w, -1., 1.);
  float sheen = .86 + .14 * (1. - across * across);
  // Brightest at the foot while it still touches the key.
  float touch = bottom <= 0. ? exp(-(q.y + vBar.y) / .05) : 0.;
  vec3 fill = mix(uTint, white, .5) * ((.95 + .3 * glass) * sheen + .5 * touch);
  vec3 light = (fill + mix(uTint, white, .75) * 1.5 * rim) * inside + uTint * halo;
  gl_FragColor = vec4(light * fade, .92 * inside * fade);
}`

const SPARK_VERTEX = `
uniform float uPixels;
varying vec2 vLocal;
varying float vLight;
varying float vStar;
#define PER ${PER.toFixed(1)}
#define AFTER .15

vec4 hash4(vec3 p) {
  vec4 q = fract(vec4(p.xyzx) * vec4(.1031, .1030, .0973, .1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}

void main() {
  float i = mod(float(gl_InstanceID), PER);
  float slot = floor(float(gl_InstanceID) / PER);
  float press = aTime.x, release = aTime.y;
  if (press < 0. || uTime < press) { gl_Position = hidden(); return; }
  vec4 a = hash4(vec3(i, slot, 3.1));
  bool burst = i < 36.;
  float life, birth, cycle = 0.;
  if (burst) {
    // Thrown off the key as it lands.
    life = .45 + .55 * a.x;
    birth = press + .03 * a.y;
  } else {
    // A steady plume while the key is down.
    life = 1.3 + 1.1 * a.x;
    float phase = a.y;
    float last = floor((min(release, 1e5) + AFTER - press) / life - phase);
    cycle = min(floor((uTime - press) / life - phase), last);
    birth = press + (cycle + phase) * life;
    if (cycle < 0.) { gl_Position = hidden(); return; }
  }
  float age = uTime - birth;
  if (age < 0. || age > life) { gl_Position = hidden(); return; }
  vec4 s = hash4(vec3(i + 17. * cycle, slot, 9.7));
  float halfWidth = aNote.z, seed = aNote.w * 40.;
  vec3 foot = vec3(aNote.x + (s.x - .5) * 2. * halfWidth, aNote.y + .002, BACK + (s.y - .5) * .01);
  vec3 p;
  float t = age / life;
  if (burst) {
    vec3 dir = normalize(vec3((s.x - .5) * 1.6, .55 + s.y, (s.z - .5) * 1.2));
    float speed = .2 + .4 * s.w;
    float drag = (1. - exp(-age * 3.)) / 3.;
    p = foot + dir * speed * drag + vec3(0., -.12 * age * age, 0.);
  } else {
    // Each key's sparks follow one curling wisp, wider and slower as they climb.
    float y = (.12 + .2 * s.z) * age * (1. - .3 * t);
    // Two strands to a wisp, crossing as they climb.
    float strand = step(.6, s.y) * 2.1;
    float sway = (.03 * sin(y * 10. + seed + strand - uTime * .55) + .012 * sin(y * 27. + seed * 2.3 + uTime * .9)) * smoothstep(0., .25, y);
    float spread = .0015 + .045 * y;
    float deep = .02 * sin(y * 8. + seed * 1.7 + strand);
    p = foot + vec3(sway + (s.w - .5) * spread * 2., y, deep + (s.x - .5) * spread);
  }
  vStar = step(.93, s.z);
  float twinkle = .45 + .55 * pow(.5 + .5 * sin(uTime * (7. + 14. * s.y) + s.x * 40.), 2.);
  vLight = smoothstep(0., .06, age) * (1. - smoothstep(burst ? .2 : .45, 1., t)) * twinkle * (burst ? 1.4 : 1.);
  // Keep each spark at least a pixel and a half across, dimming it instead.
  vec4 view = viewMatrix * vec4(p, 1.);
  float radius = (.0009 + .001 * s.w) * (1. + 2.4 * vStar);
  float pixels = radius * projectionMatrix[1][1] * uPixels / max(-view.z, .05);
  float grow = max(1., 1.5 / max(pixels, .001));
  vLight /= grow * grow;
  int corner = gl_VertexID;
  vLocal = vec2(corner == 0 || corner == 3 ? -1. : 1., corner < 2 ? -1. : 1.) * (vStar > .5 ? 4. : 2.);
  view.xy += vLocal * radius * grow;
  gl_Position = projectionMatrix * view;
}`

const SPARK_FRAGMENT = `
uniform vec3 uTint;
varying vec2 vLocal;
varying float vLight;
varying float vStar;
void main() {
  float r2 = dot(vLocal, vLocal);
  float dot_ = exp(-r2 * 2.2);
  float cross_ = vStar * (exp(-abs(vLocal.x) * 9.) * exp(-abs(vLocal.y) * 1.4) + exp(-abs(vLocal.y) * 9.) * exp(-abs(vLocal.x) * 1.4)) * .5;
  vec3 light = mix(uTint, vec3(1.), .55) * (dot_ * 1.6 + cross_) * vLight;
  gl_FragColor = vec4(light, 0.);
}`
