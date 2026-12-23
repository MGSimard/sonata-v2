// Finds the translated shaders and links them.
import { keyOf, variantOf } from "./key"
import translated from "./shaders.json"

type GL = WebGL2RenderingContext
interface Shader { text: number; pictures: (string | number)[][]; blocks: (string | number)[][]; covering?: boolean }
const { texts, shaders } = translated as unknown as { texts: string[]; shaders: Record<string, Shader> }
const NOTHING = "#version 300 es\nprecision highp float;\nvoid main() {}"

/** `sampler` is where the sampler that goes with a picture is bound, if it has one. */
export interface Linked {
  program: WebGLProgram
  pictures: { unit: number; group: number; binding: number; sampler: readonly [group: number, binding: number] | undefined }[]
  blocks: { point: number; group: number; binding: number }[]
  firstInstance: WebGLUniformLocation | null
  covering: boolean
}
export interface Stage { module: { code: string }; entryPoint?: string | undefined; constants?: Record<string, number> | undefined }

const keys = new WeakMap<object, string>()
const nameOf = ({ module, entryPoint = "", constants }: Stage, stage: "vertex" | "fragment") => {
  let key = keys.get(module)
  if (!key) keys.set(module, key = keyOf(module.code))
  return `${key}.${variantOf(stage, entryPoint, constants)}`
}

export function linker(gl: GL, reached: () => Promise<void>) {
  const parallel = gl.getExtension("KHR_parallel_shader_compile"), compiled = new Map<number, WebGLShader>(), linked = new Map<string, { program: WebGLProgram; done?: Linked; parts: Shader[]; names: string }>()
  function compile(stage: number, text: number) {
    const known = compiled.get(text)
    if (known) return known
    const shader = gl.createShader(stage)!
    gl.shaderSource(shader, text < 0 ? NOTHING : texts[text]!)
    gl.compileShader(shader)
    compiled.set(text, shader)
    return shader
  }
  function find(stage: Stage, kind: "vertex" | "fragment") {
    const name = nameOf(stage, kind), shader = shaders[name]
    if (!shader) throw new Error(`${name} has no WebGL2 version. Run node tools/webgl-shaders.mjs.`)
    return shader
  }

  return (vertex: Stage, fragment: Stage | undefined) => {
    const parts = [find(vertex, "vertex"), ...fragment ? [find(fragment, "fragment")] : []], [v, f] = parts, key = `${v!.text} ${f?.text ?? -1}`
    let one = linked.get(key)
    if (!one) {
      const program = gl.createProgram()!
      gl.attachShader(program, compile(gl.VERTEX_SHADER, v!.text))
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, f?.text ?? -1))
      gl.linkProgram(program)
      linked.set(key, one = { program, parts, names: `${vertex.entryPoint} and ${fragment?.entryPoint}` })
    }
    const { program } = one
    return {
      /** Resolves once the browser has built it, without making anything wait. */
      async built() {
        // Firefox can't say when, and asking before then holds up this whole thread, the tree's worker with it.
        if (!parallel) await reached()
        while (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await new Promise(next => setTimeout(next, 4))
        return this.use()
      },
      use(): Linked {
        if (one.done) return one.done
        if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
          const said = [gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program)!.map(shader => gl.getShaderInfoLog(shader))].filter(Boolean).join("\n")
          throw new Error(`${one.names} didn't link: ${said}`)
        }
        gl.useProgram(program)
        let unit = 0, point = 0
        const pictures: Linked["pictures"] = [], blocks: Linked["blocks"] = []
        for (const part of one.parts) {
          for (const [name, group, binding, ...sampler] of part.pictures) {
            const place = gl.getUniformLocation(program, name as string)
            if (!place) continue
            gl.uniform1i(place, unit)
            pictures.push({ unit: unit++, group: group as number, binding: binding as number, sampler: sampler.length ? sampler as [number, number] : undefined })
          }
          for (const [name, group, binding] of part.blocks) {
            const index = gl.getUniformBlockIndex(program, name as string)
            if (index === gl.INVALID_INDEX) continue
            gl.uniformBlockBinding(program, index, point)
            blocks.push({ point: point++, group: group as number, binding: binding as number })
          }
        }
        return one.done = { program, pictures, blocks, firstInstance: gl.getUniformLocation(program, "naga_vs_first_instance"), covering: one.parts.some(part => part.covering) }
      },
    }
  }
}
