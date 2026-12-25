import { BENCH, benchCentre } from "../../graphics/bench"
import { KEY, LAMP, VALLEY } from "../../graphics/winter-place"
import { glowPipes } from "../glow"
import { HDR, type Gpu } from "../gpu"
import { solidIn, solidLayout } from "../instrument"
import BRONZE from "../shaders/bronze.wgsl?raw"
import LAMPLIGHT from "../shaders/lamplight.wgsl?raw"
import OUTDOORS from "../shaders/outdoors.wgsl?raw"
import POSED from "../shaders/posed.wgsl?raw"
import SOLID from "../shaders/solid.wgsl?raw"
import { photoPipes } from "../photo"
import { stillPipes } from "../picture"
import { only, surface } from "../surfaces"
import { all, back, BLEND, floats, inTurn, mirroredBack, multisample, NEAREST, onHdr, strip, workshop } from "../workshop"
import type { SpruceLooks } from "./place"
import AURORA from "./shaders/aurora.wgsl?raw"
import CARDS from "./shaders/cards.wgsl?raw"
import FLAKES from "./shaders/flakes.wgsl?raw"
import FOREST_LIGHT from "./shaders/forest-light.wgsl?raw"
import GROUND from "./shaders/ground.wgsl?raw"
import KEPT from "./shaders/kept.wgsl?raw"
import LANTERN from "./shaders/lantern.wgsl?raw"
import NIGHT from "./shaders/night.wgsl?raw"
import ROCKS from "./shaders/rocks.wgsl?raw"
import SHADOWS from "./shaders/shadows.wgsl?raw"
import SKY from "./shaders/sky.wgsl?raw"
import SOLID_WINTER from "./shaders/solid-winter.wgsl?raw"
import SPRUCE from "./shaders/spruce.wgsl?raw"

/** Metres of ground the shadow map covers, centred on the piano. */
export const SPAN = 36
/** Closer than anything stands to the flame. */
export const LAMP_NEAR = .06
/** Metres from the first to the last thing that can throw a shadow under the moon. */
export const SUN_LONG = 110

/** How bright the cold glow and the night sky are in the pictures that are kept under the aurora. */
export const KEPT_GLOW = .3, KEPT_SKY = .15

const vec = (values: readonly number[]) => `vec${values.length}f(${values.map(v => v.toFixed(5)).join(",")})`
const linear = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
const ember = linear("#da8445")
/** Where things stand, and the colours of the concept sheet: its orange for the light the lantern throws, and its cream for the flame's hot heart. */
const PLACE = Object.entries({
  KEY: vec(KEY), VALLEY: vec(VALLEY), LANTERN: vec(LAMP), EMBER: vec(ember.map(v => v / ember[0]!)), CREAM: vec(linear("#f3ccab")),
  BENCH_LOW: vec([-BENCH.width / 2, BENCH.height - .1, benchCentre() - BENCH.depth / 2]), BENCH_HIGH: vec([BENCH.width / 2, BENCH.height, benchCentre() + BENCH.depth / 2]),
  SPAN: SPAN.toFixed(1), KEPT_GLOW: KEPT_GLOW.toFixed(2), KEPT_SKY: KEPT_SKY.toFixed(2), LAMP_NEAR: String(LAMP_NEAR), SUN_LONG: SUN_LONG.toFixed(1),
}).map(([name, value]) => `const ${name} = ${value};`).join("\n")

const both = 3, picture = { visibility: 2, texture: {} }, cube = { visibility: 2, texture: { viewDimension: "cube" } } as const
export const commonLayout: GPUBindGroupLayoutEntry[] = [
  { binding: 0, visibility: both, buffer: {} }, { binding: 1, visibility: both, buffer: { hasDynamicOffset: true } }, { binding: 2, visibility: both, buffer: {} },
  { binding: 3, visibility: 2, sampler: {} }, { binding: 4, visibility: 2, sampler: {} },
  { binding: 5, ...cube }, { binding: 6, ...cube }, { binding: 7, ...picture }, { binding: 8, ...picture }, { binding: 9, ...picture }, { binding: 10, visibility: 2, sampler: {} },
]

