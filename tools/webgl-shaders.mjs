// Translates every shader of the engine for browsers without WebGPU: node tools/webgl-shaders.mjs
import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { adapt } from "./webgl/adapt.mjs"
import { collect } from "./webgl/collect.mjs"

const root = fileURLToPath(new URL("..", import.meta.url)), { asked, light, glaze, key } = await collect(root)
const { keyOf, variantOf, ROW, OPEN } = key, jobs = new Map()
function want(module, stage, entry, constants, { named = entry, code = module } = {}) {
  const id = `${keyOf(module)}.${variantOf(stage, named, constants)}`
  if (jobs.has(id)) return
  const made = adapt(code, { row: ROW, open: OPEN }), known = Object.fromEntries(Object.entries(constants ?? {}).filter(([name]) => new RegExp(`override ${name}\\b`).test(made.code)))
  jobs.set(id, { code: made.code, stage, entry, constants: known, covering: stage === "fragment" && made.covering.includes(entry) })
}
for (const { vertex, fragment, compute } of asked) {
  if (compute) {
    want(compute.module.code, "vertex", "screen")
    want(compute.module.code, "fragment", compute.entryPoint, compute.constants)
  } else {
    want(vertex.module.code, "vertex", vertex.entryPoint, vertex.constants)
    if (fragment) want(fragment.module.code, "fragment", fragment.entryPoint, fragment.constants)
  }
}
want(light, "vertex", "screen")
for (const SEEN of [0, 1]) want(light, "fragment", "gather", { SEEN })
want(glaze, "vertex", "corner", undefined, { named: "" })
want(glaze, "fragment", "glaze", undefined, { named: "" })

const all = [...jobs.values()], started = Date.now()
const answers = JSON.parse(execFileSync("cargo", ["run", "--quiet", "--manifest-path", `${root}/tools/webgl/translate/Cargo.toml`], { input: JSON.stringify(all), maxBuffer: 1 << 28, stdio: ["pipe", "pipe", "inherit"] }))
const texts = [], shaders = {}, wrong = new Map()
;[...jobs.keys()].forEach((id, i) => {
  const { error, glsl, pictures, blocks } = answers[i], { entry, covering } = all[i]
  if (error) return wrong.set(error, [...wrong.get(error) ?? [], entry])
  let text = texts.indexOf(glsl)
  if (text < 0) text = texts.push(glsl) - 1
  shaders[id] = { text, pictures: pictures.map(({ name, at, sampler }) => [name, ...at, ...sampler ?? []]), blocks: blocks.map(({ name, at }) => [name, ...at]), ...covering ? { covering } : {} }
})
for (const [error, entries] of wrong) console.log(`\n== ${entries.join(", ")}\n${error.slice(0, 900)}`)
const file = JSON.stringify({ texts, shaders })
writeFileSync(`${root}/src/render/webgl/shaders.json`, file)
console.log(`${Object.keys(shaders).length} of ${jobs.size} shaders in ${texts.length} texts, ${Math.round(file.length / 1000)} kB, ${Date.now() - started} ms`)
process.exit(wrong.size ? 1 : 0)
