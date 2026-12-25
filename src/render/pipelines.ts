import BRONZE from "./shaders/bronze.wgsl?raw"
import COMMON from "./shaders/common.wgsl?raw"
import COMPOSE from "./shaders/compose.wgsl?raw"
import COMPOSE_KEPT from "./shaders/compose-kept.wgsl?raw"
import COMPOSE_NEAR from "./shaders/compose-near.wgsl?raw"
import EMBERS from "./shaders/embers.wgsl?raw"
import OUTDOORS from "./shaders/outdoors.wgsl?raw"
import PETALS from "./shaders/petals.wgsl?raw"
import LAMPLIGHT from "./shaders/lamplight.wgsl?raw"
import PRIME from "./shaders/prime.wgsl?raw"
import RELIT from "./shaders/relit.wgsl?raw"
import SETTLE from "./shaders/settle.wgsl?raw"
import SILK from "./shaders/silk.wgsl?raw"
import POSED from "./shaders/posed.wgsl?raw"
import SOLID from "./shaders/solid.wgsl?raw"
import SOLID_HORIZON from "./shaders/solid-horizon.wgsl?raw"
import SPARKS from "./shaders/sparks.wgsl?raw"
import SPIRITS from "./shaders/spirits.wgsl?raw"
import WATER from "./shaders/water.wgsl?raw"
import WATER_KEPT from "./shaders/water-kept.wgsl?raw"
import WATER_NEAR from "./shaders/water-near.wgsl?raw"
import { glowPipes } from "./glow"
import { HDR, type Gpu } from "./gpu"
import { solidIn, solidLayout } from "./instrument"
import { surface, type Look as SurfaceLook } from "./surfaces"
import { all, averaged, BLEND, floats, multisample, NEAREST, onHdr, strip, workshop } from "./workshop"

export const PACKED = "rgb10a2unorm", FACTS = "rgba8unorm"
/** What a view is drawn with: `silent` while nothing lights the tree, `lit` with what the music's light needs to know. */
export type Look = "silent" | "lit"

/** Builds every pipeline while the Scene loads, so nothing stops to compile once it plays. */
export async function buildPipelines(gpu: Gpu, common: GPUBindGroupLayout, tree: { code: string; group: GPUBindGroupLayout }, petalCount: number) {
  const { layout, light, screen } = gpu
  const shop = workshop(gpu, common, COMMON), { code, make } = shop, { filled, behind } = NEAREST

  const groups = {
    solid: solidLayout(gpu), storage: layout("storage"),
    samples: layout("samples", "samples", "depths"), kept: layout("exact", "exact", "exact", "exact", "depths"), two: layout("exact", "exact"),
    composeNear: layout("samples", "samples", "picture", "depths"),
    composeKept: layout("exact", "exact", "picture", "picture", "picture", "exact", "exact", "depths"),
  }

  const targets: Record<Look, GPUColorTargetState[]> = { silent: [{ format: PACKED }], lit: [{ format: light }, { format: FACTS }] }

  const woodIn = floats({ sizes: [3] }, { sizes: [3] }, { sizes: [3] }, { sizes: [1] })
  const sprayIn: GPUVertexBufferLayout[] = [{ arrayStride: 4, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "uint32" }] }]

  const solid = code(BRONZE, LAMPLIGHT, OUTDOORS, SOLID_HORIZON, POSED, SOLID), wood = code(tree.code)
  const piano = { module: solid, group: groups.solid, vertex: "solid", buffers: solidIn, closed: true } satisfies SurfaceLook
  /** Everything that stands in a view. The moving camera also `sways` the tree. The mirrored piano hides too little of itself to draw its depth first. */
  const seen = (look: Look, { sways = false, mirrored = false }) => {
    const shared = { targets: targets[look], mirrored }, grown = { ...shared, module: wood, group: tree.group, constants: { SWAYS: +sways } }, bark = { ...grown, vertex: "wood", fragment: `${look}Wood`, buffers: woodIn }
    return all({
      solid: surface(shop, { ...piano, ...shared, fragment: look, apart: mirrored ? "alone" : undefined }),
      spray: surface(shop, { ...grown, vertex: "spray", fragment: `${look}Blossom`, buffers: sprayIn, primitive: strip, first: { fragment: "cutBlossom" } }),
      loose: surface(shop, { ...bark, first: { fragment: "cutWood" } }), whole: surface(shop, { ...bark, closed: true }),
    })
  }

  const mixed: GPUColorTargetState[] = [{ format: HDR, blend: BLEND.over }], lights: GPUColorTargetState[] = [{ format: HDR, blend: BLEND.add }]
  const alive = { each: true, sizes: [4, 4, 4, 4] }, silkIn = floats({ sizes: [3] }, alive), skinIn = floats({ sizes: [3, 3, 2, 3, 3] }, alive)
  const silk = code(SILK), spirits = code(SPIRITS), embers = code(EMBERS)
  const cloth = (RIBBON: number) => make(silk, { vertex: "weave", fragment: "cloth", targets: mixed, buffers: silkIn, depthStencil: behind, constants: { RIBBON } })
  const swimmer = (WHALE: number, cullMode: GPUCullMode) => make(spirits, { vertex: "swim", fragment: "skin", targets: mixed, buffers: skinIn, primitive: { cullMode }, depthStencil: behind, constants: { WHALE } })
  const point = (module: GPUShaderModule, vertex: string, fragment: string, targets: GPUColorTargetState[]) => make(module, { group: groups.storage, vertex, fragment, targets, primitive: strip, depthStencil: behind })

  const near = code(RELIT, COMPOSE, COMPOSE_NEAR), kept = code(RELIT, COMPOSE, COMPOSE_KEPT), waterNear = code(RELIT, WATER, WATER_NEAR), waterKept = code(RELIT, WATER, WATER_KEPT)
  const prime = code(PRIME), settle = code(SETTLE)
  const primed = (fragment: string) => make(prime, { group: groups.two, fragment, targets: onHdr, depthStencil: filled, multisample })
  const moved = (mirrored: boolean) => surface(shop, { ...piano, fragment: "plain", mirrored, apart: "alone" })

  const [glow, pipes] = await Promise.all([glowPipes(gpu, shop), all({
    moving: all({ silent: seen("silent", { sways: true }), lit: seen("lit", { sways: true }) }),
    still: seen("lit", {}),
    mirror: all({ silent: seen("silent", { mirrored: true }), lit: seen("lit", { mirrored: true }) }),
    /** What the notes move, over a kept picture of the rest, and the same for the water. */
    live: all({ prime: primed("prime"), solid: moved(false) }),
    liveBelow: all({ prime: primed("primeBelow"), solid: moved(true) }),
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
    petals: make(code(PETALS), { group: groups.two, vertex: "petal", fragment: "drift", targets: [{ format: screen, blend: BLEND.over }], primitive: strip, constants: { MANY: petalCount } }),
  })])
  return { groups, pipes, glow }
}
export type Built = Awaited<ReturnType<typeof buildPipelines>>
