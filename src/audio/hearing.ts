/** Where the player listens from, in metres, and the way they face: 0 is toward the piano's far side, right is positive. */
export interface Ears { x: number; y: number; z: number; yaw: number }

/**
 * How something on the water sounds from there. `reach` is the distance at which it has lost half its strength.
 * `clear` drops from 1 for sounds that are far away or behind.
 */
export function hear(ears: Ears, x: number, z: number, reach: number) {
  const dx = x - ears.x, dz = z - ears.z
  const flat = Math.hypot(dx, dz), distance = Math.hypot(flat, ears.y)
  const right = dx * Math.cos(ears.yaw) + dz * Math.sin(ears.yaw)
  const ahead = dx * Math.sin(ears.yaw) - dz * Math.cos(ears.yaw)
  // Right beside the listener, a sound surrounds them instead of sitting to one side.
  const side = right / Math.max(flat, 2.5)
  const behind = Math.max(0, -ahead / Math.max(flat, 2.5))
  return { pan: side * 0.85, gain: reach / (reach + distance), clear: (1 - 0.45 * behind) * (0.4 + 0.6 * reach / (reach + distance)) }
}
