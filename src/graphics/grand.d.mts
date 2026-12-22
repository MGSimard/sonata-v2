import type { DataTexture } from "three"
export const trapMotion: string
export const legCut: number
export const sharpFront: number
export const middles: number[]
export const tops: number[]
export function isSharp(key: number): boolean
export function dipAt(key: number, z: number, presses: Float32Array, time: number): number
export function pedalDrop(z: number, presses: Float32Array, time: number): number
export function mechanism(parts: string[], presses: Float32Array): {
  pose: DataTexture
  notes: Float32Array
  pedal: { value: number }
  update(time: number): void
}
