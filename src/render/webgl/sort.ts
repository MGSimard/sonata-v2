import type { Buffer } from "./things"

/** Numbers for each blossom. */
const LEAF = 12, BUCKETS = 1024
const counts = new Uint32Array(BUCKETS)

/** The blossom nearest first, as sort.wgsl does it. The first of its three steps does all the work here, and the last hands it over. */
export function sorting(step: string, at: Map<number, { buffer: Buffer }>) {
  const slots = at.get(2)?.buffer
  if (step === "scatter") return at.get(3)!.buffer.write(0, new Uint8Array(slots!.order!.buffer))
  if (step !== "count") return
  const leaves = new Float32Array(at.get(0)!.buffer.bytes!.buffer), [x, y, z, near] = new Float32Array(at.get(4)!.buffer.bytes!.buffer) as unknown as [number, number, number, number]
  const count = Math.floor(leaves.length / LEAF), order = slots!.order ??= new Uint32Array(slots!.size / 4), bucket = new Uint16Array(count)
  counts.fill(0)
  for (let i = 0; i < count; i++) {
    const a = leaves[i * LEAF]! * 1.5 - 1.8 - x, b = leaves[i * LEAF + 1]! * 1.5 - y, c = leaves[i * LEAF + 2]! * 1.5 - 8.8 - z
    const own = Math.min(BUCKETS - 1, Math.floor(Math.sqrt(a * a + b * b + c * c) * near))
    bucket[i] = own
    counts[own]!++
  }
  for (let i = 0, sum = 0; i < BUCKETS; i++) { const own = counts[i]!; counts[i] = sum; sum += own }
  for (let i = 0; i < count; i++) order[counts[bucket[i]!]!++] = i
}
