import { companion } from "../../tools/open-grand/action/companion.mjs"
import { stateAt, strike } from "../../tools/open-grand/action/action.mjs"
import { keyMotion, balanceHeight, register, keyLevel, naturalTop, sharpStep } from "../../tools/open-grand/instrument/register.mjs"
import { sustainStroke } from "../../tools/open-grand/instrument/piano/trap-motion.mjs"
import { trapwork, underlever } from "../../tools/open-grand/instrument/piano/trapwork.mjs"
import { legCut } from "../../tools/open-grand/instrument/stance.mjs"
import { smooth } from "./palette.ts"
import { Matrix4 } from "./space.ts"

export { legCut }

// Where the keys are for a hand, in the Scene's metres. `middles` and `tops` run from A0, at rest. The sharps end in front at
// `sharpFront` and stand off the gaps between the naturals by the step they take in each octave.
const natural = 1.225 / 52, step = [0, -.0017, 0, .0017, 0, 0, -.0019, 0, 0, 0, .0012, 0]
export const sharpFront = .1035
export const isSharp = i => [1, 3, 6, 8, 10].includes((i + 21) % 12)
let white = -1
export const middles = Array.from({ length: 88 }, (_, i) => isSharp(i) ? (white - 25) * natural + step[(i + 21) % 12] : (++white - 25.5) * natural)
export const tops = middles.map((x, i) => (naturalTop + keyLevel(i, x).rise + (isSharp(i) ? sharpStep : 0)) / 1000 - legCut)
/** How far a key is down where a finger touches it, `z` out from the keyboard's hidden end. */
export function dipAt(i, z, presses, time) {
  const start = presses[3*i], held = presses[3*i+1] - start, velocity = presses[3*i+2], { pivot, angle } = keyMotion(i)
  return velocity > 0 ? (z - .2 + pivot) * Math.sin(angle * stateAt(i + 21, velocity, time - start, held).key) : 0
}

/** How far the sustain pedal is down, from 0 to 1. */
const pedalAt = (presses, time) => {
  const depth = smooth(0, .09, time - presses[265])
  return presses[264] > 0 ? depth : 1 - depth
}
const lifted = depth => Math.max(0, (depth - .14) / .86)

/** How far the top of the sustain pedal has gone down at a distance from the keyboard's hidden end. */
export function pedalDrop(z, presses, time) {
  const depth = pedalAt(presses, time)
  return (z + .185) * Math.sin(sustainStroke(depth, lifted(depth)).stroke)
}

/** What the reconstruction calls one of a note's bodies. */
function nameOf(body, i) {
  const pad = n => String(n).padStart(3, "0")
  if (body === "head") return i < 20 ? "bass head " + pad(i + 1) : "hammer head " + pad(i - 19)
  return body.startsWith("spring") ? `spring ${pad(i + 1)}${body.slice(6)}` : `${body} ${pad(i + 1)}`
}

const TRAPS = { 3: "pedal", 4: "rod", 5: "lever", 6: "pitman", 8: "tray", 14: "spring" }
/** The part that a vertex belongs to by its negative tag, which names a piece of the pedal's mechanism. Undefined if Sonata never moves it. */
export function trapPart(tag) {
  const mode = Math.floor(-tag / 128), which = -tag % 128
  if (mode === 9) return "Underlever " + which
  if (mode === 10 || mode === 12) return "Post " + which
  return mode === 8 || which === 2 ? TRAPS[mode] : undefined
}
/** What the pedal moves apart from the grand's own list of parts. */
export const trapParts = [...Object.values(TRAPS), ...Array.from({ length: 71 }, (_, i) => ["Underlever " + (i + 21), "Post " + (i + 21)]).flat()]

