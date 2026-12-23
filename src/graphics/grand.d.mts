export const legCut: number
export const sharpFront: number
export const middles: number[]
export const tops: number[]
export function isSharp(key: number): boolean
export function dipAt(key: number, z: number, presses: Float32Array, time: number): number
export function pedalDrop(z: number, presses: Float32Array, time: number): number
export function trapPart(tag: number): string | undefined
export const trapParts: string[]
export function mechanism(parts: string[], presses: Float32Array): {
  /** A matrix for each part, column by column. The bottom row holds how far a key is down and how far a string swings. */
  pose: Float32Array<ArrayBuffer>
  /** Moves the parts to where they are at `time`. Returns whether any of them moved. */
  update(time: number): boolean
}
