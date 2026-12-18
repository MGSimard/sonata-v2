import type { Texture } from "three"
import type { Stand } from "../../src/graphics/spruces"
import { forest } from "./distance"

export function placedForest(sky: Texture, trees: Stand[]) {
  const { near, far } = levels(trees)
  return forest(sky, near, far)
}

export function levels(trees: Stand[]) {
  const near: Stand[] = [], far: Stand[] = []
  for (const tree of trees) {
    const ring = Math.hypot(tree.x,tree.z) < 20 ? near : far
    ring.push(tree)
  }
  return { near, far }
}
