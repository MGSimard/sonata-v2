import {
  DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial,
  Vector3,
} from "three"
import { HIGHEST_NOTE, isSharp, LOWEST_NOTE } from "../engine/keymap"
import { smooth } from "./palette"

// Seconds of playing, then the time the sky takes to warm and cool.
const PASSAGE = 30, RISE = 10, RETURN = 12, REST = 45
const GAP = 2, QUIET = 4.5, STAY = 65

/** The window and every Stem, including those already held, see the same dawn. */
export class AfterHoursMusic {
  readonly dawn = { value: 0 }
  readonly tint = { value: MOONLIGHT.clone() }
  readonly seated = { value: false }
  readonly beams: Mesh<InstancedBufferGeometry, ShaderMaterial>
  #presses: InstancedBufferAttribute
  #held = new Set<number>()
  #lastRelease = -Infinity
  #passage = 0
  #last = 0
  #sunrise?: number
  #return?: number
  #readyAt = 0

  constructor(presses: Float32Array, time: { value: number }) {
    // Share the action's physical key times. The last two values belong to the pedal.
    this.#presses = new InstancedBufferAttribute(presses.subarray(0, -2), 3).setUsage(DynamicDrawUsage)
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute("aKey", keyboard())
    geometry.setAttribute("aPress", this.#presses)
    geometry.setIndex([0, 1, 2, 2, 3, 0])
    geometry.instanceCount = this.#presses.count
    this.beams = new Mesh(geometry, new ShaderMaterial({
      uniforms: { uTime: time, uTint: this.tint, uSeated: this.seated },
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, premultipliedAlpha: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    }))
    this.beams.frustumCulled = false
    this.beams.renderOrder = 10
  }

  press(id: number, time: number) {
    if (!this.#held.size && time - this.#lastRelease > GAP) this.#last = time
    this.#held.add(id)
    this.#presses.needsUpdate = true
  }

  release(id: number, time: number) {
    this.#held.delete(id)
    this.#lastRelease = time
    this.#presses.needsUpdate = true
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
const OCTAVE = [8.5, 23.15, 37.35, 51.55, 66.2, 83.2, 97.58, 111.05, 124.51, 137.6, 150.69, 165.65]
function keyboard() {
  const keys = []
  for (let note = LOWEST_NOTE; note <= HIGHEST_NOTE; note++) {
    const sharp = isSharp(note)
    const mm = (Math.floor(note / 12) - 5) * 174.3 - 74.7 + OCTAVE[note % 12]!
    const x = note === LOWEST_NOTE ? -.635 : note === HIGHEST_NOTE ? .635 : mm / 1000
    keys.push(x, sharp ? .767 : .754, sharp ? .0052 : .0075)
  }
  return new InstancedBufferAttribute(new Float32Array(keys), 3)
}

const VERTEX = `
attribute vec3 aKey, aPress;
uniform float uTime;
uniform bool uSeated;
varying vec2 vBeam;
varying float vLength, vFade, vSeed, vLift;
void main() {
  float age = uTime - aPress.x, released = max(0., uTime - aPress.y);
  if (age < 0. || released >= .85 || aPress.z <= 0.) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  // Even a short tap catches the light. After release both ends travel together.
  float held = max(0., age - released);
  vLength = .053 + .88 * (1. - exp(-.42 * held));
  vLift = .32 * released;
  vFade = (1. - smoothstep(.04, .85, released)) * mix(.42, 1., smoothstep(0., .055, age));
  vSeed = float(gl_InstanceID);
  float across = gl_VertexID == 0 || gl_VertexID == 3 ? -2.4 : 2.4;
  float height = gl_VertexID < 2 ? 0. : vLength;
  vBeam = vec2(across, height);
  // Keep the shaft vertical when orbiting, with its foot fixed on the key.
  vec3 base = vec3(aKey.x, aKey.y, .043);
  vec3 right = normalize(vec3(cameraPosition.z - base.z, 0., base.x - cameraPosition.x));
  vec3 p = base + right * across * aKey.z + vec3(0., height + vLift, 0.);
  if (uSeated) {
    // Looking down the keyboard, keep the slits parallel like light through blinds.
    // Ease out the perspective correction when the player turns to the side.
    float depth = -(viewMatrix * vec4(base, 1.)).z;
    float tilt = max(0., viewMatrix[1].z) * smoothstep(.48, .76, viewMatrix[2].z);
    p.x *= 1. - tilt * (height + vLift) / max(depth, .45);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`

const FRAGMENT = `
uniform vec3 uTint;
uniform float uTime;
varying vec2 vBeam;
varying float vLength, vFade, vSeed, vLift;

// Dust drifts through the shaft independently of how fast the tip rises.
float dust(vec2 p) {
  vec2 cell = floor(p);
  vec3 h = fract(vec3(cell.xyx) * vec3(.1031, .1030, .0973));
  h += dot(h, h.yzx + 33.33);
  h = fract((h.xxy + h.yzz) * h.zyx);
  vec2 d = fract(p) - (.24 + .52 * h.xy);
  float r = max(.055, .55 * fwidth(p.x));
  return smoothstep(.53, 1., h.z) * exp(-dot(d,d) / (r*r)) * min(1., .08 / r);
}
void main() {
  float x = abs(vBeam.x), y = vBeam.y;
  float edge = min(.65, .06 + .62 * fwidth(x));
  float slit = 1. - smoothstep(1. - edge, 1. + edge, x);
  float rim = 1. - smoothstep(0., .12 + edge, abs(x - .93));
  float tip = 1. - smoothstep(vLength * .53, vLength, y);
  float foot = exp(-54. * (y + vLift));
  float veil = exp(-1.12 * x*x);
  float fade = tip * vFade * mix(smoothstep(0., .055, y), 1., exp(-85. * vLift));
  vec2 p = vec2(vBeam.x, (y + vLift) * 120.) + vSeed * 27.;
  p += vec2(.16 * sin(uTime * .6 + vSeed + y * 28.), -uTime * .86);
  float mote = dust(p) * slit;
  float body = slit * (.235 + .035 * (1. - x*x)) + .145 * rim + .086 * veil;
  float light = (body + foot * (.16 * slit + .30 * veil) + .48 * mote) * fade;
  gl_FragColor = vec4(mix(uTint, vec3(1.), .24 * foot + .35 * mote) * light, .57 * body * fade);
}`
