import type { Run } from "./groups"
import { multisample, NEAREST, onHdr, type Recipe, type Workshop } from "./workshop"

/** What is drawn apart from the depth pass: things that hide too little of themselves to gain from it, what lies behind everything, and what light shines through. */
const APART = { alone: NEAREST.standing, behind: NEAREST.behind, over: NEAREST.behind }

export interface Look extends Omit<Recipe, "depthStencil"> {
  module: GPUShaderModule
  /** Only its front shows. */
  closed?: boolean
  /** For a view that turns every triangle around. */
  mirrored?: boolean
  apart?: keyof typeof APART
  /** What its depth is drawn with instead. A fragment shader there leaves samples open. */
  first?: Pick<Recipe, "vertex" | "fragment" | "constants" | "buffers" | "primitive">
}
export interface Surface { first?: GPURenderPipeline | undefined; shown: GPURenderPipeline; apart?: keyof typeof APART | undefined }

/** For baking, where one pipeline draws everything. */
export const only = async (pipe: Promise<GPURenderPipeline>): Promise<Surface> => ({ shown: await pipe })

/** Builds what a surface is drawn with. Everything but the depth pass shades only what shows. */
export async function surface({ make }: Workshop, { module, closed, mirrored, apart, first, fragment, targets = onHdr, ...rest }: Look): Promise<Surface> {
  const drawn = { multisample, ...rest, primitive: { ...rest.primitive, frontFace: mirrored ? "cw" : "ccw", cullMode: closed ? "back" : "none" } } satisfies Recipe
  const [depth, shown] = await Promise.all([
    apart ? undefined : make(module, { ...drawn, ...first, depthStencil: NEAREST.nearest }),
    make(module, { ...drawn, fragment, targets, depthStencil: apart ? APART[apart] : NEAREST.equal }),
  ])
  return { first: depth, shown, apart }
}

/** How many corners, how many times, from which corner or index, the first vertex, and the first of the times. */
export type Draw = readonly [count: number, many?: number, from?: number, base?: number, which?: number]
/** What one surface covers with the same buffers and pictures. */
export interface Batch { surface: Surface; groups?: readonly GPUBindGroup[]; corners?: readonly GPUBuffer[]; index?: GPUBuffer; wide?: GPUIndexFormat; draws: readonly Draw[] }

export const triangles = (runs: Run[]): Draw[] => runs.map(([from, to]) => [(to - from) * 3, 1, from * 3])

export function draw(on: GPURenderPassEncoder, batches: readonly Batch[], pipe: (surface: Surface) => GPURenderPipeline | undefined = ({ shown }) => shown) {
  let set: GPURenderPipeline | undefined, last: Partial<Batch> = {}
  for (const batch of batches) {
    const next = pipe(batch.surface), { groups, corners, index, wide = "uint32", draws } = batch
    if (!next || !draws.length) continue
    if (next !== set) on.setPipeline(set = next)
    groups?.forEach((group, i) => { if (group !== last.groups?.[i]) on.setBindGroup(i + 1, group) })
    if (corners !== last.corners) corners?.forEach((data, i) => on.setVertexBuffer(i, data))
    if (index && index !== last.index) on.setIndexBuffer(index, wide)
    for (const [count, many = 1, from = 0, base = 0, which = 0] of draws) index ? on.drawIndexed(count, many, from, base, which) : on.draw(count, many, from, which)
    last = batch
  }
}

const ORDER = ["alone", undefined, "behind", "over"]
/** Draws the depth of a view, so that only what shows is shaded. The batches come in the order that hides the most the soonest. */
export const drawDepth = (on: GPURenderPassEncoder, batches: readonly Batch[]) => draw(on, batches, ({ first }) => first)
/** Shades a view after its depth. */
export const drawShown = (on: GPURenderPassEncoder, batches: readonly Batch[]) => draw(on, [...batches].sort((a, b) => ORDER.indexOf(a.surface.apart) - ORDER.indexOf(b.surface.apart)))
/** Draws both, and leaves the pass open. */
export function drawAll(batches: readonly Batch[], begin: (shading: boolean, cleared: boolean) => GPURenderPassEncoder) {
  const deep = batches.some(({ surface }) => surface.first)
  if (deep) {
    const on = begin(false, true)
    drawDepth(on, batches)
    on.end()
  }
  const on = begin(true, !deep)
  drawShown(on, batches)
  return on
}
