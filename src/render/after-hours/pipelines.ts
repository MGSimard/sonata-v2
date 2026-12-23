import { glowPipes } from "../glow"
import { HDR, type Gpu } from "../gpu"
import { solidIn, solidLayout } from "../instrument"
import BRONZE from "../shaders/bronze.wgsl?raw"
import SOLID from "../shaders/solid.wgsl?raw"
import { stillPipes } from "../picture"
import { all, back, BLEND, floats, inTurn, multisample, NEAREST, onHdr, strip, workshop } from "../workshop"
import { PLAN } from "./plan"
import BAKES from "./shaders/bakes.wgsl?raw"
import FINISHES from "./shaders/finishes.wgsl?raw"
import KEPT from "./shaders/kept.wgsl?raw"
import ROOM from "./shaders/room.wgsl?raw"
import SOLID_ROOM from "./shaders/solid-room.wgsl?raw"
import STEMS from "./shaders/stems.wgsl?raw"
import SURFACES from "./shaders/surfaces.wgsl?raw"

/** Sparks for each Stem. */
export const SPARKS = 256

/** Every finish with the vertex shader it needs. */
const FINISHES_BY = {
  ceiling: "tinted", planks: "tinted", trim: "tinted", display: "tinted", leather: "detailed", records: "filed", books: "bound",
  rug: "plain", panel: "plain", plaster: "plain", dark: "plain", felt: "plain", velvet: "plain", brass: "plain", frame: "plain", joinery: "plain", slats: "plain", door: "plain", tray: "plain",
  jacket: "plain", headphones: "plain", turntable: "plain", shade: "plain", print: "plain", shelf: "plain", cubby: "plain", glow: "plain", pane: "plain", glass: "plain",
} as const
export type Dressed = keyof typeof FINISHES_BY

const everywhere = 7, sampled = (viewDimension: GPUTextureViewDimension, sampleType: GPUTextureSampleType = "float") => ({ texture: { viewDimension, sampleType } })
export const commonLayout: GPUBindGroupLayoutEntry[] = [
  { buffer: {} }, { buffer: { hasDynamicOffset: true } }, { buffer: {} }, { sampler: {} }, { sampler: {} }, sampled("cube"), sampled("cube"), sampled("cube"), sampled("2d", "depth"), sampled("2d", "depth"),
  sampled("3d"), sampled("3d"), { sampler: {} }, sampled("2d"), sampled("2d"), sampled("3d"), sampled("2d"), { buffer: { type: "read-only-storage" } } as const,
].map((kind, binding) => ({ binding, visibility: everywhere, ...kind }))

