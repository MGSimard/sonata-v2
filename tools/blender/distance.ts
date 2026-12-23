// Winter's pictures of distant trees: a row per variety and a column per angle, once as colour and once as normals.
import SHADER from "./distance.wgsl?raw"
import { DEPTH, INDEX, openGpu, VERTEX } from "../../src/render/gpu"
import { floats, multisample } from "../../src/render/workshop"
import { open } from "../../src/render/world"

const VARIETIES = "ABCDEFGH", VIEWS = 8, WIDTH = 320, HEIGHT = 480, FORMAT = "rgba8unorm"
const COPY_DST = 8, MAP_READ = 1

export async function createBake() {
  // The full export from Blender, which stays out of the app.
  const [gpu, file] = await Promise.all([openGpu(new OffscreenCanvas(1, 1)), open("/assets/winter-clearing/trees/blender/Spruce.glb")])
  const { json, read, view } = file, { device, queue } = gpu, module = device.createShaderModule({ code: SHADER })
  const painted = json.materials.findIndex(material => material.normalTexture), { normalTexture, occlusionTexture, pbrMetallicRoughness: { baseColorTexture } } = json.materials[painted]!
  const picture = async (texture: { index: number }, srgb = false) => {
    const { bufferView, mimeType } = json.images[json.textures[texture.index]!.source!]!
    return gpu.image(await createImageBitmap(new Blob([view(bufferView) as BlobPart], { type: mimeType }), { colorSpaceConversion: "none", premultiplyAlpha: "none" }), { srgb })
  }
  const pictures = await Promise.all([picture(baseColorTexture!, true), picture(normalTexture!), picture(occlusionTexture!)])
  const sampler = device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat" })

  const trees = [...VARIETIES].map(letter => {
    const root = json.nodes.find(node => node.name === `Spruce_${letter}`)
    if (!root) throw Error(`The export has no Spruce_${letter}`)
    return root.children!.flatMap(child => json.meshes[json.nodes[child]!.mesh!]!.primitives).map(({ attributes, indices, material }) => {
      const index = Uint32Array.from(read(indices)), streams = [attributes.POSITION!, attributes.NORMAL!, ...material === painted ? [attributes.TEXCOORD_0!] : []]
      return { name: json.materials[material]!.name as string, streams: streams.map(stream => gpu.buffer(Float32Array.from(read(stream)), VERTEX)), index: gpu.buffer(index, INDEX), count: index.length }
    })
  })

  return async (mode: "colour" | "normal") => {
    const size = [WIDTH * VIEWS, HEIGHT * trees.length] as const
    const samples = gpu.target(...size, FORMAT, 4), depth = gpu.target(...size, DEPTH, 4), whole = gpu.target(...size, FORMAT, 1, { copied: true })
    const pipe = (fragment: string, needled = false) => device.createRenderPipeline({
      layout: "auto", multisample: { ...multisample, alphaToCoverageEnabled: true },
      vertex: { module, entryPoint: needled ? "needled" : "solid", buffers: floats({ sizes: [3] }, { sizes: [3] }, ...needled ? [{ sizes: [2] }] : []) },
      fragment: { module, entryPoint: fragment, targets: [{ format: FORMAT }], constants: { NORMALS: Number(mode === "normal") } },
      // The vertex shader draws upside down, because the first row in the file is the lowest.
      primitive: { frontFace: "cw" }, depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: "less-equal" },
    })
    const needles = pipe("needles", true), pipes: Record<string, GPURenderPipeline> = { Bark: pipe("bark"), "Settled snow": pipe("snow") }
    const wearing = device.createBindGroup({ layout: needles.getBindGroupLayout(0), entries: [...pictures, sampler].map((resource, binding) => ({ binding, resource })) })

    trees.forEach((tree, row) => {
      const encoder = device.createCommandEncoder(), loadOp = row ? "load" : "clear"
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: samples.createView(), resolveTarget: whole.createView(), loadOp, storeOp: "store" }],
        depthStencilAttachment: { view: depth.createView(), depthLoadOp: loadOp, depthStoreOp: "store", depthClearValue: 1 },
      })
      for (const { name, streams, index, count } of tree) {
        pass.setPipeline(pipes[name] ?? needles)
        if (!pipes[name]) pass.setBindGroup(0, wearing)
        streams.forEach((stream, slot) => pass.setVertexBuffer(slot, stream))
        pass.setIndexBuffer(index, "uint32")
        for (let turn = 0; turn < VIEWS; turn++) {
          pass.setViewport(turn * WIDTH, row * HEIGHT, WIDTH, HEIGHT, 0, 1)
          pass.setScissorRect(turn * WIDTH, row * HEIGHT, WIDTH, HEIGHT)
          pass.drawIndexed(count, 1, 0, 0, turn)
        }
      }
      pass.end()
      queue.submit([encoder.finish()])
    })

    // A row's bytes are already a multiple of 256, as the copy needs.
    const bytesPerRow = size[0] * 4, out = device.createBuffer({ size: bytesPerRow * size[1], usage: COPY_DST | MAP_READ }), encoder = device.createCommandEncoder()
    encoder.copyTextureToBuffer({ texture: whole }, { buffer: out, bytesPerRow }, size)
    queue.submit([encoder.finish()])
    await out.mapAsync(MAP_READ)
    const pixels = new Uint8Array(out.getMappedRange()).slice()
    for (const used of [samples, depth, whole, out]) used.destroy()
    if (!pixels.some(value => value)) throw Error("Empty spruce atlas")
    return pixels
  }
}
