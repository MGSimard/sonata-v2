import { SLOPE_RANGE } from "../graphics/bark"
import type { blossomTexture } from "../graphics/blossom"
import type { Quality } from "../graphics/protocol"
import type { Point } from "../graphics/space"
import { COPY_DST, INDEX, STORAGE, UNIFORM, VERTEX, type Gpu } from "./gpu"
import type { Run } from "./groups"
import SORT from "./shaders/sort.wgsl?raw"
import TREE from "./shaders/tree.wgsl?raw"
import type { Grown } from "./tree-worker"
import TreeWorker from "./tree-worker?worker"

/** The pipelines that draw blossom, wood that may dissolve, and wood that can't. */
export interface TreePipes { spray: GPURenderPipeline; loose: GPURenderPipeline; whole: GPURenderPipeline }

type Sprays = ReturnType<typeof blossomTexture>

/** The smallest box round each of the four blossom pictures, so little of a card is empty. */
function boxes({ data, width }: Sprays) {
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

/** What the tree's pipelines need before the tree has grown. */
export const treeShader = ({ layout }: Gpu, sprays: Sprays) => ({
  group: layout("picture", "picture", "storage"),
  code: `${TREE.replaceAll("SLOPES", SLOPE_RANGE.toFixed(3))}\nconst TRIM = array(${boxes(sprays)});`,
})

/** Grows the tree on a thread of its own, so the browser can open the graphics card and build the shaders meanwhile. */
export const growTree = (quality: Quality) => new Promise<Grown>((resolve, reject) => {
  const worker = new TreeWorker()
  worker.onmessage = ({ data }: MessageEvent<Grown>) => { worker.terminate(); resolve(data) }
  worker.onerror = ({ message }) => { worker.terminate(); reject(new Error(message)) }
  worker.postMessage(quality)
})

/** The sakura on the graphics card: its wood in groups, and its blossom, sorted for the eye and for its mirror image. */
export function plantTree(gpu: Gpu, group: GPUBindGroupLayout, sprays: Sprays, { bark, grid, index, groups, wood: corners, leaf, count, embers, blocks }: Grown) {
  const { device, queue, buffer, room, bind } = gpu
  const wood = corners.map(data => buffer(data, VERTEX)), woodIndex = buffer(index, INDEX), leaves = buffer(leaf, STORAGE)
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
    grid, groups, embers, blocks,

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
