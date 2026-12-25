import type { Gpu } from "../gpu"
import { solidIn, solidLayout } from "../instrument"
import POSED from "../shaders/posed.wgsl?raw"
import { all, back, BLEND, floats, multisample, NEAREST, onHdr, strip, workshop } from "../workshop"
import { INKS, type Ink } from "./inks"
import FIGURE from "./shaders/figure.wgsl?raw"
import { BODY, PIANO, STAGE, WHALE } from "./drawing"
import INK from "./shaders/ink.wgsl?raw"
import PRINT from "./shaders/print.wgsl?raw"
import PULL from "./shaders/pull.wgsl?raw"
import SHEET from "./shaders/sheet.wgsl?raw"
import MOVED from "./shaders/moved.wgsl?raw"
import PLAYED from "./shaders/stage.wgsl?raw"
import STREAM from "./shaders/stream.wgsl?raw"

/** How many drops spread, how many streams fly and how many blocks there can be at once. */
export const DROPS = 24, STREAMS = 32, BLOCKS = 112
export const LIMBS = 1, ROOTS = 2
const named: Record<string, Ink> = { KEY: "key", BACK: "back", GOLDEN: "gold", PAPERY: "paper", WARM: "keyWarm", TIP: "tip", MISTY: "mid" }
const SIZES = { LIMBS3: LIMBS * 3, ROOTS, INKS3: INKS.length * 3, DROPS, STREAMS3: STREAMS * 3, BLOCKS }
const HEADER = Object.entries(SIZES).reduce((code, [name, size]) => code.replaceAll(name, String(size)), PRINT)
const NAMES = Object.entries(named).map(([name, ink]) => `const ${name} = ${INKS.indexOf(ink)};`).join("\n") + `\nconst DROPS = ${DROPS};\nconst PIANO = ${PIANO};\nconst WHALE = ${WHALE};\nconst PLAYER = vec2f(${STAGE[0]}., ${STAGE[1] - 40}.);\nconst LONG = ${BODY};\n`

const both = 3
export const commonLayout: GPUBindGroupLayoutEntry[] = [
  { binding: 0, visibility: both, buffer: {} }, { binding: 1, visibility: both, buffer: { hasDynamicOffset: true } }, { binding: 2, visibility: both, buffer: {} },
  { binding: 3, visibility: 2, sampler: {} }, { binding: 4, visibility: 2, sampler: {} }, { binding: 5, visibility: 2, texture: {} },
]

export async function buildPipelines(gpu: Gpu, common: GPUBindGroupLayout) {
  const { layout, screen } = gpu, { code, make } = workshop(gpu, common, HEADER), groups = { sheet: layout("picture"), two: layout("picture", "picture") }
  const over = { targets: [{ format: "rgba8unorm" as const, blend: BLEND.over }], multisample, depthStencil: { ...NEAREST.nearest, depthWriteEnabled: false } }
  const inks = code(NAMES, MOVED, INK), drawn = { group: groups.sheet, vertex: "drawn", fragment: "inked", buffers: floats({ sizes: [4, 4, 2] }) }
  const pipes = await all({
    made: make(code(SHEET), { fragment: "made", targets: [{ format: "rgba8unorm" }] }),
    figure: make(code(POSED, FIGURE), { group: solidLayout(gpu), vertex: "solid", fragment: "traced", buffers: solidIn, targets: onHdr, primitive: back, depthStencil: NEAREST.nearest }),
    opaque: make(inks, { targets: [{ format: "rgba8unorm" }], multisample, depthStencil: NEAREST.nearest, ...drawn }),
    inked: make(inks, { ...over, ...drawn }),
    stage: make(code(NAMES, PLAYED), { ...over, group: groups.two, vertex: "staged", fragment: "stage", primitive: strip }),
    stream: make(code(NAMES, MOVED, STREAM), { ...over, vertex: "poured", fragment: "stream", primitive: strip, depthStencil: NEAREST.anywhere }),
    pulled: make(code(PULL), { group: groups.two, fragment: "pulled", targets: [{ format: screen }] }),
  })
  return { groups, pipes }
}
export type Built = Awaited<ReturnType<typeof buildPipelines>>
