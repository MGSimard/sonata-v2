// Runs the engine's own pipeline code against a graphics card that isn't there, and returns every shader it asks for.
import { createServer } from "vite"
import type * as Key from "../../src/render/webgl/key.ts"

interface Stage { module: { code: string }; entryPoint?: string; constants?: Record<string, number> }
interface Asked { vertex?: Stage; fragment?: Stage; compute?: Stage }

/** The blossom's pictures are painted in a browser. Here each fills its whole tile, which only makes the cards a little larger. */
function blossom() {
  const width = 128, half = width / 2, data = new Uint8Array(width * width * 4)
  for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) if (x % half > 0 && x % half < half - 1 && y % half > 0 && y % half < half - 1) data[(y * width + x) * 4 + 3] = 255
  return { data, width }
}

export async function collect(root: string) {
  const vite = await createServer({ root, configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error" })
  const load = (path: string) => vite.ssrLoadModule(path), asked: Asked[] = []
  const pipeline = (one: Asked) => {
    asked.push(one)
    return { getBindGroupLayout: () => ({}) }
  }
  const gpu = {
    device: {
      createShaderModule: ({ code }: { code: string }) => ({ code }), createBindGroupLayout: () => ({}), createPipelineLayout: () => ({}), createSampler: () => ({}),
      createRenderPipeline: pipeline, createComputePipeline: pipeline,
      createRenderPipelineAsync: async (one: Asked) => pipeline(one), createComputePipelineAsync: async (one: Asked) => pipeline(one),
    },
    layout: () => ({}), light: "rg11b10ufloat", screen: "rgba8unorm",
  }
  try {
    const { treeShader } = await load("/src/render/tree.ts")
    const horizon = await load("/src/render/pipelines.ts"), winter = await load("/src/render/winter/pipelines.ts"), room = await load("/src/render/after-hours/pipelines.ts"), print = await load("/src/render/print/pipelines.ts")
    const tree = treeShader(gpu, blossom())
    for (const petals of [260, 620, 1100]) await horizon.buildPipelines(gpu, {}, tree, petals)
    await winter.buildPipelines(gpu, {})
    await room.buildPipelines(gpu, {})
    await print.buildPipelines(gpu, {})
    const text = async (path: string) => (await load(`/src/render/shaders/${path}.wgsl?raw`)).default as string, frame = await text("frame"), common = await text("common")
    const key = await load("/src/render/webgl/key.ts") as typeof Key
    // What to watch for changes.
    const files = [...vite.moduleGraph.fileToModulesMap.keys()].map(file => file.replace(/\?.*/, "")).filter(file => !file.includes("node_modules"))
    return {
      asked, key, files: [...new Set(files)], light: frame + common.replace(/@group\(0\) @binding\(9\).*\n/, "") + await text("gather"), glaze: await text("glaze"),
    }
  } finally {
    await vite.close()
  }
}
