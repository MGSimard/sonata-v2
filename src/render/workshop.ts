import FRAME from "./shaders/frame.wgsl?raw"
import { DEPTH, HDR, type Gpu } from "./gpu"

type Recipe = Omit<GPURenderPipelineDescriptor, "layout" | "vertex" | "fragment"> & {
  group?: GPUBindGroupLayout | GPUBindGroupLayout[]
  vertex?: string
  fragment?: string
  targets?: GPUColorTargetState[]
  buffers?: GPUVertexBufferLayout[]
  constants?: Record<string, number>
}
export type { Recipe }

export async function all<T extends Record<string, Promise<unknown>>>(made: T) {
  return Object.fromEntries(await Promise.all(Object.entries(made).map(async ([name, one]) => [name, await one]))) as { [K in keyof T]: Awaited<T[K]> }
}

/** Vertex buffers of 32-bit floats. Each is a list of sizes. */
export function floats(...buffers: { each?: boolean; sizes: number[] }[]): GPUVertexBufferLayout[] {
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

const over: GPUBlendComponent = { srcFactor: "one", dstFactor: "one-minus-src-alpha" }, add: GPUBlendComponent = { srcFactor: "one", dstFactor: "one" }
const share: GPUBlendComponent = { srcFactor: "constant", dstFactor: "one-minus-constant" }
export const BLEND = { over: { color: over, alpha: over }, add: { color: add, alpha: add } }
/** For averaging: the pass's blend constant is the newest picture's share. */
export const averaged = (format: GPUTextureFormat): GPUColorTargetState => ({ format, blend: { color: share, alpha: share } })
export const onHdr = [{ format: HDR } as const]

const nearest: GPUDepthStencilState = { format: DEPTH, depthWriteEnabled: true, depthCompare: "greater" }
export const NEAREST = {
  nearest, equal: { ...nearest, depthWriteEnabled: false, depthCompare: "equal" }, filled: { ...nearest, depthCompare: "always" },
  standing: { ...nearest, depthCompare: "greater-equal" }, behind: { ...nearest, depthWriteEnabled: false, depthCompare: "greater-equal" }, anywhere: { ...nearest, depthWriteEnabled: false, depthCompare: "always" },
} satisfies Record<string, GPUDepthStencilState>
export const multisample = { count: 4 }
export const strip: GPUPrimitiveState = { topology: "triangle-strip" }
/** What faces away is left out. A mirrored view, and a face of a cube, turn every triangle around. */
export const back: GPUPrimitiveState = { cullMode: "back" }, mirroredBack: GPUPrimitiveState = { cullMode: "back", frontFace: "cw" }

/** The browser compiles the page's own shaders in the same line as these, and the page freezes while they wait. So a few processor threads always stay free. */
const TOGETHER = Math.max(2, navigator.hardwareConcurrency - 4)
let building = 0
const waiting: (() => void)[] = []
export async function inTurn<T>(build: () => Promise<T>) {
  if (building < TOGETHER) building++
  else await new Promise<void>(go => waiting.push(go))
  try {
    return await build()
  } finally {
    const next = waiting.shift()
    if (next) next()
    else building--
  }
}

/** Makes one Scene's shaders and pipelines. `header` is what all its shaders share, and `common` the group that goes with it. */
export function workshop({ device }: Gpu, common: GPUBindGroupLayout, header: string) {
  const code = (...parts: string[]) => device.createShaderModule({ code: [FRAME, header, ...parts].join("\n") })
  const made = new Map<GPUShaderModule, Map<string, Promise<GPURenderPipeline>>>()
  /** The same recipe for the same shaders is only built once. */
  const make = (module: GPUShaderModule, { group, ...recipe }: Recipe) => {
    const { vertex = "screen", fragment, targets = [], buffers = [], constants, ...rest } = recipe, known = made.get(module) ?? new Map<string, Promise<GPURenderPipeline>>(), key = JSON.stringify(recipe)
    made.set(module, known)
    const pipe = known.get(key) ?? inTurn(() => device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [common, ...[group ?? []].flat()] }),
      vertex: { module, entryPoint: vertex, buffers, constants },
      fragment: fragment ? { module, entryPoint: fragment, targets, constants } : undefined,
      ...rest,
    }))
    known.set(key, pipe)
    return pipe
  }
  return { code, make }
}
export type Workshop = ReturnType<typeof workshop>
