import type { Texture } from "three"
import { pineStands } from "../../src/graphics/pines"
import { forest, type Stand } from "./distance"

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

export function clearing(sky: Texture, quality: Parameters<typeof pineStands>[0]) {
  const { trees, shapes } = pineStands(quality)
  return placedForest(sky, trees.map((foot, i) => {
    const [x, y, z, height] = foot as [number,number,number,number]
    const [breadth, turn] = shapes[i]! as [number,number]
    // Keep the same level in the ice, the piano cubemap and the main view.
    return { x, y, z, height, breadth, yaw: -turn * Math.PI * 2, layout: i % 2 }
  }))
}
