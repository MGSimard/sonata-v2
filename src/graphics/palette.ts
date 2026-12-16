/** Display-encoded, as the sky is painted. */
export type Tint = readonly [number, number, number]

export const IRIS: Tint = [.50, .38, 1.]
export const ICE: Tint = [.45, .80, 1.]
export const ROSE: Tint = [1., .42, .66]
export const GOLD: Tint = [1., .74, .42]
export const PEARL: Tint = [.96, .90, 1.]

export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
export const smooth = (from: number, to: number, x: number) => {
  const t = clamp01((x - from) / (to - from))
  return t * t * (3 - 2 * t)
}
export const blend = (a: Tint, b: Tint, t: number): Tint => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const linear = (c: Tint): Tint => [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2]
/** Anywhere between minus and plus `reach`. */
export const jitter = (reach = 1) => (Math.random() * 2 - 1) * reach
export const between = (from: number, to: number) => mix(from, to, Math.random())
