import type { DataTexture } from "three"
export const trapMotion: string
export const legCut: number
export function mechanism(parts: string[], presses: Float32Array): {
  pose: DataTexture
  notes: Float32Array
  pedal: { value: number }
  update(time: number): void
}