// Pose the reconstructed meshes with the original mechanism. A row holds the
// change from the assembled rest transform, in the instrument's native frame.
export function mechanism(parts, presses) {
  const pose = new Float32Array(parts.length * 16)
  const rows = new Map(parts.map((name, i) => [name, i * 16]))
  const matrix = new Matrix4()
  for (const offset of rows.values()) matrix.toArray(pose, offset)
  function row(name) {
    const offset = rows.get(name)
    if (offset === undefined) throw Error("Missing reconstructed part " + name)
    return offset
  }
  const rank = Array.from({length: 88}, (_, i) => {
    const midi = i + 21, pad = String(midi).padStart(3, "0")
    const { transform, headWidth } = register(i)
    const { pivot, angle } = keyMotion(i)
    const joints = Object.entries(companion(midi, stateAt(midi, 80, -1), headWidth)).map(([body, rest]) =>
      ({ body, inverse: rest.premultiply(transform).invert(), offset: row("Action " + nameOf(body, i)) }))
    const key = row(parts.find(n => n.startsWith("Key " + pad + " ")))
    const damper = rows.get(parts.find(n => n.startsWith("Damper " + pad + " ")))
    const wires = parts.filter(n => n.endsWith(" MIDI " + midi)).map(row)
    const lever = rows.get("Underlever " + midi), post = rows.get("Post " + midi)
    return { midi, transform, headWidth, joints, key, pivot, angle, damper, lever, post, wires, previous: null,
      restingSince: Infinity, start: 0, held: 0, velocity: 0 }
  })
  let previousLift, previousDepth
  // The bottom row carries highlight and wire deflection, leaving xyz affine.
  function update(time) {
    const depth = pedalAt(presses, time), lift = lifted(depth)
    let moved = depth !== previousDepth
    if (moved) for (const [name, trap] of Object.entries(trapwork(depth, lift))) trap.toArray(pose, row(name))
    previousDepth = depth
    for (let i = 0; i < rank.length; i++) {
      const part = rank[i]
      const start = presses[3*i], held = presses[3*i+1] - start, velocity = presses[3*i+2]
      if (time >= part.restingSince && lift === previousLift &&
          start === part.start && held === part.held && velocity === part.velocity) continue
      const { midi, key, damper, lever, post, pivot, angle, transform, joints, wires, previous } = part
      const elapsed = time - start
      const state = stateAt(midi, velocity || 80, velocity > 0 ? elapsed : -1, held, lift)
      if (damper !== undefined) {
        const height = Math.fround(.005 * state.damper)
        if (pose[damper+13] !== height) {
          moved = true
          pose[damper+13] = height
          const under = underlever(state.damper)
          under.lever.toArray(pose, lever)
          under.post.toArray(pose, post)
        }
      }
      let resting = velocity <= 0
      if (velocity > 0) {
        const t = elapsed - strike(midi,velocity).delay
        const decay = Math.max(0,elapsed-held) * (1-state.damper) * (damper === undefined ? 0 : 38)
        const amplitude = t < 0 ? 0 : .00065 * velocity/80 * Math.exp(-2*t-decay)
        // Wire heights are .87–.91 m. Below half a float32 step there,
        // adding the displacement cannot change the vertex position.
        resting = t >= 0 && state.phase === "Rest" && amplitude < 2 ** -26
        for (const [j, offset] of wires.entries()) {
          const displacement = resting ? 0 : Math.fround(amplitude * Math.sin(t * (113 + i*2 + j*3)))
          if (pose[offset+7] !== displacement) moved = true
          pose[offset+7] = displacement
        }
      }
      part.restingSince = resting ? time : Infinity
      part.start = start
      part.held = held
      part.velocity = velocity
      if (previous && previous.key === state.key && previous.hammer === state.hammer && previous.jackHold === state.jackHold) continue
      part.previous = state
      moved = true
      const q = angle * state.key, c = Math.cos(q), s = Math.sin(q)
      matrix.makeRotationZ(q).setPosition(pivot*(1-c)+balanceHeight*s, balanceHeight*(1-c)-pivot*s, 0).toArray(pose,key)
      pose[key+3] = state.key
      const bodies = companion(midi, state, part.headWidth)
      for (const { body, inverse, offset } of joints) bodies[body].premultiply(transform).multiply(inverse).toArray(pose, offset)
    }
    previousLift = lift
    return moved
  }
  update(0)
  return { pose, update }
}
