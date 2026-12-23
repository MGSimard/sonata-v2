// Runs the engine's own pipeline code against a graphics card that isn't there, and returns every shader it asks for.
import { createServer } from "vite"

/** The blossom's pictures are painted in a browser. Here each fills its whole tile, which only makes the cards a little larger. */
function blossom() {
  const width = 128, half = width / 2, data = new Uint8Array(width * width * 4)
  for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) if (x % half > 0 && x % half < half - 1 && y % half > 0 && y % half < half - 1) data[(y * width + x) * 4 + 3] = 255
  return { data, width }
}

export async function collect(root) {
  const vite = await createServer({ root, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error" })
  const load = path => vite.ssrLoadModule(path), asked = []
  const pipeline = scene => ({ vertex, fragment, compute, ...rest }) => {
    asked.push({ scene, vertex, fragment, compute, rest })
    return { getBindGroupLayout: () => ({}) }
  }
  const gpuFor = scene => {
    const device = {
      createShaderModule: ({ code }) => ({ code }), createBindGroupLayout: () => ({}), createPipelineLayout: () => ({}), createSampler: () => ({}),
      createRenderPipeline: pipeline(scene), createComputePipeline: pipeline(scene),
      createRenderPipelineAsync: async one => pipeline(scene)(one), createComputePipelineAsync: async one => pipeline(scene)(one),
    }
    return { device, layout: () => ({}), light: "rg11b10ufloat", screen: "rgba8unorm" }
  }
  try {
    const { treeShader } = await load("/src/render/tree.ts")
    const horizon = await load("/src/render/pipelines.ts"), winter = await load("/src/render/winter/pipelines.ts"), room = await load("/src/render/after-hours/pipelines.ts")
    const gpu = gpuFor("horizon"), tree = treeShader(gpu, blossom())
    for (const petals of [260, 620, 1100]) await horizon.buildPipelines(gpu, {}, tree, petals)
    await winter.buildPipelines(gpuFor("winter"), {})
    await room.buildPipelines(gpuFor("after-hours"), {})
    const text = async path => (await load(`/src/render/shaders/${path}.wgsl?raw`)).default, frame = await text("frame"), common = await text("common")
    return { asked, light: frame + common.replace(/@group\(0\) @binding\(9\).*\n/, "") + await text("gather"), glaze: await text("glaze"), key: await load("/src/render/webgl/key.ts") }
  } finally {
    await vite.close()
  }
}
