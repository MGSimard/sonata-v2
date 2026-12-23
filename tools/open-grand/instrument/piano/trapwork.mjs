// What the sustain pedal moves, as one matrix for each part of it. `trapMotion` has the same movements for a shader.
import { Matrix4 } from "../../../../src/graphics/space.ts"
import { legCut } from "../stance.mjs"
import { axle, bankAngle, bankOrigin, contact, liftPivot, pitman, postArm, sustainStroke, trayRest } from "./trap-motion.mjs"

const turnedAt = (angle, x, y) => new Matrix4().makeRotationZ(angle).multiply(new Matrix4().setPosition(-x, -y, 0)).premultiply(new Matrix4().setPosition(x, y, 0))
/** Moves everything by as much as its height, or its distance from the pivot, is off the plane where it stays. */
const sheared = (elements) => Object.assign(new Matrix4(), { elements })

// The tray, the underlevers and the posts share one slanted line.
const c = Math.cos(bankAngle), s = Math.sin(bankAngle)
const bank = sheared([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, bankOrigin[0], 0, bankOrigin[1], 1]), level = bank.clone().invert()
const inBank = matrix => matrix.multiply(level).premultiply(bank)

/** `depth` is how far the pedal is down and `lift` how far that lifts the dampers, both from 0 to 1. */
export function trapwork(depth, lift) {
  const { angle, trap, stroke } = sustainStroke(depth, lift), t = Math.sin(trap)
  const lean = .124 * (1 - Math.cos(stroke)) / (.492 - legCut)
  // The pitman stands between the lever and the tray, and leans as they turn.
  const across = axle[0] - .011 * Math.cos(angle) + .024 * Math.sin(angle) - contact
  const arm = [pitman[0] - liftPivot, .017], low = [liftPivot + Math.cos(trap) * arm[0] - Math.sin(trap) * arm[1], .557 + Math.sin(trap) * arm[0] + Math.cos(trap) * arm[1]]
  const long = pitman[1] - .574, x = (pitman[0] + c * across - low[0]) / long, y = (axle[1] - .011 * Math.sin(angle) - .024 * Math.cos(angle) - low[1]) / long, z = s * across / long
  const flat = Math.hypot(x, y), [a, b] = [y / flat, -x / flat]
  const leaning = sheared([a, b, 0, 0, x, y, z, 0, b * z, -a * z, a * y - b * x, 0, ...low, .088, 1]).multiply(new Matrix4().setPosition(-pitman[0], -.574, -.088))
  // The spring's foot rides on the lever and its top stays.
  const middle = .61 - liftPivot, height = .63455 - .569
  return {
    pedal: turnedAt(stroke, .385, .055 + legCut),
    rod: sheared([1, 0, 0, 0, lean, 1, 0, 0, 0, 0, 1, 0, -.547 * lean, .124 * Math.sin(stroke), 0, 1]),
    lever: turnedAt(trap, liftPivot, .557), pitman: leaning,
    spring: sheared([1, .5 * t, 0, 0, 0, 1 - middle * t / height, 0, 0, 0, 0, 1, 0, 0, (.63455 / height - .5) * middle * t - .5 * liftPivot * t, 0, 1]),
    tray: inBank(turnedAt(angle - trayRest, ...axle)),
  }
}

/** One note's underlever and the post its damper stands on. `lift` is how far the damper is up, from 0 to 1. */
export function underlever(lift) {
  const rise = .005 * lift, t = -Math.asin(rise / postArm), aside = postArm * (1 - Math.cos(t)) / .022
  return { lever: inBank(turnedAt(t, ...axle)), post: inBank(sheared([1, 0, 0, 0, -aside, 1, 0, 0, 0, 0, 1, 0, .745 * aside, rise, 0, 1])) }
}
