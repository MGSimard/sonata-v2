import DetailWorker from "./detail-worker?worker"
import { INDEX, type Gpu } from "./gpu"
import type { Run } from "./groups"

/** A surface to make coarser. Each of its `parts` stays a run of its own. */
export interface Model {
  position: Float32Array
  /** Three floats a corner, or four whole numbers. */
  normal: Float32Array | Int16Array
  /** What else a corner carries. Where two corners in one place differ in it, the seam between them stays. */
  apart: (Float32Array | Uint16Array)[]
  index: Uint32Array | Uint16Array
  parts: Run[]
}
/** The same surface with fewer triangles on the same corners, at most `error` from where it was. */
export interface Level { error: number; index: GPUBuffer; runs: Run[] }
export interface Made { id: number; level?: { error: number; index: Uint32Array; runs: Run[] } }

let worker: Worker | undefined, last = 0
const waiting = new Map<number, (level: NonNullable<Made["level"]>) => void>()
function rest() {
  worker?.terminate()
  worker = undefined
  waiting.clear()
}

/** Makes coarser versions of a model. They come one by one from a thread of their own, so a Scene opens without them. */
export function coarser({ buffer }: Gpu, model: Model): Level[] {
  const levels: Level[] = [], id = last++
  waiting.set(id, ({ error, index, runs }) => levels.push({ error, index: buffer(index, INDEX), runs }))
  if (!worker) {
    worker = new DetailWorker()
    worker.onmessage = ({ data: { id, level } }: MessageEvent<Made>) => {
      if (level) try { return waiting.get(id)!(level) } catch { /* The Scene was left meanwhile. */ return }
      waiting.delete(id)
      if (!waiting.size) rest()
    }
    // Without them everything is drawn at its finest.
    worker.onerror = rest
  }
  worker.postMessage({ id, model })
  return levels
}

/** The coarsest version that is at most `error` off, or nothing if only the finest is. */
export const levelAt = (levels: readonly Level[], error: number) => levels.findLast(level => level.error <= error)
