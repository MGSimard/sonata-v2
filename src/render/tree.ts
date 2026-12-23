import { barkTexture, SLOPE_RANGE } from "../graphics/bark"
import { blossomTexture } from "../graphics/blossom"
import type { Quality } from "../graphics/protocol"
import { growSakura, type SakuraShape } from "../graphics/sakura-shape"
import type { Point } from "../graphics/view"
import { COPY_DST, INDEX, STORAGE, UNIFORM, VERTEX, type Gpu } from "./gpu"
import { grouped, type Run } from "./groups"
import SORT from "./shaders/sort.wgsl?raw"
import TREE from "./shaders/tree.wgsl?raw"

/** The light grid's cells, and where they lie in the world. The same numbers stand in common.wgsl. */
export const GRID = [80, 52, 76] as const
const GRID_AT = [-13.5, 0, -20] as const, CELLS_A_METRE = 3.5, BLOCKS = [20, 13, 19] as const

const grown = (x: number, y: number, z: number) => [x * 1.5 - 1.8, y * 1.5, z * 1.5 - 8.8] as const

/** The pipelines that draw blossom, wood that may dissolve, and wood that can't. */
export interface TreePipes { spray: GPURenderPipeline; loose: GPURenderPipeline; whole: GPURenderPipeline }

/** The smallest box round each of the four blossom pictures, so little of a card is empty. */
function boxes({ data, width }: { data: Uint8Array; width: number }) {
  const half = width / 2, corners: string[] = []
  for (let tile = 0; tile < 4; tile++) {
    let left = 1, right = -1, top = 1, bottom = -1
    for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
      if (data[((Math.floor(tile / 2) * half + y) * width + tile % 2 * half + x) * 4 + 3]! < 107) continue
      const u = (x + .5) / half * 2 - 1, v = (y + .5) / half * 2 - 1
      left = Math.min(left, u); right = Math.max(right, u); top = Math.min(top, v); bottom = Math.max(bottom, v)
    }
    for (const v of [top - .02, bottom + .02]) for (const u of [left - .02, right + .02]) corners.push(`vec2f(${u.toFixed(4)}, ${v.toFixed(4)})`)
  }
  return corners.join(", ")
}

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

/** The sakura on the graphics card: its wood in groups, and its blossom, sorted for the eye and for its mirror image. */
export function plantTree(gpu: Gpu, quality: Quality) {
  const { device, queue, buffer, room, layout, bind } = gpu
  const shape = growSakura(quality), { place, facing, light, count } = shape.sprays
  const sprays = blossomTexture().image as { data: Uint8Array; width: number }, bark = barkTexture().image as { data: Uint8Array; width: number }
  const { index, groups } = grouped(shape.wood.position, shape.wood.index, 3400, grown)

  const { position, normal, grain, shelter } = shape.wood
  const wood = [position, normal, grain, shelter].map(data => buffer(new Float32Array(data), VERTEX)), woodIndex = buffer(index, INDEX)
  const leaf = new Float32Array(count * 12)
  for (let i = 0; i < count; i++) for (const [k, from] of [place, facing, light].entries()) leaf.set(from.subarray(i * 4, i * 4 + 4), i * 12 + k * 4)
  const leaves = buffer(leaf, STORAGE)
  const group = layout("picture", "picture", "storage")
  const surfaces = bind(group, gpu.pixels(sprays.data, sprays.width), gpu.pixels(bark.data, bark.width), { buffer: leaves })

  const orders = [0, 1].map(() => room(count * 4, VERTEX | STORAGE)), eyes = [0, 1].map(() => room(16, UNIFORM | COPY_DST))
  const counts = room(4096, STORAGE), slots = room(count * 4, STORAGE), sorting = device.createShaderModule({ code: SORT })
  const steps = (["count", "add", "scatter"] as const).map(entryPoint => device.createComputePipeline({ layout: "auto", compute: { module: sorting, entryPoint } }))
  const used = [[0, 1, 2, 4], [1], [1, 2, 3]]
  const sortBinds = orders.map((order, which) => steps.map((step, k) => device.createBindGroup({
    layout: step.getBindGroupLayout(0),
    entries: used[k]!.map(binding => ({ binding, resource: { buffer: [leaves, counts, slots, order, eyes[which]!][binding]! } })),
  })))

  return {
    group, groups, embers: shape.embers, blocks: litBlocks(shape),
    code: `${TREE.replaceAll("SLOPES", SLOPE_RANGE.toFixed(3))}\nconst TRIM = array(${boxes(sprays)});`,

    /** Puts the blossom nearest first, so what is hidden is never shaded. Once for the eye and once for its mirror image. */
    sort(encoder: GPUCommandEncoder, eye: Point) {
      for (const which of [0, 1] as const) {
        const y = which ? -eye[1] : eye[1], far = Math.hypot(eye[0] + 1.8, y - 6, eye[2] + 8.8) + 24
        queue.writeBuffer(eyes[which]!, 0, new Float32Array([eye[0], y, eye[2], 1024 / far]))
        encoder.clearBuffer(counts)
        const work = encoder.beginComputePass()
        steps.forEach((step, k) => {
          work.setPipeline(step)
          work.setBindGroup(0, sortBinds[which]![k]!)
          work.dispatchWorkgroups(k === 1 ? 1 : Math.ceil(count / 256))
        })
        work.end()
      }
    },

    draw(on: GPURenderPassEncoder, pipes: TreePipes, runs: { whole: Run[]; loose: Run[] }, mirrored: boolean) {
      on.setBindGroup(1, surfaces)
      on.setPipeline(pipes.spray)
      on.setVertexBuffer(0, orders[+mirrored]!)
      on.draw(4, count)
      wood.forEach((data, i) => on.setVertexBuffer(i, data))
      on.setIndexBuffer(woodIndex, "uint32")
      for (const [pipe, list] of [[pipes.loose, runs.loose], [pipes.whole, runs.whole]] as const) {
        if (!list.length) continue
        on.setPipeline(pipe)
        for (const [from, to] of list) on.drawIndexed((to - from) * 3, 1, from * 3)
      }
    },
  }
}
export type Tree = ReturnType<typeof plantTree>