/** Builds every pipeline while the Scene loads, so nothing stops to compile once it plays. */
export async function buildPipelines(gpu: Gpu, common: GPUBindGroupLayout) {
  const { device, layout } = gpu, shop = workshop(gpu, common, `${PLAN}\n${ROOM}`), { code, make } = shop, { nearest, equal, behind } = NEAREST
  const written = (format: GPUTextureFormat) => ({ visibility: 4, storageTexture: { format, viewDimension: "3d" } }) as const
  const groups = {
    solid: solidLayout(gpu), two: layout("picture", "picture"), kept: layout("picture", "picture"), one: layout("picture"), stems: layout("storage"),
    gather: device.createBindGroupLayout({ entries: [{ binding: 0, visibility: 4, ...sampled("cube") }, { binding: 1, ...written(HDR) }] }),
    field: device.createBindGroupLayout({ entries: [{ binding: 0, ...written("rgba8unorm") }] }),
  }
  const surfaces = code(SURFACES, FINISHES), solid = code(BRONZE, SOLID_ROOM, SOLID), bakes = code(BAKES), stems = code(`const SPARKS = ${SPARKS}u;`, STEMS)
  const buffers: GPUVertexBufferLayout[] = [
    ...floats({ sizes: [3] }), { arrayStride: 8, attributes: [{ shaderLocation: 1, offset: 0, format: "snorm16x4" }] }, { arrayStride: 12, attributes: [{ shaderLocation: 2, offset: 0, format: "float32x2" }, { shaderLocation: 5, offset: 8, format: "unorm16x2" }] },
    { arrayStride: 16, attributes: [{ shaderLocation: 3, offset: 0, format: "float32x4" }] }, { arrayStride: 16, attributes: [{ shaderLocation: 4, offset: 0, format: "float32x4" }] },
  ]
  const over: GPUColorTargetState[] = [{ format: HDR, blend: BLEND.over }], light: GPUColorTargetState[] = [{ format: HDR, blend: BLEND.add }], unseen: GPUColorTargetState[] = [{ format: HDR, writeMask: 0 }]
  const wide = { plain: 3, tinted: 4, detailed: 5, filed: 5, bound: 5 }
  const dressing = [groups.two, groups.kept]
  const dress = (fragment: string, vertex: typeof FINISHES_BY[Dressed]) => make(surfaces, { group: dressing, vertex, fragment, buffers: buffers.slice(0, wide[vertex]), targets: onHdr, depthStencil: equal, multisample })
  const outline = (primitive: GPUPrimitiveState) => make(surfaces, { vertex: "bare", fragment: "nothing", buffers: buffers.slice(0, 1), targets: unseen, primitive, depthStencil: nearest, multisample })
  /** What faces away from the lamp, in the mirrored sides of a cube. */
  const averted: GPUPrimitiveState = { cullMode: "front", frontFace: "cw" }, distances = [{ format: "r16float" as const }]
  const compute = (entryPoint: string, group: GPUBindGroupLayout) => inTurn(() => device.createComputePipelineAsync({ layout: device.createPipelineLayout({ bindGroupLayouts: [common, group] }), compute: { module: bakes, entryPoint } }))

  const dressed = Object.fromEntries(Object.entries(FINISHES_BY).filter(([name]) => name !== "glass" && name !== "pane").map(([name, vertex]) => [name, dress(name === "frame" ? "frame_" : name, vertex)])) as Record<Dressed, Promise<GPURenderPipeline>>
  dressed.glass = make(surfaces, { group: dressing, vertex: "plain", fragment: "glass", buffers: buffers.slice(0, 3), targets: over, primitive: back, depthStencil: behind, multisample })
  dressed.pane = dress("pane", "plain")
  const [glow, still, finishes, pipes] = await Promise.all([glowPipes(gpu, shop), stillPipes(gpu, shop, KEPT), all(dressed), all({
    solid: make(solid, { group: groups.solid, vertex: "solid", fragment: "lamplit", buffers: solidIn, targets: onHdr, primitive: back, depthStencil: nearest, multisample }),
    front: outline(back), both: outline({}), hole: dress("hole", "plain"),
    rain: make(surfaces, { group: dressing, vertex: "plain", fragment: "pane", buffers: buffers.slice(0, 3), targets: onHdr, primitive: back, depthStencil: nearest, multisample }),
    stem: make(stems, { group: groups.stems, vertex: "stem", fragment: "shining", targets: over, primitive: back, depthStencil: behind, multisample }),
    spark: make(stems, { group: groups.stems, vertex: "spark", fragment: "sparkling", targets: light, primitive: strip, depthStencil: behind, multisample }),
    dust: make(stems, { vertex: "dust", fragment: "mote", targets: over, primitive: strip, depthStencil: behind, multisample }),
    // The lamp's and the sun's view, and what they light.
    fromLamp: make(bakes, { vertex: "fromLamp", fragment: "away", buffers: buffers.slice(0, 1), targets: distances, primitive: averted, depthStencil: nearest }),
    pianoFromLamp: make(solid, { group: groups.solid, vertex: "solid", fragment: "away", buffers: solidIn, targets: distances, primitive: averted, depthStencil: nearest }),
    fromSun: make(surfaces, { vertex: "bare", buffers: buffers.slice(0, 1), depthStencil: nearest }),
    pianoFromSun: make(solid, { group: groups.solid, vertex: "solid", buffers: solidIn, depthStencil: nearest }),
    keptSharp: make(surfaces, { vertex: "laid", fragment: "keepSharp", buffers: buffers.slice(0, 3), targets: [{ format: "rg8unorm" }], depthStencil: nearest }),
    keptSoft: make(surfaces, { vertex: "laid", fragment: "keepSoft", buffers: buffers.slice(0, 3), targets: onHdr, depthStencil: nearest, constants: { WIDE: 2 } }),
    patchedSharp: make(bakes, { group: groups.one, fragment: "patched", targets: [{ format: "rg8unorm" }] }), patchedSoft: make(bakes, { group: groups.one, fragment: "patched", targets: onHdr, constants: { SOFT: 1 } }),
    turned: make(bakes, { group: groups.one, fragment: "turned", targets: onHdr }),
    strings: make(solid, { group: groups.solid, vertex: "solid", fragment: "lamplit", buffers: solidIn, targets: [{ format: "rgba8unorm" }], primitive: back, depthStencil: nearest }),
    gather: compute("gather", groups.gather), field: compute("aroundPiano", groups.field),
  })])
  return { groups, pipes, finishes, glow, still }
}
export type Built = Awaited<ReturnType<typeof buildPipelines>>
