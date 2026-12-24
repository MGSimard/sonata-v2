import HALVE from "./shaders/halve.wgsl?raw"

// WebGPU's usage flags as numbers, because TypeScript only has the types of the API.
export const COPY_SRC = 4, COPY_DST = 8, INDEX = 16, VERTEX = 32, UNIFORM = 64, STORAGE = 128
const MAP_READ = 1, QUERY_RESOLVE = 512
const TEXTURE_COPY_SRC = 1, TEXTURE_COPY_DST = 2, TEXTURE = 4, STORAGE_TEXTURE = 8, TARGET = 16
const FRAGMENT = 2, BOTH = 3

export const HDR = "rgba16float", DEPTH = "depth32float"

const KINDS = {
  storage: { buffer: { type: "read-only-storage" } },
  uniform: { buffer: {} },
  picture: { texture: {} },
  exact: { texture: { sampleType: "unfilterable-float" } },
  samples: { texture: { sampleType: "unfilterable-float", multisampled: true } },
  depths: { texture: { sampleType: "depth", multisampled: true } },
} satisfies Record<string, Omit<GPUBindGroupLayoutEntry, "binding" | "visibility">>

export type Gpu = Awaited<ReturnType<typeof openGpu>>
/** Stops a Scene from loading further once the player has chosen another. */
class Left extends Error {}

async function openWebGpu(canvas: OffscreenCanvas) {
  // On the dev server, /?webgl shows what other browsers get.
  if (import.meta.env.DEV && self.name === "?webgl") return
  // Firefox shows a WebGPU canvas before the card has drawn it, so black or an older picture flashes up. Its WebGL waits, and drew 3 times as many frames.
  if (navigator.userAgent.includes("Firefox")) return
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" })
  if (!adapter) return
  const wanted: string[] = (["timestamp-query", "rg11b10ufloat-renderable"] as const).filter(feature => adapter.features.has(feature))
  const device = await adapter.requestDevice({ requiredFeatures: wanted as GPUFeatureName[] })
  const context = canvas.getContext("webgpu") as unknown as GPUCanvasContext, screen = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format: screen, alphaMode: "opaque" })
  return { device, context, screen, wanted }
}
/** Only Firefox and browsers without WebGPU load this. */
async function openWebGl(canvas: OffscreenCanvas) {
  const { standIn } = await import("./webgl/device")
  return { ...standIn(canvas), screen: "rgba8unorm" as GPUTextureFormat, wanted: ["rg11b10ufloat-renderable"] }
}

