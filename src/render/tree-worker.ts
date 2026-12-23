import { barkTexture } from "../graphics/bark"
import type { Quality } from "../graphics/protocol"
import { growSakura, type SakuraShape } from "../graphics/sakura-shape"
import { grouped } from "./groups"

/** The light grid's cells, and where they lie in the world. The same numbers stand in common.wgsl. */
const GRID = [80, 52, 76] as const
const GRID_AT = [-13.5, 0, -20] as const, CELLS_A_METRE = 3.5, BLOCKS = [20, 13, 19] as const

const grown = (x: number, y: number, z: number) => [x * 1.5 - 1.8, y * 1.5, z * 1.5 - 8.8] as const

/** The blocks of 4×4×4 cells that anything of the tree can look into, with room for the sway and for the cells blended between. */
function litBlocks({ sprays: { place, count }, wood: { position } }: SakuraShape) {
  const held = new Uint8Array(BLOCKS[0] * BLOCKS[1] * BLOCKS[2]), room = .1 + .5 / CELLS_A_METRE
  const mark = (at: readonly [number, number, number], r: number) => {
    const cell = (way: number, k: 0 | 1 | 2) => Math.min(BLOCKS[k] - 1, Math.max(0, Math.floor((at[k] + way * (r + room) - GRID_AT[k]) * CELLS_A_METRE / 4)))
    for (let i = cell(-1, 0); i <= cell(1, 0); i++) for (let j = cell(-1, 1); j <= cell(1, 1); j++) for (let k = cell(-1, 2); k <= cell(1, 2); k++) held[i + BLOCKS[0] * (j + BLOCKS[1] * k)] = 1
  }
  for (let i = 0; i < count; i++) mark(grown(place[i * 4]!, place[i * 4 + 1]!, place[i * 4 + 2]!), place[i * 4 + 3]! * 1.5 * 1.42)
  for (let i = 0; i < position.length; i += 3) mark(grown(position[i]!, position[i + 1]!, position[i + 2]!), 0)
  const list: number[] = []
  held.forEach((yes, n) => { if (yes) list.push(n % BLOCKS[0], Math.floor(n / BLOCKS[0]) % BLOCKS[1], Math.floor(n / BLOCKS[0] / BLOCKS[1]), 0) })
  return new Uint32Array(list)
}

/** Everything about the sakura that needs no graphics card. */
function grow(quality: Quality) {
  const shape = growSakura(quality), { place, facing, light, count } = shape.sprays
  const bark = barkTexture()
  const { index, groups } = grouped(shape.wood.position, shape.wood.index, 3400, grown), { position, normal, grain, shelter } = shape.wood
  const leaf = new Float32Array(count * 12)
  for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) {
    leaf[i * 12 + k] = place[i * 4 + k]!
    leaf[i * 12 + 4 + k] = facing[i * 4 + k]!
    leaf[i * 12 + 8 + k] = light[i * 4 + k]!
  }
  return { bark, grid: GRID, index, groups, wood: [position, normal, grain, shelter].map(data => new Float32Array(data)), leaf, count, embers: shape.embers, blocks: litBlocks(shape) }
}

export type Grown = ReturnType<typeof grow>

onmessage = ({ data }: MessageEvent<Quality>) => {
  const grown = grow(data), { bark, index, wood, leaf } = grown
  postMessage(grown, { transfer: [bark.data, index, leaf, ...wood].map(({ buffer }) => buffer) })
}
