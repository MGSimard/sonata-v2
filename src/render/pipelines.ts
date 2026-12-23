import BRONZE from "./shaders/bronze.wgsl?raw"
import COMMON from "./shaders/common.wgsl?raw"
import COMPOSE from "./shaders/compose.wgsl?raw"
import COMPOSE_KEPT from "./shaders/compose-kept.wgsl?raw"
import COMPOSE_NEAR from "./shaders/compose-near.wgsl?raw"
import EMBERS from "./shaders/embers.wgsl?raw"
import FINISH from "./shaders/finish.wgsl?raw"
import GLOW from "./shaders/glow.wgsl?raw"
import PETALS from "./shaders/petals.wgsl?raw"
import PIANIST from "./shaders/pianist.wgsl?raw"
import PRIME from "./shaders/prime.wgsl?raw"
import RELIT from "./shaders/relit.wgsl?raw"
import SETTLE from "./shaders/settle.wgsl?raw"
import SHAFTS from "./shaders/shafts.wgsl?raw"
import SHOW from "./shaders/show.wgsl?raw"
import SILK from "./shaders/silk.wgsl?raw"
import SOLID from "./shaders/solid.wgsl?raw"
import SPARKS from "./shaders/sparks.wgsl?raw"
import SPIRITS from "./shaders/spirits.wgsl?raw"
import WATER from "./shaders/water.wgsl?raw"
import WATER_KEPT from "./shaders/water-kept.wgsl?raw"
import WATER_NEAR from "./shaders/water-near.wgsl?raw"
import { DEPTH, HDR, type Gpu } from "./gpu"
import type { TreePipes } from "./tree"

export const PACKED = "rgb10a2unorm", FACTS = "rgba8unorm"
/** What a view is drawn with: `silent` while nothing lights the tree, `lit` with what the music's light needs to know. */
export type Look = "silent" | "lit"
export interface SolidPipes { solid: GPURenderPipeline }

type Recipe = Omit<GPURenderPipelineDescriptor, "layout" | "vertex" | "fragment"> & {
  group?: GPUBindGroupLayout
  vertex?: string
  fragment?: string
  targets?: GPUColorTargetState[]
  buffers?: GPUVertexBufferLayout[]
  constants?: Record<string, number>
}

async function all<T extends Record<string, Promise<unknown>>>(made: T) {
  return Object.fromEntries(await Promise.all(Object.entries(made).map(async ([name, one]) => [name, await one]))) as { [K in keyof T]: Awaited<T[K]> }
}

/** Vertex buffers of 32-bit floats. Each is a list of sizes. */
function floats(...buffers: { each?: boolean; sizes: number[] }[]): GPUVertexBufferLayout[] {
  let shaderLocation = 0
  return buffers.map(({ each, sizes }) => {
    let offset = 0
    const attributes = sizes.map(size => {
      const attribute = { shaderLocation: shaderLocation++, offset, format: (size === 1 ? "float32" : `float32x${size}`) as GPUVertexFormat }
      offset += size * 4
      return attribute
    })
    return { arrayStride: offset, stepMode: each ? "instance" : "vertex", attributes }
  })
}