/** The graphics card, with what every part of the engine needs to put things on it. */
export async function openGpu(canvas: OffscreenCanvas) {
  const { device, context, screen, wanted } = await openWebGpu(canvas) ?? await openWebGl(canvas)
  device.addEventListener("uncapturederror", ({ error }) => console.error(error.message))
  const { queue } = device
  /** Light without alpha, in half the bytes where the card can draw to it. */
  const light: GPUTextureFormat = wanted.includes("rg11b10ufloat-renderable") ? "rg11b10ufloat" : HDR

  const halve = device.createShaderModule({ code: HALVE }), smooth = device.createSampler({ magFilter: "linear", minFilter: "linear" })
  const halfIn = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: FRAGMENT, texture: {} }, { binding: 1, visibility: FRAGMENT, sampler: {} }] })
  const halving = new Map<GPUTextureFormat, GPURenderPipeline>(), built = new Map<string, Promise<unknown>>()

  /** Everything needed to put things on the card, and to take all that was put there off again. */
  const shelf = () => {
    const things = new Set<{ destroy(): void }>()
    let left = false
    const own = <T extends { destroy(): void }>(thing: T) => {
      if (left) {
        thing.destroy()
        throw new Left()
      }
      things.add(thing)
      return thing
    }
    function buffer(data: ArrayBufferView, usage: number) {
      const made = own(device.createBuffer({ size: Math.ceil(data.byteLength / 4) * 4, usage: usage | COPY_DST, mappedAtCreation: true }))
      new Uint8Array(made.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
      made.unmap()
      return made
    }
    const room = (size: number, usage: number) => own(device.createBuffer({ size, usage: usage | COPY_DST }))
    const layout = (...names: (keyof typeof KINDS)[]) => device.createBindGroupLayout({
      entries: names.map((name, binding) => ({ binding, visibility: name === "storage" || name === "uniform" ? BOTH : FRAGMENT, ...KINDS[name] })),
    })
    const bind = (to: GPUBindGroupLayout, ...resources: GPUBindingResource[]) =>
      device.createBindGroup({ layout: to, entries: resources.map((resource, binding) => ({ binding, resource })) })
    const target = (width: number, height: number, format: GPUTextureFormat, sampleCount = 1, { layers = 1, levels = 1, copied = false } = {}) => own(device.createTexture({
      size: [Math.max(1, width), Math.max(1, height), layers], format, sampleCount, mipLevelCount: levels, usage: TARGET | TEXTURE | (copied ? TEXTURE_COPY_SRC | TEXTURE_COPY_DST : 0),
    }))

    /** Readies a picture's smaller sizes. Call the result with an encoder whenever the largest has changed. */
    function shrinker(texture: GPUTexture) {
      const { format, mipLevelCount, depthOrArrayLayers } = texture
      let pipe = halving.get(format)
      if (!pipe) halving.set(format, pipe = device.createRenderPipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [halfIn] }), vertex: { module: halve }, fragment: { module: halve, targets: [{ format }] } }))
      const steps = Array.from({ length: depthOrArrayLayers }, (_, baseArrayLayer) => {
        const at = (baseMipLevel: number) => texture.createView({ dimension: "2d", baseArrayLayer, arrayLayerCount: 1, baseMipLevel, mipLevelCount: 1 })
        return Array.from({ length: mipLevelCount - 1 }, (_, i) => ({ view: at(i + 1), group: bind(halfIn, at(i), smooth) }))
      }).flat()
      return (encoder: GPUCommandEncoder) => {
        for (const { view, group } of steps) {
          const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: "clear", storeOp: "store" }] })
          pass.setPipeline(pipe)
          pass.setBindGroup(0, group)
          pass.draw(3)
          pass.end()
        }
      }
    }
    /** How many sizes a picture has, down to a single pixel. */
    const levelsOf = (width: number, height = width) => Math.floor(Math.log2(Math.max(width, height))) + 1
    function picture([width, height]: readonly [number, number], layers: number, fill: (texture: GPUTexture) => void, format: GPUTextureFormat = "rgba8unorm") {
      const texture = own(device.createTexture({ size: [width, height, layers], format, mipLevelCount: levelsOf(width, height), usage: TARGET | TEXTURE | TEXTURE_COPY_DST }))
      fill(texture)
      const encoder = device.createCommandEncoder()
      shrinker(texture)(encoder)
      queue.submit([encoder.finish()])
      return texture
    }

    return {
      device, queue, context, screen, light, buffer, room, layout, bind, target, picture, shrinker, levelsOf,
      timed: wanted.includes("timestamp-query"),
      shelf,
      own,
      /** Takes off everything that was put there through this shelf, now and from now on. */
      clear() {
        left = true
        for (const thing of things) thing.destroy()
        things.clear()
      },
      /** Takes off one thing early. */
      drop(thing: { destroy(): void }) {
        things.delete(thing)
        thing.destroy()
      },
      /** Shaders stay for the whole visit, so coming back to a Scene never compiles them again. */
      once<T>(name: string, make: () => Promise<T>) {
        let made = built.get(name) as Promise<T> | undefined
        if (!made) built.set(name, made = make())
        return made
      },
      /** A picture from its pixels, with its smaller sizes. */
      pixels: (data: ArrayBufferView, width: number, height = width) =>
        picture([width, height], 1, texture => queue.writeTexture({ texture }, data as BufferSource, { bytesPerRow: width * 4 }, [width, height])).createView(),
      /** `srgb` holds colours that the shader reads as light, `premultipliedAlpha` colours that are already multiplied by their alpha. */
      image: (source: ImageBitmap, { srgb = false, premultipliedAlpha = false } = {}) => picture([source.width, source.height], 1, texture =>
        queue.copyExternalImageToTexture({ source }, { texture, premultipliedAlpha }, [source.width, source.height]), srgb ? "rgba8unorm-srgb" : "rgba8unorm").createView(),
      cube: (images: ImageBitmap[]) => picture([images[0]!.width, images[0]!.width], 6, texture => images.forEach((source, layer) =>
        queue.copyExternalImageToTexture({ source }, { texture, origin: [0, 0, layer], premultipliedAlpha: true }, [source.width, source.height]))).createView({ dimension: "cube" }),
      volume: (size: readonly [number, number, number], format: GPUTextureFormat = HDR) => own(device.createTexture({ size: [...size], dimension: "3d", format, usage: TEXTURE | STORAGE_TEXTURE })).createView(),
    }
  }
  return shelf()
}

/** Times whole frames on the graphics card, without ever waiting for the result. */
export class FrameTimer {
  onTime: (ms: number) => void = () => {}
  on = false
  #queries: GPUQuerySet
  #resolved: GPUBuffer
  #spare: GPUBuffer[]
  #timing = false

  constructor({ device, own }: Gpu) {
    this.#queries = own(device.createQuerySet({ type: "timestamp", count: 2 }))
    this.#resolved = own(device.createBuffer({ size: 16, usage: QUERY_RESOLVE | COPY_SRC }))
    this.#spare = Array.from({ length: 4 }, () => own(device.createBuffer({ size: 16, usage: COPY_DST | MAP_READ })))
  }

  /** For a frame's first pass. */
  begin() {
    this.#timing = this.on && this.#spare.length > 0
    return this.#timing ? { querySet: this.#queries, beginningOfPassWriteIndex: 0 } : undefined
  }

  /** For a frame's last pass. */
  end() {
    return this.#timing ? { querySet: this.#queries, endOfPassWriteIndex: 1 } : undefined
  }

  /** Submits the frame and reports its time once the card is done with it. */
  submit(queue: GPUQueue, encoder: GPUCommandEncoder) {
    const reading = this.#timing ? this.#spare.pop()! : undefined
    if (reading) {
      encoder.resolveQuerySet(this.#queries, 0, 2, this.#resolved, 0)
      encoder.copyBufferToBuffer(this.#resolved, 0, reading, 0, 16)
    }
    queue.submit([encoder.finish()])
    reading?.mapAsync(MAP_READ).then(() => {
      const [from, to] = new BigInt64Array(reading.getMappedRange())
      this.onTime(Number(to! - from!) / 1e6)
      reading.unmap()
      this.#spare.push(reading)
    }, () => {})
  }
}
