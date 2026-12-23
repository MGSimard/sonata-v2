import { Vector3 } from "./space"

/** Where the sakura stands on the water, and how many times larger it is than it was traced. */
export const SAKURA = [-1.8, -8.8] as const
export const SAKURA_SCALE = 1.5

/** The opening view's own directions. Routes are laid out in them so they compose well from there. */
const YAW = .86
const RIGHT = new Vector3(Math.cos(YAW), 0, -Math.sin(YAW))
const AWAY = new Vector3(-Math.sin(YAW), 0, -Math.cos(YAW))

/** Metres to the right, up and away from the piano, as seen from the opening view. */
export const at = (right: number, up: number, away: number) =>
  new Vector3(0, up, -.8).addScaledVector(RIGHT, right).addScaledVector(AWAY, away)

// The tree's own directions, in the metres it was traced in.
const ACROSS = new Vector3(.845, 0, -.535)
const TOWARD = new Vector3(.535, 0, .845)

export const crown = (across: number, up: number, toward: number) =>
  new Vector3(SAKURA[0], up * SAKURA_SCALE, SAKURA[1])
    .addScaledVector(ACROSS, across * SAKURA_SCALE).addScaledVector(TOWARD, toward * SAKURA_SCALE)

export function inTree(p: Vector3) {
  const x = (p.x - SAKURA[0]) / SAKURA_SCALE, z = (p.z - SAKURA[1]) / SAKURA_SCALE
  return { across: x * ACROSS.x + z * ACROSS.z, up: p.y / SAKURA_SCALE, toward: x * TOWARD.x + z * TOWARD.z }
}