/** Builds every pipeline while the Scene loads, so nothing stops to compile once it plays. */
export async function buildPipelines(gpu: Gpu, common: GPUBindGroupLayout, tree: { code: string; group: GPUBindGroupLayout }, petalCount: number) {
  const { device, layout, light, screen } = gpu
  const code = (...parts: string[]) => device.createShaderModule({ code: [COMMON, ...parts].join("\n") })
  const make = (module: GPUShaderModule, { group, vertex = "screen", fragment, targets = [], buffers = [], constants, ...rest }: Recipe) => device.createRenderPipelineAsync({
    layout: device.createPipelineLayout({ bindGroupLayouts: group ? [common, group] : [common] }),
    vertex: { module, entryPoint: vertex, buffers, constants },
    fragment: fragment ? { module, entryPoint: fragment, targets, constants } : undefined,
    ...rest,
  })

  const groups = {
    solid: layout("storage", "storage", "picture", "picture", "picture", "picture", "storage", "storage"), storage: layout("storage"),
    samples: layout("samples", "samples", "depths"), kept: layout("exact", "exact", "exact", "exact", "depths"), two: layout("exact", "exact"),
    composeNear: layout("samples", "samples", "picture", "depths"),
    composeKept: layout("exact", "exact", "picture", "picture", "picture", "exact", "exact", "depths"),
    glow: layout("picture", "picture", "uniform"), finish: layout("exact", "picture", "picture", "picture"), one: layout("picture"),
  }

  const over: GPUBlendComponent = { srcFactor: "one", dstFactor: "one-minus-src-alpha" }, add: GPUBlendComponent = { srcFactor: "one", dstFactor: "one" }
  const share: GPUBlendComponent = { srcFactor: "constant", dstFactor: "one-minus-constant" }
  const averaged = (format: GPUTextureFormat): GPUColorTargetState => ({ format, blend: { color: share, alpha: share } })
  const nearest: GPUDepthStencilState = { format: DEPTH, depthWriteEnabled: true, depthCompare: "greater" }
  const equal: GPUDepthStencilState = { ...nearest, depthWriteEnabled: false, depthCompare: "equal" }
  const filled: GPUDepthStencilState = { ...nearest, depthCompare: "always" }, behind: GPUDepthStencilState = { ...nearest, depthWriteEnabled: false, depthCompare: "greater-equal" }
  const multisample = { count: 4 }, strip: GPUPrimitiveState = { topology: "triangle-strip" }
  const back: GPUPrimitiveState = { cullMode: "back" }, mirroredBack: GPUPrimitiveState = { cullMode: "back", frontFace: "cw" }
  const targets: Record<Look, GPUColorTargetState[]> = { silent: [{ format: PACKED }], lit: [{ format: light }, { format: FACTS }] }

  const solidIn: GPUVertexBufferLayout[] = [[12, "float32x3"], [8, "snorm16x4"], [4, "uint16x2"], [4, "float32"]]
    .map(([arrayStride, format], shaderLocation) => ({ arrayStride: arrayStride as number, attributes: [{ shaderLocation, offset: 0, format: format as GPUVertexFormat }] }))
  const woodIn = floats({ sizes: [3] }, { sizes: [3] }, { sizes: [3] }, { sizes: [1] })
  const sprayIn: GPUVertexBufferLayout[] = [{ arrayStride: 4, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "uint32" }] }]

  const solid = code(BRONZE, PIANIST, SOLID), wood = code(tree.code)
  const treeRecipe = (sways: boolean, more: Recipe): Recipe => ({ group: tree.group, multisample, constants: { SWAYS: +sways }, ...more })
  /** The tree's depth alone. `closed` culls the backs of wood that nothing dissolves. */
  const cut = (sways: boolean, closed: GPUPrimitiveState): Promise<TreePipes> => all({
    spray: make(wood, treeRecipe(sways, { vertex: "spray", fragment: "cutBlossom", buffers: sprayIn, primitive: strip, depthStencil: nearest })),
    loose: make(wood, treeRecipe(sways, { vertex: "wood", fragment: "cutWood", buffers: woodIn, depthStencil: nearest })),
    whole: make(wood, treeRecipe(sways, { vertex: "wood", buffers: woodIn, primitive: closed, depthStencil: nearest })),
  })
  const shade = (look: Look, sways: boolean, closed: GPUPrimitiveState): Promise<TreePipes & SolidPipes> => all({
    solid: make(solid, { group: groups.solid, vertex: "solid", fragment: look, targets: targets[look], buffers: solidIn, primitive: closed, depthStencil: nearest, multisample }),
    spray: make(wood, treeRecipe(sways, { vertex: "spray", fragment: `${look}Blossom`, targets: targets[look], buffers: sprayIn, primitive: strip, depthStencil: equal })),
    loose: make(wood, treeRecipe(sways, { vertex: "wood", fragment: `${look}Wood`, targets: targets[look], buffers: woodIn, depthStencil: equal })),
    whole: make(wood, treeRecipe(sways, { vertex: "wood", fragment: `${look}Wood`, targets: targets[look], buffers: woodIn, primitive: closed, depthStencil: equal })),
  })

  const mixed: GPUColorTargetState[] = [{ format: HDR, blend: { color: over, alpha: over } }], lights: GPUColorTargetState[] = [{ format: HDR, blend: { color: add, alpha: add } }]
  const alive = { each: true, sizes: [4, 4, 4, 4] }, silkIn = floats({ sizes: [3] }, alive), skinIn = floats({ sizes: [3, 3, 2, 3, 3] }, alive)
  const silk = code(SILK), spirits = code(SPIRITS), embers = code(EMBERS)
  const cloth = (RIBBON: number) => make(silk, { vertex: "weave", fragment: "cloth", targets: mixed, buffers: silkIn, depthStencil: behind, constants: { RIBBON } })
  const swimmer = (WHALE: number, cullMode: GPUCullMode) => make(spirits, { vertex: "swim", fragment: "skin", targets: mixed, buffers: skinIn, primitive: { cullMode }, depthStencil: behind, constants: { WHALE } })
  const point = (module: GPUShaderModule, vertex: string, fragment: string, targets: GPUColorTargetState[]) => make(module, { group: groups.storage, vertex, fragment, targets, primitive: strip, depthStencil: behind })

  const near = code(RELIT, COMPOSE, COMPOSE_NEAR), kept = code(RELIT, COMPOSE, COMPOSE_KEPT), waterNear = code(RELIT, WATER, WATER_NEAR), waterKept = code(RELIT, WATER, WATER_KEPT)
  const prime = code(PRIME), settle = code(SETTLE), glow = code(GLOW), finish = code(FINISH), onHdr = [{ format: HDR } as const], onGlow = [{ format: light }], onScreen = [{ format: screen }]
  const finished = (SUNNY: number) => make(finish, { group: groups.finish, fragment: "finish", targets: onScreen, constants: { SUNNY } })

  const primed = (fragment: string) => make(prime, { group: groups.two, fragment, targets: onHdr, depthStencil: filled, multisample })
  const moved = (primitive: GPUPrimitiveState) => make(solid, { group: groups.solid, vertex: "solid", fragment: "plain", targets: onHdr, buffers: solidIn, primitive, depthStencil: nearest, multisample })

  const pipes = await all({
    cut: all({ moving: cut(true, back), still: cut(false, back), mirror: cut(false, mirroredBack) }),
    moving: all({ silent: shade("silent", true, back), lit: shade("lit", true, back) }),
    still: shade("lit", false, back),
    mirror: all({ silent: shade("silent", false, mirroredBack), lit: shade("lit", false, mirroredBack) }),
    /** What the notes move, over a kept picture of the rest, and the same for the water. */
    live: all({ prime: primed("prime"), solid: moved(back) }),
    liveBelow: all({ prime: primed("primeBelow"), solid: moved(mirroredBack) }),
    settle: make(settle, { group: groups.samples, fragment: "settle", targets: [averaged(HDR), averaged(FACTS)] }),
    settleSolid: make(settle, { group: groups.samples, fragment: "settleSolid", targets: [averaged(HDR)] }),
    depth: make(settle, { group: groups.samples, fragment: "depth", targets: [{ format: "r32float" }] }),
    water: all({
      silent: make(waterNear, { group: groups.samples, fragment: "silent", targets: onHdr, depthStencil: filled }),
      lit: make(waterNear, { group: groups.samples, fragment: "lit", targets: onHdr, depthStencil: filled }),
      kept: make(waterKept, { group: groups.kept, fragment: "calm", targets: onHdr, depthStencil: filled }),
    }),
    compose: all({
      silent: make(near, { group: groups.composeNear, fragment: "silent", targets: onHdr, depthStencil: filled }),
      lit: make(near, { group: groups.composeNear, fragment: "lit", targets: onHdr, depthStencil: filled }),
      kept: make(kept, { group: groups.composeKept, fragment: "kept", targets: onHdr, depthStencil: filled }),
    }),
    notes: cloth(0), ribbons: cloth(1), koi: swimmer(0, "none"), whaleFar: swimmer(1, "front"), whaleNear: swimmer(1, "back"),
    sparks: point(code(SPARKS), "spark", "glint", mixed),
    ember: point(embers, "ember", "burn", lights), veil: point(embers, "veil", "mist", lights), mote: point(embers, "mote", "rise", lights),
    extract: make(glow, { group: groups.glow, fragment: "extract", targets: onGlow }),
    shrink: make(glow, { group: groups.glow, fragment: "shrink", targets: onGlow }),
    grow: make(glow, { group: groups.glow, fragment: "grow", targets: onGlow }),
    shafts: make(code(SHAFTS), { group: groups.one, fragment: "shafts", targets: onGlow }),
    sunny: finished(1), shady: finished(0),
    show: make(code(SHOW), { group: groups.one, fragment: "show", targets: onScreen }),
    petals: make(code(PETALS), { group: groups.two, vertex: "petal", fragment: "drift", targets: [{ format: screen, blend: { color: over, alpha: over } }], primitive: strip, constants: { MANY: petalCount } }),
  })
  return { groups, pipes }
}
export type Built = Awaited<ReturnType<typeof buildPipelines>>
