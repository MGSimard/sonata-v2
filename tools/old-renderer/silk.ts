import { InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, Group, type Mesh } from "three"
import type { Tint } from "../../src/graphics/palette"
import { ROUTE, type Routes } from "./routes"
import { translucent, type Surroundings } from "./translucent"

// Translucent cloth, woven from threads of light. Each note draws one ribbon of it out of the
// strings; a run weaves several together.

export const THREADS = 96
export const RIBBONS = 2

export interface Cloth {
  row: number
  /** Metres along the route. */
  total: number; head: number; tail: number
  from: Tint; to: Tint
  width: number; alpha: number; seed: number
  /** How much of it has burnt away, from the tail. */
  burnt: number
}

const INPUTS = `
in vec3 position; in vec2 aPart; in vec4 aSpan, aFrom, aTo; in vec2 aLook;
out vec3 W, U; flat out vec3 vFrom, vTo; flat out vec4 vLook; flat out vec2 vWeave;
${ROUTE}
// Lays a point of the cloth across its route, turning with the cloth's own length.
void lay(float s, float u, float wide, float angle, float bow, vec2 away) {
  vec3 p, way, up; route(aSpan.x, mix(aSpan.w, aSpan.z, s), aSpan.y, p, way, up);
  vec3 side = cross(way, up), a = side * cos(angle) + up * sin(angle), b = up * cos(angle) - side * sin(angle);
  W = p + side * away.x + up * away.y + a * u * wide + b * bow * wide;
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.);
}`

const NOTE_VERTEX = `${INPUTS}
void main() {
  float u = position.x, s = position.y, part = aPart.x, sd = aLook.y * 17., span = aSpan.z - aSpan.w, m = (1. - s) * span, w = aFrom.w;
  float taper = w * pow(sin(3.1416 * min(.985, .04 + s * .93)), .55) * (.78 + .32 * sin(m * 1.3 + sd));
  float drift = uTime * .55, open = min(1., .35 + span * .25);
  vFrom = aFrom.rgb; vTo = aTo.rgb; vLook = vec4(aLook.x, aTo.w, aLook.y, 1.); vWeave = vec2(.8, .12);
  U = vec3(u, s, -m);
  if (part < .5) {
    float bow = .55 * (sin(u * 2.1 + m * .9 + sd + drift) * .5 + .25 * sin(u * 4.3 - m * 1.4 + sd * 2. - drift));
    lay(s, u, taper, sd + 1.25 * m + .5 * sin(m * 1.1 + sd * 4.) + drift * .8, bow, vec2(sin(m * 1.1 - drift * 2. + sd), cos(m * .8 - drift * 1.6 + sd)) * .14 * smoothstep(0., .2, s));
  } else {
    // Two stray filaments keep it company.
    vTo = mix(vTo, vec3(.96,.90,1.), .5); vLook.x *= .9; vLook.z += part * .31; vWeave.x = .3;
    float wide = .007 + .010 * taper / w, q = part * 3. + sd;
    lay(s, u, wide, 0., 0., w * open * smoothstep(0., .12, s) * vec2((.8 + .4 * part) * sin(m * 1.6 + q + drift), cos(m * 1.25 + q * .7 - drift)));
  }
}`

const RIBBON_VERTEX = `${INPUTS}
const vec3 FROM[3] = vec3[3](vec3(1.,.60,.34), vec3(1.,.44,.62), vec3(1.,.62,.70)), TO[3] = vec3[3](vec3(.96,.40,.74), vec3(.46,.46,1.), vec3(.40,.74,1.));
void main() {
  float u = position.x, s = position.y, part = aPart.x, span = aSpan.z - aSpan.w, m = (1. - s) * span, flow = uTime * .9;
  float breathe = aFrom.w * (.35 + .65 * smoothstep(0., .18, s) * (1. - .55 * smoothstep(.82, 1., s))) * min(1., .25 + span * .12);
  U = vec3(u, s, -m); vLook = vec4(aLook.x, aTo.w, aLook.y + part * .21, .5);
  if (part < 2.5) {
    int i = int(part + .5); float phase = part / 3. * 6.2832, turn = m * .36 + phase - flow;
    vFrom = FROM[i]; vTo = TO[i]; vWeave = vec2(1.5, 0.);
    float bow = .7 * (sin(u * 2.1 + m * .12 + part * 3. + flow * .7) * .5 + .25 * sin(u * 4.3 - m * .17 - flow));
    lay(s, u, (1.05 - .17 * part) * breathe, phase + .30 * m + .5 * sin(m * .13 + part * 2.) - flow * .4, bow, .55 * breathe * vec2(cos(turn), sin(turn)));
  } else {
    float i = part - 3., r = (1.05 + .35 * sin(i * 2.1 + m * .25)) * breathe, q = m * (.28 + i * .02) + i * 1.7 - flow * 1.3;
    vFrom = vec3(1.,.74,.42); vTo = vec3(.80,.80,1.); vWeave = vec2(.2, 0.); vLook.w = .6;
    lay(s, u, .013, 0., 0., r * vec2(cos(q), sin(q)));
  }
}`

