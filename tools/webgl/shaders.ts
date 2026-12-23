import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import type { Plugin } from "vite"
import type { Shader } from "virtual:webgl-shaders"
import { adapt } from "./adapt.ts"
import { collect } from "./collect.ts"

const ID = "virtual:webgl-shaders"
const RESOLVED = `\0${ID}`

interface Job { code: string; stage: "vertex" | "fragment"; entry: string; constants: Record<string, number> }
type Place = [group: number, binding: number]
interface Answer { glsl: string; pictures: { name: string; at: Place; sampler: Place | null }[]; blocks: { name: string; at: Place }[]; error?: string }

/** naga, from tools/webgl/translate. */
async function translator() {
  const { instance } = await WebAssembly.instantiate(readFileSync(new URL("./translate.wasm", import.meta.url)))
  const { memory, room, answer } = instance.exports as { memory: WebAssembly.Memory; room(size: number): number; answer(at: number, size: number): number }
  return (jobs: Job[]) => {
    const question = new TextEncoder().encode(JSON.stringify(jobs)), at = room(question.length)
    new Uint8Array(memory.buffer).set(question, at)
    const out = answer(at, question.length), size = new DataView(memory.buffer).getUint32(out, true)
    return JSON.parse(new TextDecoder().decode(new Uint8Array(memory.buffer, out + 4, size))) as Answer[]
  }
}

/** Every shader of the engine for browsers without WebGPU. `parts` holds each piece of code once, because most shaders share most of theirs. */
export async function translateShaders(root: string) {
  const [{ asked, light, glaze, key, files }, translate] = await Promise.all([collect(root), translator()])
  const { keyOf, variantOf, ROW, OPEN } = key, jobs = new Map<string, Job & { covering: boolean }>()
  function want(module: string, stage: Job["stage"], entry: string, constants: Record<string, number> = {}, named = entry) {
    const id = `${keyOf(module)}.${variantOf(stage, named, constants)}`
    const { code, covering } = adapt(module, { row: ROW, open: OPEN }), seen = jobs.get(id)
    // The browser finds a shader by its code without the numbers.
    if (seen && seen.code !== code) throw new Error(`Two shaders called ${entry} differ only in their numbers, so a browser without WebGPU can't tell them apart. Make the number a constant of the pipeline.`)
    if (seen) return
    const known = Object.fromEntries(Object.entries(constants).filter(([name]) => new RegExp(`override ${name}\\b`).test(code)))
    jobs.set(id, { code, stage, entry, constants: known, covering: stage === "fragment" && covering.includes(entry) })
  }
  for (const { vertex, fragment, compute } of asked) {
    if (compute) {
      want(compute.module.code, "vertex", "screen")
      want(compute.module.code, "fragment", compute.entryPoint!, compute.constants)
    } else if (vertex) {
      want(vertex.module.code, "vertex", vertex.entryPoint!, vertex.constants)
      if (fragment) want(fragment.module.code, "fragment", fragment.entryPoint!, fragment.constants)
    }
  }
  want(light, "vertex", "screen")
  for (const SEEN of [0, 1]) want(light, "fragment", "gather", { SEEN })
  want(glaze, "vertex", "corner", {}, "")
  want(glaze, "fragment", "glaze", {}, "")

  const answers = translate([...jobs.values()]), parts = new Map<string, number>(), texts = new Map<string, number>(), shaders: Record<string, Shader> = {}, wrong = new Map<string, string[]>()
  ;[...jobs].forEach(([id, { entry, covering }], i) => {
    const { error, glsl, pictures, blocks } = answers[i]!
    if (error) return wrong.set(error, [...wrong.get(error) ?? [], entry])
    const text = glsl.replace(/^ +/gm, "").split("\n\n").map(part => { if (!parts.has(part)) parts.set(part, parts.size); return parts.get(part)! }).join()
    if (!texts.has(text)) texts.set(text, texts.size)
    shaders[id] = { text: texts.get(text)!, pictures: pictures.map(({ name, at, sampler }) => [name, ...at, ...sampler ?? []]), blocks: blocks.map(({ name, at }) => [name, ...at]), ...covering ? { covering } : {} }
  })
  if (wrong.size) throw new Error(`These shaders have no WebGL2 version. tools/webgl/adapt.ts rewrites what WebGL2 lacks.\n${[...wrong].map(([error, entries]) => `\n${entries.join(", ")}: ${error.slice(0, 900)}`).join("\n")}`)
  return { translated: { parts: [...parts.keys()], texts: [...texts.keys()].map(text => text.split(",").map(Number)), shaders }, files }
}

/** Translates the shaders whenever the app is built, so the two versions can't drift apart. The dev server does it when a page asks for /?webgl. */
export function webglShaders(root = resolve(".")): Plugin {
  return {
    name: "sonata-webgl-shaders",
    resolveId: id => (id === ID ? RESOLVED : undefined),
    async load(id) {
      if (id !== RESOLVED) return
      const { translated, files } = await translateShaders(root)
      for (const file of [...files, ...["adapt.ts", "collect.ts", "translate.wasm"].map(name => join(root, "tools/webgl", name))]) this.addWatchFile(file)
      return `export const { parts, texts, shaders } = JSON.parse(${JSON.stringify(JSON.stringify(translated))})`
    },
  }
}
