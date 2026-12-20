import { DataTexture, FloatType, Matrix4, RGBAFormat, MathUtils } from "three"
import { createStackCompanion } from "../../tools/open-grand/action/scene.mjs"
import { stateAt, strike } from "../../tools/open-grand/action/action.mjs"
import { keyMotion, balanceHeight, register } from "../../tools/open-grand/instrument/register.mjs"
import { trapMotion } from "../../tools/open-grand/instrument/piano/trap-motion.mjs"

export { trapMotion }

// Pose the reconstructed meshes with the original mechanism. A row holds the
// change from the assembled rest transform, in the instrument's native frame.
export function mechanism(parts, presses) {
  const data = new Float32Array(parts.length * 16)
  const pose = new DataTexture(data, 4, parts.length, RGBAFormat, FloatType)
  const notes = new Float32Array(88 * 4)
  const pedal = { value: 0 }
  const stack = createStackCompanion()
  const rows = new Map(parts.map((name, i) => [name, i * 16]))
  const matrix = new Matrix4()
  for (const offset of rows.values()) matrix.toArray(data, offset)
  function row(name) {
    const offset = rows.get(name)
    if (offset === undefined) throw Error("Missing reconstructed part " + name)
    return offset
  }
  const pad = n => String(n).padStart(3, "0")
  const rank = Array.from({length: 88}, (_, i) => {
    const midi = i + 21
    const { transform, headWidth } = register(i)
    const { pivot, angle } = keyMotion(i)
    stack.head.scale.x = headWidth
    stack.update(midi, stateAt(midi, 80, -1))
    const joints = [...stack.root.children, stack.head].map(anchor => {
      let name = anchor.name.toLowerCase() + " " + pad(i + 1)
      if (anchor.name === "Spring") name += anchor === stack.root.children.find(a => a.name === "Spring") ? " A" : " B"
      if (anchor === stack.head) name = i < 20 ? "bass head " + pad(i+1) : "hammer head " + pad(i-19)
      const inverse = new Matrix4().multiplyMatrices(transform, anchor.matrixWorld).invert()
      return { anchor, inverse, offset: row("Action " + name) }
    })
    const key = row(parts.find(n => n.startsWith("Key " + pad(midi) + " ")))
    const damper = rows.get(parts.find(n => n.startsWith("Damper " + pad(midi) + " ")))
    const wires = parts.filter(n => n.endsWith(" MIDI " + midi)).map(row)
    return { midi, transform, headWidth, joints, key, pivot, angle, damper, wires, previous: null }
  })
  // The bottom row carries highlight and wire deflection, leaving xyz affine.
  function update(time) {
    const depth = MathUtils.smoothstep(time - presses[265], 0, .09)
    pedal.value = presses[264] > 0 ? depth : 1 - depth
    const lift = Math.max(0, (pedal.value - .14) / .86)
    for (const [i, part] of rank.entries()) {
      const { midi, key, damper, pivot, angle, transform, joints, wires, previous } = part
      const start = presses[3*i], held = presses[3*i+1] - start, velocity = presses[3*i+2]
      const elapsed = time - start
      const state = stateAt(midi, velocity || 80, velocity > 0 ? elapsed : -1, held, lift)
      notes[4*i+1] = state.damper
      if (damper !== undefined) data[damper+13] = .005 * state.damper
      if (velocity > 0) {
        const t = elapsed - strike(midi,velocity).delay
        const decay = Math.max(0,elapsed-held) * (1-state.damper) * (damper === undefined ? 0 : 38)
        const amplitude = t < 0 ? 0 : .00065 * velocity/80 * Math.exp(-2*t-decay)
        for (const [j, offset] of wires.entries()) data[offset+7] = amplitude * Math.sin(t * (113 + i*2 + j*3))
      }
      if (previous && previous.key === state.key && previous.hammer === state.hammer && previous.jackHold === state.jackHold) continue
      part.previous = state
      const q = angle * state.key, c = Math.cos(q), s = Math.sin(q)
      matrix.makeRotationZ(q).setPosition(pivot*(1-c)+balanceHeight*s, balanceHeight*(1-c)-pivot*s, 0).toArray(data,key)
      data[key+3] = state.key
      stack.head.scale.x = part.headWidth
      stack.update(midi,state)
      for (const {anchor, inverse, offset} of joints)
        matrix.multiplyMatrices(transform,anchor.matrixWorld).multiply(inverse).toArray(data,offset)
    }
    pose.needsUpdate = true
  }
  update(0)
  return { pose, notes, pedal, update }
}