/** Builds every pipeline while the Scene loads, so nothing stops to compile once it plays. */
export async function buildPipelines(gpu: Gpu, common: GPUBindGroupLayout) {
  const { device, layout, light, screen } = gpu, shop = workshop(gpu, common, `${PLACE}\n${NIGHT}`), { code, make } = shop, { nearest, behind, anywhere } = NEAREST
  const groups = {
    solid: solidLayout(gpu), three: layout("picture", "picture", "picture"), two: layout("picture", "picture"), curtains: layout("uniform", "storage"),
    spinning: device.createBindGroupLayout({ entries: [{ binding: 0, visibility: 4, buffer: {} }, { binding: 1, visibility: 4, buffer: { type: "storage" } }] }),
    flakes: layout("depths"),
    shadows: device.createBindGroupLayout({ entries: [
      { binding: 0, visibility: 2, buffer: {} }, { binding: 1, visibility: 2, sampler: { type: "non-filtering" } },
      { binding: 2, visibility: 2, texture: { sampleType: "depth", viewDimension: "cube" } }, { binding: 3, visibility: 2, texture: { sampleType: "depth" } },
    ] }),
  }
  const placed = floats({ sizes: [3] }, { sizes: [3] }), rockIn = floats({ sizes: [3] }, { sizes: [3] }, { sizes: [2] }, { each: true, sizes: [4, 4, 4, 4] }), standsIn = floats({ each: true, sizes: [4, 4] })
  const spruceIn: GPUVertexBufferLayout[] = [
    { arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }] }, { arrayStride: 4, attributes: [{ shaderLocation: 1, offset: 0, format: "snorm8x4" }] },
    { arrayStride: 8, attributes: [{ shaderLocation: 2, offset: 0, format: "float32x2" }] },
    { arrayStride: 32, stepMode: "instance", attributes: [{ shaderLocation: 3, offset: 0, format: "float32x4" }, { shaderLocation: 4, offset: 16, format: "float32x4" }] },
  ]
  const mixed: GPUColorTargetState[] = [{ format: HDR, blend: BLEND.over }], lights: GPUColorTargetState[] = [{ format: HDR, blend: BLEND.add }], aurora = code(AURORA)
  const solid = code(BRONZE, LAMPLIGHT, OUTDOORS, SOLID_WINTER, POSED, SOLID), rock = code(ROCKS), spruce = code(FOREST_LIGHT, SPRUCE), cards = code(FOREST_LIGHT, CARDS), ground = code(GROUND), sky = code(SKY)
  const lantern = code(LANTERN), flakes = code(FLAKES), shadows = code(SHADOWS)

  const clear = { targets: mixed, depthStencil: behind, multisample }, lit = { module: lantern, vertex: "lantern", buffers: placed, closed: true }
  const pianoed = { group: groups.solid, vertex: "solid", buffers: solidIn }, rocky = { group: groups.three, vertex: "rock", buffers: rockIn }, wooded = { group: groups.three, vertex: "spruce", buffers: spruceIn }
  const instrument = { module: solid, ...pianoed, fragment: "moonlitSolid", closed: true }
  /** What a view of the clearing is drawn with, straight or mirrored. The rocks and the mirrored piano hide too little of themselves to draw their depth first. */
  const seen = (mirrored: boolean) => {
    const stone = { module: rock, ...rocky, closed: true, mirrored, apart: "alone" } as const
    return all({
      piano: surface(shop, { ...instrument, mirrored, apart: "alone" }),
      stone: surface(shop, { ...stone, fragment: "stone" }), cap: surface(shop, { ...stone, fragment: "cap" }),
      cards: surface(shop, { module: cards, mirrored, group: groups.two, vertex: "card", fragment: "distant", buffers: standsIn, primitive: strip, first: { fragment: "cutCard" } }),
      metal: surface(shop, { ...lit, mirrored, fragment: "metal", constants: { BRASS: 0 }, apart: "alone" }), brass: surface(shop, { ...lit, mirrored, fragment: "metal", constants: { BRASS: 1 }, apart: "alone" }),
      glass: surface(shop, { ...lit, mirrored, fragment: "glass", targets: mixed, apart: "over" }),
    })
  }
  /** Wood that nothing dissolves needs no fragment shader for its depth. */
  const spruces = (NEAR: number): Promise<SpruceLooks> => {
    const dressed = (LOOSE: number) => {
      const one = (fragment: string, cut?: string) => surface(shop, { module: spruce, ...wooded, fragment, first: cut ? { fragment: cut, constants: { NEAR, LOOSE } } : undefined }), wood = LOOSE ? "outline" : undefined
      return all({ bark: one("bark", wood), settled: one("settled", wood), needles: one("needles", "cutNeedles") })
    }
    return all({ whole: dressed(0), loose: dressed(1) })
  }
  const snow = (PART: number, { MIRRORS = 1, apart }: { MIRRORS?: number; apart?: "alone" } = {}) => surface(shop, { module: ground, group: groups.three, vertex: "ground", fragment: "snowfield", buffers: placed, constants: { PART, MIRRORS }, apart })
  const outline = (fragment: string) => only(make(spruce, { ...wooded, fragment, depthStencil: nearest, constants: { NEAR: 0 } }))
  const cast = (primitive: GPUPrimitiveState) => all({
    solid: only(make(solid, { ...pianoed, primitive, depthStencil: nearest })), rock: only(make(rock, { ...rocky, primitive, depthStencil: nearest })),
  })
  const stamp = (fragment: string) => only(make(shadows, { group: groups.shadows, vertex: "plan", fragment, targets: lights, buffers: placed }))
  const screened: GPUBlendComponent = { srcFactor: "one-minus-dst", dstFactor: "one" }

  const [glow, still, photo, pipes] = await Promise.all([glowPipes(gpu, shop), stillPipes(gpu, shop, KEPT), photoPipes(gpu, shop), all({
    solid: surface(shop, instrument), straight: seen(false), mirrored: seen(true), forest: all({ near: spruces(1), middle: spruces(0) }),
    ground: snow(0), groundKept: snow(1), ice: snow(2, { apart: "alone" }), groundPhotographed: snow(0, { MIRRORS: 0 }),
    heavens: surface(shop, { module: sky, fragment: "heavens", apart: "behind" }), skyAlone: make(sky, { fragment: "heavens", targets: onHdr }),
    curtain: make(aurora, { group: groups.curtains, vertex: "hang", fragment: "shine", targets: [{ format: light, blend: BLEND.add }], multisample }),
    spin: inTurn(() => device.createComputePipelineAsync({ layout: device.createPipelineLayout({ bindGroupLayouts: [common, groups.spinning] }), compute: { module: aurora, entryPoint: "spin" } })),
    pool: make(lantern, { ...clear, vertex: "puddle", fragment: "pool", primitive: strip }),
    halo: make(lantern, { ...clear, depthStencil: anywhere, vertex: "halo", fragment: "mist", primitive: strip }),
    flakesBelow: make(flakes, { group: groups.flakes, vertex: "flake", fragment: "mirrored", targets: lights, buffers: floats({ each: true, sizes: [4] }), primitive: strip, depthStencil: behind, multisample }),
    flakes: make(flakes, { group: groups.flakes, vertex: "flake", fragment: "drifting", targets: [{ format: screen, blend: { color: screened, alpha: screened } }], buffers: floats({ each: true, sizes: [4] }), primitive: strip }),
    byLamp: cast(mirroredBack), byMoon: cast(back), outlines: all({ bark: outline("outline"), settled: outline("outline"), needles: outline("outlineNeedles") }),
    lampShadow: stamp("lampShadow"), farShadow: stamp("farShadow"),
  })])
  return { groups, pipes, glow, still, photo }
}
export type Built = Awaited<ReturnType<typeof buildPipelines>>
