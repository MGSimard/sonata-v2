import { MeshoptSimplifier as Simplifier } from "meshoptimizer/simplifier"
import type { Made, Model } from "./detail"

/** How far each version may be off. Models are about a metre large, so this is in metres. */
const ERRORS = [.0005, .001, .002, .004, .008]
/** Tilting a normal counts like moving a point this far away from it. With less, lacquer mirrors its surroundings dented. */
const REACH = .75

const send = (made: Made, transfer: Transferable[] = []) => postMessage(made, { transfer })

onmessage = async ({ data: { id, model } }: MessageEvent<{ id: number; model: Model }>) => {
  await Simplifier.ready
  const { position, normal, apart, index, parts } = model, count = position.length / 3, wide = normal.length / count, unit = normal instanceof Float32Array ? 1 : 1 / 32767
  const normals = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) normals[i * 3 + k] = normal[i * wide + k]! * unit

  const first = Simplifier.generatePositionRemap(position, 3), seams = new Uint8Array(count)
  first.forEach((one, i) => {
    if (one !== i && apart.some(values => { const each = values.length / count; for (let k = 0; k < each; k++) if (values[i * each + k] !== values[one * each + k]) return true; return false })) seams[one] = 2
  })
  first.forEach((one, i) => { seams[i] = seams[one]! })

  const pieces = parts.map(([from, to]) => {
    const corners: Uint32Array = Uint32Array.from(index.subarray(from * 3, to * 3)), low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9]
    for (const i of corners) for (let k = 0; k < 3; k++) {
      const v = position[i * 3 + k]!
      if (v < low[k]!) low[k] = v
      if (v > high[k]!) high[k] = v
    }
    // The simplifier measures normals against the size of what it is given.
    return { corners, weight: REACH / Math.max(...high.map((v, k) => v - low[k]!)) }
  })
  let was = 0, sent = index.length
  for (const error of ERRORS) {
    for (const piece of pieces) {
      const { corners, weight } = piece
      piece.corners = Simplifier.simplifyWithAttributes(corners, position, 3, normals, 3, [weight, weight, weight], seams, 0, error - was, ["Sparse", "ErrorAbsolute", "Prune", "Permissive"])[0]
    }
    was = error
    const total = pieces.reduce((sum, { corners }) => sum + corners.length, 0)
    // One that saves little isn't worth its memory.
    if (total > sent * .85) continue
    sent = total
    const all = new Uint32Array(total), runs: Model["parts"] = []
    let at = 0
    for (const { corners } of pieces) {
      all.set(corners, at)
      runs.push([at / 3, (at += corners.length) / 3])
    }
    send({ id, level: { error, index: all, runs } }, [all.buffer])
  }
  send({ id })
}