const FRAGMENT = `
in vec3 W, U; flat in vec3 vFrom, vTo; flat in vec4 vLook; flat in vec2 vWeave;
void main() {
  if (W.y < 0.) discard;
  float u = U.x, s = U.y, along = U.z, burnt = vLook.x, seed = vLook.z, lines = vWeave.x;
  vec3 n = normalize(cross(dFdx(W), dFdy(W))), eye = normalize(W - cameraPosition);
  float facing = abs(dot(n, eye)), thick = min(1. / max(facing, .12), 5.);
  float left = s * 1.25 + texture(uNoise, vec2(u * .35, along * .16) + seed).r * .42 - .1 - burnt * 1.35;
  if (burnt > 0. && left < 0.) discard;
  vec3 tint = mix(vFrom, vTo, smoothstep(.0, 1., s));
  // Threads: fine, uneven, never quite parallel.
  float drift = (texture(uNoise, vec2(along * .045, seed)).r - .5) * .35;
  float t1 = texture(uNoise, vec2(u * .42 * lines + drift, along * .012 + seed)).r;
  float t2 = texture(uNoise, vec2(u * .95 * lines - drift * 1.4, along * .021 + seed * 1.7)).g;
  float threads = smoothstep(.50, .74, t1) * .65 + smoothstep(.54, .70, t2) * .75;
  float e = 1. - abs(u), w = fwidth(u), hem = 1. - smoothstep(.0, max(.030, 1.4 * w), e);
  float soft = smoothstep(0., .25, e) * .6 + .4;
  float ends = smoothstep(1., .93, s) * smoothstep(0., .03, s), young = smoothstep(.45, 1., s);
  float a = 1. - exp(-(.20 + vWeave.y + .50 * threads) * thick * soft * 1.2);
  a = max(a, hem * .62) * vLook.y * ends;
  vec3 c = tint * (.80 + .42 * threads) + (tint * .55 + .45) * (hem * .42 + threads * threads * .26 + .05 * (thick - 1.));
  c += (tint * .5 + .6) * young * young * .5 * vLook.w;
  // It comes apart the way the crystals did: raggedly, behind a hot edge.
  float burn = step(.001, burnt) * (1. - smoothstep(0., .055, left));
  c = mix(c, tint * 1.5 + vec3(.75), burn); a = max(a, burn * .95 * vLook.y);
  vec3 shown = atmosphere(c, W - cameraPosition);
  o = vec4(shown * a, a * (cameraPosition.y < 0. ? 1. : .62));
}`

/** Draws whichever cloths it is given, anew each frame. */
class Loom {
  readonly mesh: Mesh
  #geometry: InstancedBufferGeometry
  #data: Record<"aSpan" | "aFrom" | "aTo" | "aLook", InstancedBufferAttribute>

  constructor(sheets: { steps: number; across: number }[], most: number, vertex: string, routes: Routes, around: Surroundings, order: number) {
    const position: number[] = [], part: number[] = [], index: number[] = []
    sheets.forEach(({ steps, across }, sheet) => {
      const base = position.length / 3
      for (let i = 0; i <= steps; i++) for (let j = 0; j <= across; j++) {
        position.push(j / across * 2 - 1, i / steps, 0)
        part.push(sheet, 0)
        if (i && j) { const k = base + i * (across + 1) + j; index.push(k - across - 2, k - across - 1, k, k - across - 2, k, k - 1) }
      }
    })
    const geometry = this.#geometry = new InstancedBufferGeometry()
    geometry.setAttribute("position", new Float32BufferAttribute(position, 3))
    geometry.setAttribute("aPart", new Float32BufferAttribute(part, 2))
    geometry.setIndex(index)
    const live = (size: number) => new InstancedBufferAttribute(new Float32Array(most * size), size)
    this.#data = { aSpan: live(4), aFrom: live(4), aTo: live(4), aLook: live(2) }
    for (const [name, attribute] of Object.entries(this.#data)) geometry.setAttribute(name, attribute)
    geometry.instanceCount = 0
    this.mesh = translucent(geometry, vertex, FRAGMENT, around, { uRoutes: { value: routes.texture } }, order)
  }

  draw(cloths: Cloth[]) {
    const { aSpan, aFrom, aTo, aLook } = this.#data
    cloths.forEach((c, i) => {
      aSpan.setXYZW(i, c.row, c.total, c.head, c.tail)
      aFrom.setXYZW(i, ...c.from, c.width)
      aTo.setXYZW(i, ...c.to, c.alpha)
      aLook.setXY(i, c.burnt, c.seed)
    })
    this.#geometry.instanceCount = cloths.length
    this.mesh.visible = cloths.length > 0
    if (cloths.length) for (const attribute of Object.values(this.#data)) attribute.needsUpdate = true
  }
}

export class Silk {
  readonly group = new Group()
  #notes: Loom
  #ribbons: Loom

  constructor(routes: Routes, around: Surroundings) {
    this.#notes = new Loom([{ steps: 110, across: 10 }, { steps: 110, across: 1 }, { steps: 110, across: 1 }], THREADS, NOTE_VERTEX, routes, around, 50)
    const thread = { steps: 520, across: 1 }
    this.#ribbons = new Loom([...Array(3).fill({ steps: 520, across: 16 }), ...Array(5).fill(thread)], RIBBONS, RIBBON_VERTEX, routes, around, 51)
    this.group.add(this.#notes.mesh, this.#ribbons.mesh)
  }

  draw(notes: Cloth[], ribbons: Cloth[]) {
    this.#notes.draw(notes)
    this.#ribbons.draw(ribbons)
  }
}
