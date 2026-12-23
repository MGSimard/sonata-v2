import type { Tint } from "./palette"
import { Swarm } from "./swarm"

// Translucent cloth, woven from threads of light. Each note draws one ribbon of it out of the
// strings; a run weaves several together.

export const THREADS = 96
export const RIBBONS = 2

export interface Cloth {
  row: number
  /** Metres along the route. */
  total: number; head: number; tail: number
  from: Tint; to: Tint
  width: number; alpha: number; seed: number
  /** How much of it has burnt away, from the tail. */
  burnt: number
}

/** Strips of cloth side by side: across, along, and which strip it is. */
function loom(sheets: { steps: number; across: number }[], most: number) {
  const corners: number[] = [], index: number[] = []
  sheets.forEach(({ steps, across }, sheet) => {
    const base = corners.length / 3
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= across; j++) {
      corners.push(j / across * 2 - 1, i / steps, sheet)
      if (i && j) { const k = base + i * (across + 1) + j; index.push(k - across - 2, k - across - 1, k, k - across - 2, k, k - 1) }
    }
  })
  return new Swarm(corners, index, most)
}
const about = (c: Cloth) => [c.row, c.total, c.head, c.tail, ...c.from, c.width, ...c.to, c.alpha, c.burnt, c.seed]

export class Silk {
  readonly notes = loom([{ steps: 110, across: 10 }, { steps: 110, across: 1 }, { steps: 110, across: 1 }], THREADS)
  readonly ribbons = loom([...Array(3).fill({ steps: 520, across: 16 }), ...Array(5).fill({ steps: 520, across: 1 })], RIBBONS)

  draw(notes: Cloth[], ribbons: Cloth[]) {
    this.notes.draw(notes, about)
    this.ribbons.draw(ribbons, about)
  }
}
