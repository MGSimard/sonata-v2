// Stands in for the part of WebGPU that the engine uses, in browsers that only have WebGL2. The engine doesn't know the difference.
import { OPEN, ROW } from "./key"
import { linker, type Linked, type Stage } from "./programs"
import { sorting } from "./sort"
import { Buffer, FORMATS, Texture, type View } from "./things"

interface Range { buffer: Buffer; offset?: number; size?: number }
type Resource = Range | View | WebGLSampler
interface Group { at: Map<number, Resource>; moving: number[] }
interface Layout { entries: GPUBindGroupLayoutEntry[] }
interface Pipe extends Omit<GPURenderPipelineDescriptor, "layout" | "vertex" | "fragment"> {
  link: { use(): Linked }
  buffers: GPUVertexBufferLayout[]
  targets: GPUColorTargetState[]
  /** Makes a picture's smaller sizes, which the card does by itself here. */
  halves: boolean
}
type Compute = { sort: string } | { draw: { use(): Linked } }
interface Bound { groups: Group[]; offsets: number[][] }

const isView = (one: Resource): one is View => "texture" in one
const NUMBERS: Record<string, readonly [size: number, type: "FLOAT" | "SHORT" | "UNSIGNED_SHORT" | "BYTE" | "UNSIGNED_INT", kind: "plain" | "share" | "whole"]> = {
  float32: [1, "FLOAT", "plain"], float32x2: [2, "FLOAT", "plain"], float32x3: [3, "FLOAT", "plain"], float32x4: [4, "FLOAT", "plain"],
  snorm16x4: [4, "SHORT", "share"], unorm16x2: [2, "UNSIGNED_SHORT", "share"], snorm8x4: [4, "BYTE", "share"], uint16x2: [2, "UNSIGNED_SHORT", "whole"], uint32: [1, "UNSIGNED_INT", "whole"],
}

function openContext(canvas: OffscreenCanvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" })
  if (!gl) throw new Error("This browser has neither WebGPU nor WebGL2.")
  if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("This graphics card can't draw light in WebGL2.")
  return gl
}

export function standIn(canvas: OffscreenCanvas) {
  const gl = openContext(canvas)
  const smooth = gl.getExtension("EXT_texture_filter_anisotropic"), link = linker(gl, reached), formats = FORMATS(gl)
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)

  // --- When the card is done ---

  const waiting: { fence: WebGLSync; done: () => void }[] = []
  let watching = false
  function watch() {
    while (waiting.length && gl.clientWaitSync(waiting[0]!.fence, 0, 0) !== gl.TIMEOUT_EXPIRED) {
      const { fence, done } = waiting.shift()!
      gl.deleteSync(fence)
      done()
    }
    watching = waiting.length > 0
    if (watching) setTimeout(watch, 1)
  }
  /** Resolves once the card has done everything asked of it so far. */
  function reached() {
    return new Promise<void>(done => {
      waiting.push({ fence: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, done })
      gl.flush()
      if (!watching) { watching = true; setTimeout(watch, 1) }
    })
  }

  // --- Where things are drawn ---

  const frames = new Map<string, { frame: WebGLFramebuffer; of: number[] }>(), blanks = new Map<string, WebGLRenderbuffer>()
  const exact = gl.createSampler()
  for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(exact, side, gl.NEAREST)

  function attach(place: number, { texture, layer, level }: View, averaged = false) {
    if (texture.samples && !averaged) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, texture.samples)
    else if (texture.target === gl.TEXTURE_3D) gl.framebufferTextureLayer(gl.FRAMEBUFFER, place, texture.image, level, layer)
    else gl.framebufferTexture2D(gl.FRAMEBUFFER, place, texture.target === gl.TEXTURE_CUBE_MAP ? gl.TEXTURE_CUBE_MAP_POSITIVE_X + layer : gl.TEXTURE_2D, texture.image, level)
  }
  /** A depth pass that leaves samples open needs a colour to take its alpha from. Nothing is written to it. */
  function blank(width: number, height: number) {
    const key = `${width} ${height}`
    let made = blanks.get(key)
    if (!made) {
      for (const old of blanks.values()) gl.deleteRenderbuffer(old)
      blanks.clear()
      blanks.set(key, made = gl.createRenderbuffer())
      gl.bindRenderbuffer(gl.RENDERBUFFER, made)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.R8, width, height)
    }
    return made
  }
  function frameOf(colours: readonly View[], depth?: View, averaged = false) {
    const all = depth ? [...colours, depth] : colours, bare = !colours.length && depth?.texture.samples && !averaged ? blank(depth.texture.width, depth.texture.height) : undefined
    const key = all.map(({ texture, layer, level }) => `${texture.id}/${layer}/${level}`).join() + `|${colours.length}${averaged ? "a" : ""}`
    const known = frames.get(key)
    if (known) return known.frame
    const frame = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    colours.forEach((view, i) => attach(gl.COLOR_ATTACHMENT0 + i, view, averaged))
    if (bare) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, bare)
    if (depth) attach(gl.DEPTH_ATTACHMENT, depth, averaged)
    gl.drawBuffers(bare ? [gl.COLOR_ATTACHMENT0] : colours.length ? colours.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE])
    if (import.meta.env.DEV) {
      const state = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
      if (state !== gl.FRAMEBUFFER_COMPLETE) console.error(`A picture can't be drawn to: ${state.toString(16)}`, all.map(({ texture: t }) => `${t.format} ${t.width}x${t.height} x${t.sampleCount}`).join())
    }
    frames.set(key, { frame, of: all.map(({ texture }) => texture.id) })
    return frame
  }
  function forget(id: number) {
    for (const [key, { frame, of }] of frames) if (of.includes(id)) { gl.deleteFramebuffer(frame); frames.delete(key) }
  }
  function copy(from: WebGLFramebuffer, to: WebGLFramebuffer | null, width: number, height: number, what: number, upsideDown = false) {
    gl.disable(gl.SCISSOR_TEST)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to)
    gl.blitFramebuffer(0, 0, width, height, 0, upsideDown ? height : 0, width, upsideDown ? 0 : height, what, gl.NEAREST)
  }
  const whole = (texture: Texture): View => ({ texture, layer: 0, level: 0, levels: texture.mipLevelCount })
  /** Lets the card average the samples of a picture that a shader is about to read. */
  function average(texture: Texture) {
    texture.stale = false
    const view = [whole(texture)], [colours, depth] = texture.deep ? [[], view[0]] : [view, undefined]
    copy(frameOf(colours, depth), frameOf(colours, depth, true), texture.width, texture.height, texture.deep ? gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT)
  }

  // --- What is set for the next draw ---

  const held = { program: undefined as WebGLProgram | undefined, pipe: undefined as Pipe | undefined, places: 0 }
  function bindPicture(unit: number, resource: Resource, sampler: WebGLSampler | undefined) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    if (isView(resource)) {
      const { texture, level, levels } = resource
      gl.bindTexture(texture.target, texture.image)
      const shown = `${level} ${levels}`
      if (texture.levels !== shown) {
        texture.levels = shown
        gl.texParameteri(texture.target, gl.TEXTURE_BASE_LEVEL, level)
        gl.texParameteri(texture.target, gl.TEXTURE_MAX_LEVEL, level + levels - 1)
      }
    } else gl.bindTexture(gl.TEXTURE_2D, (resource as Range).buffer.picture)
    gl.bindSampler(unit, sampler ?? exact)
  }
  function use({ program, pictures, blocks }: Linked, { groups, offsets }: Bound) {
    if (program !== held.program) gl.useProgram(held.program = program)
    for (const { unit, group, binding, sampler } of pictures) bindPicture(unit, groups[group]!.at.get(binding)!, sampler && groups[sampler[0]]!.at.get(sampler[1]) as WebGLSampler)
    for (const { point, group, binding } of blocks) {
      const { at, moving } = groups[group]!, { buffer, offset = 0, size = buffer.size - offset } = at.get(binding) as Range, turn = moving.indexOf(binding)
      gl.bindBufferRange(gl.UNIFORM_BUFFER, point, buffer.data, offset + (turn < 0 ? 0 : offsets[group]?.[turn] ?? 0), size)
    }
  }
  /** Averages whatever the next draw reads, before its own target is bound. */
  function settle({ pictures }: Linked, { groups }: Bound) {
    let settled = false
    for (const { group, binding } of pictures) {
      const one = groups[group]!.at.get(binding)!
      if (!isView(one)) (one as Range).buffer.picture
      else if (one.texture.samples && one.texture.stale) { average(one.texture); settled = true }
    }
    return settled
  }

  const COMPARE: Record<string, number> = { greater: gl.GREATER, "greater-equal": gl.GEQUAL, equal: gl.EQUAL, always: gl.ALWAYS, less: gl.LESS, "less-equal": gl.LEQUAL }
  const FACTOR: Record<string, number> = {
    zero: gl.ZERO, one: gl.ONE, "one-minus-src-alpha": gl.ONE_MINUS_SRC_ALPHA, "src-alpha": gl.SRC_ALPHA, constant: gl.CONSTANT_COLOR, "one-minus-constant": gl.ONE_MINUS_CONSTANT_COLOR, "one-minus-dst": gl.ONE_MINUS_DST_COLOR,
  }
  const turn = (what: number, on: boolean) => on ? gl.enable(what) : gl.disable(what)
  function set(pipe: Pipe, covering: boolean, hasDepth: boolean) {
    if (held.pipe === pipe) return
    held.pipe = pipe
    const { primitive, depthStencil, targets, multisample } = pipe, blend = targets[0]?.blend
    turn(gl.DEPTH_TEST, !!depthStencil && hasDepth)
    if (depthStencil) {
      gl.depthFunc(COMPARE[depthStencil.depthCompare!]!)
      gl.depthMask(!!depthStencil.depthWriteEnabled)
    }
    turn(gl.CULL_FACE, !!primitive?.cullMode && primitive.cullMode !== "none")
    if (primitive?.cullMode === "front" || primitive?.cullMode === "back") gl.cullFace(primitive.cullMode === "front" ? gl.FRONT : gl.BACK)
    // The translated shaders draw upside down, so that a picture's first row is its top, and that turns every triangle around.
    gl.frontFace(primitive?.frontFace === "cw" ? gl.CCW : gl.CW)
    turn(gl.BLEND, !!blend)
    if (blend) gl.blendFuncSeparate(FACTOR[blend.color.srcFactor!]!, FACTOR[blend.color.dstFactor!]!, FACTOR[blend.alpha.srcFactor!]!, FACTOR[blend.alpha.dstFactor!]!)
    const written = targets.length > 0 && targets[0]!.writeMask !== 0
    gl.colorMask(written, written, written, written)
    turn(gl.SAMPLE_ALPHA_TO_COVERAGE, covering && multisample?.count === 4)
  }
  function corners(buffers: GPUVertexBufferLayout[], bound: (Buffer | undefined)[], base: number, first: number) {
    let places = 0
    buffers.forEach(({ arrayStride, attributes, stepMode }, i) => {
      const each = stepMode === "instance"
      gl.bindBuffer(gl.ARRAY_BUFFER, bound[i]!.data)
      for (const { shaderLocation, offset, format } of attributes) {
        const [size, type, kind] = NUMBERS[format]!, at = offset + arrayStride * (each ? first : base)
        places |= 1 << shaderLocation
        if (kind === "whole") gl.vertexAttribIPointer(shaderLocation, size, gl[type], arrayStride, at)
        else gl.vertexAttribPointer(shaderLocation, size, gl[type], kind === "share", arrayStride, at)
        gl.vertexAttribDivisor(shaderLocation, each ? 1 : 0)
      }
    })
    for (let i = 0; i < 16; i++) if ((places ^ held.places) & 1 << i) places & 1 << i ? gl.enableVertexAttribArray(i) : gl.disableVertexAttribArray(i)
    held.places = places
  }

  // --- Passes ---

  type Command = () => void
  function renderPass({ colorAttachments, depthStencilAttachment: deep }: GPURenderPassDescriptor, commands: Command[]) {
    const colours = [...colorAttachments].map(one => one!), views = colours.map(({ view }) => view as unknown as View), depth = deep?.view as unknown as View | undefined
    const { texture: { width, height }, level } = views[0] ?? depth!, wide = Math.max(1, width >> level), high = Math.max(1, height >> level)
    const bound: Bound = { groups: [], offsets: [] }, buffers: (Buffer | undefined)[] = []
    let pipe: Pipe, index: Buffer | undefined, step = 4, frame: WebGLFramebuffer | undefined, view = [0, 0, wide, high], cut: number[] | undefined, constant = 0, halved = false

    const start = () => {
      frame = frameOf(views, depth)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.disable(gl.SCISSOR_TEST)
      gl.colorMask(true, true, true, true)
      gl.depthMask(true)
      held.pipe = undefined
      colours.forEach(({ loadOp, clearValue }, i) => {
        if (loadOp !== "clear") return
        const [r = 0, g = 0, b = 0, a = 0] = clearValue ? clearValue as number[] : []
        gl.clearBufferfv(gl.COLOR, i, [r, g, b, a === 2 ? OPEN : a])
      })
      if (deep?.depthLoadOp === "clear") gl.clearBufferfv(gl.DEPTH, 0, [deep.depthClearValue ?? 0])
      resume()
    }
    const resume = () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame!)
      gl.viewport(view[0]!, view[1]!, view[2]!, view[3]!)
      turn(gl.SCISSOR_TEST, !!cut)
      if (cut) gl.scissor(cut[0]!, cut[1]!, cut[2]!, cut[3]!)
    }
    const ready = (base: number, first: number) => {
      const linked = pipe.link.use()
      if (settle(linked, bound) && frame) resume()
      if (!frame) start()
      use(linked, bound)
      set(pipe, linked.covering, !!depth)
      gl.blendColor(constant, constant, constant, constant)
      corners(pipe.buffers, buffers, base, first)
      if (linked.firstInstance) gl.uniform1ui(linked.firstInstance, first)
      return pipe.primitive?.topology === "triangle-strip" ? gl.TRIANGLE_STRIP : gl.TRIANGLES
    }
    const add = (command: Command) => { inside.push(command) }, inside: Command[] = []
    commands.push(() => {
      for (const command of inside) command()
      if (halved) return
      if (!frame) start()
      colours.forEach(({ resolveTarget, storeOp }, i) => {
        const { texture } = views[i]!
        if (resolveTarget) copy(frameOf([views[i]!]), frameOf([resolveTarget as unknown as View]), wide, high, gl.COLOR_BUFFER_BIT)
        else if (texture.samples && storeOp === "store") texture.stale = true
      })
      if (depth?.texture.samples && deep?.depthStoreOp === "store") depth.texture.stale = true
    })
    return {
      setPipeline: (next: Pipe) => add(() => { pipe = next }),
      setBindGroup: (i: number, group: Group, offsets: number[] = []) => add(() => { bound.groups[i] = group; bound.offsets[i] = offsets }),
      setVertexBuffer: (i: number, buffer: Buffer) => add(() => { buffers[i] = buffer }),
      setIndexBuffer: (buffer: Buffer, format: GPUIndexFormat) => add(() => { index = buffer; step = format === "uint16" ? 2 : 4 }),
      setViewport: (...to: number[]) => add(() => { view = to; if (frame) resume() }),
      setScissorRect: (...to: number[]) => add(() => { cut = to; if (frame) resume() }),
      setBlendConstant: ([to = 0]: number[]) => add(() => { constant = to }),
      draw: (count: number, many = 1, from = 0, first = 0) => add(() => {
        if (pipe.halves) {
          // The first step makes every smaller size at once.
          halved = true
          const from = bound.groups[0]!.at.get(0) as View
          if (from.level || from.layer) return
          bindPicture(0, whole(from.texture), undefined)
          return gl.generateMipmap(from.texture.target)
        }
        if (many) gl.drawArraysInstanced(ready(0, first), from, count, many)
      }),
      drawIndexed: (count: number, many = 1, from = 0, base = 0, first = 0) => add(() => {
        if (!many) return
        const kind = ready(base, first)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index!.data)
        gl.drawElementsInstanced(kind, count, step === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, from * step, many)
      }),
      end() {},
    }
  }

  const slice = new Buffer(gl, { size: 16, usage: 64 }), layer: Group = { at: new Map([[0, { buffer: slice }]]), moving: [] }
  /** Compute shaders fill a volume slice by slice, or a storage buffer texel by texel. */
  function computePass(commands: Command[]) {
    const bound: Bound = { groups: [], offsets: [] }
    bound.groups[3] = layer
    let pipe: Compute
    const add = (command: Command) => { commands.push(command) }
    return {
      setPipeline: (next: Compute) => add(() => { pipe = next }),
      setBindGroup: (i: number, group: Group, offsets: number[] = []) => add(() => { bound.groups[i] = group; bound.offsets[i] = offsets }),
      dispatchWorkgroups: () => add(() => {
        if ("sort" in pipe) return sorting(pipe.sort, bound.groups[0]!.at as Map<number, Range>)
        const linked = pipe.draw.use(), into = [...bound.groups[1]!.at.values()].find(one => isView(one) && one.texture.target === gl.TEXTURE_3D) as View | undefined
        settle(linked, bound)
        gl.disable(gl.SCISSOR_TEST)
        held.pipe = undefined
        for (const what of [gl.DEPTH_TEST, gl.CULL_FACE, gl.BLEND, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(what)
        gl.colorMask(true, true, true, true)
        corners([], [], 0, 0)
        if (into) {
          const { width, height, depthOrArrayLayers } = into.texture
          for (let z = 0; z < depthOrArrayLayers; z++) {
            slice.write(0, new Uint8Array(Uint32Array.of(z, 0, 0, 0).buffer))
            gl.bindFramebuffer(gl.FRAMEBUFFER, frameOf([{ ...into, layer: z }]))
            gl.viewport(0, 0, width, height)
            use(linked, bound)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
          }
          return
        }
        const { buffer } = bound.groups[1]!.at.get(1) as Range
        gl.bindFramebuffer(gl.FRAMEBUFFER, rowsOf(buffer))
        gl.viewport(0, 0, ROW, buffer.rows)
        use(linked, bound)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }),
      end() {},
    }
  }
  const rows = new WeakMap<Buffer, WebGLFramebuffer>()
  function rowsOf(buffer: Buffer) {
    let frame = rows.get(buffer)
    if (!frame) {
      const { picture } = buffer
      rows.set(buffer, frame = gl.createFramebuffer())
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0)
    }
    return frame
  }

  // --- What the engine talks to ---

  let screen: Texture | undefined, drawn = false
  const made = <T extends Texture>(texture: T) => { texture.onDestroy = () => forget(texture.id); return texture }
  const context = {
    canvas,
    getCurrentTexture() {
      if (!screen || screen.width !== canvas.width || screen.height !== canvas.height) {
        screen?.destroy()
        screen = made(new Texture(gl, { size: [canvas.width, canvas.height], format: "rgba8unorm", usage: 0 }))
      }
      drawn = true
      return screen
    },
  }

  const stage = ({ module, entryPoint, constants }: GPUProgrammableStage): Stage => ({ module: module as unknown as Stage["module"], entryPoint, constants: constants as Record<string, number> })
  function pipeline({ vertex, fragment, layout: _, ...rest }: GPURenderPipelineDescriptor) {
    const halves = (vertex.module as unknown as Stage["module"]).code.includes("fn halve("), linking = halves ? undefined : link(stage(vertex), fragment && stage(fragment))
    return { linking, pipe: { ...rest, link: linking!, buffers: [...vertex.buffers ?? []].map(one => one!), targets: [...fragment?.targets ?? []].map(one => one!), halves } satisfies Pipe }
  }
  function compute({ compute: { module, entryPoint, constants } }: GPUComputePipelineDescriptor) {
    const { code } = module as unknown as Stage["module"]
    if (code.includes("counting sort")) return { pipe: { sort: entryPoint!, getBindGroupLayout: () => ({ entries: [] }) } }
    const linking = link({ module: { code }, entryPoint: "screen" }, stage({ module, entryPoint, constants } as GPUProgrammableStage))
    return { linking, pipe: { draw: linking } }
  }

  const device = {
    lost: new Promise<{ message: string }>(lost => canvas.addEventListener("webglcontextlost", () => lost({ message: "WebGL2 took it back." }))),
    addEventListener() {},
    createShaderModule: ({ code }: { code: string }) => ({ code }),
    createBindGroupLayout: ({ entries }: Layout): Layout => ({ entries }),
    createPipelineLayout: () => ({}),
    createBindGroup: ({ layout, entries }: { layout: Layout; entries: { binding: number; resource: Resource | Texture | Buffer }[] }): Group => ({
      at: new Map(entries.map(({ binding, resource }) => [binding, resource instanceof Texture ? resource.createView() : resource instanceof Buffer ? { buffer: resource } : resource])), moving: layout.entries.filter(({ buffer }) => buffer?.hasDynamicOffset).map(({ binding }) => binding),
    }),
    createSampler({ magFilter, minFilter, mipmapFilter, addressModeU, addressModeV, maxAnisotropy }: GPUSamplerDescriptor = {}) {
      const sampler = gl.createSampler(), soft = minFilter === "linear"
      gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, magFilter === "linear" ? gl.LINEAR : gl.NEAREST)
      gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, mipmapFilter === "linear" ? gl.LINEAR_MIPMAP_LINEAR : soft ? gl.LINEAR : gl.NEAREST)
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, addressModeU === "repeat" ? gl.REPEAT : gl.CLAMP_TO_EDGE)
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, addressModeV === "repeat" ? gl.REPEAT : gl.CLAMP_TO_EDGE)
      gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE)
      if (smooth && maxAnisotropy) gl.samplerParameterf(sampler, smooth.TEXTURE_MAX_ANISOTROPY_EXT, maxAnisotropy)
      return sampler
    },
    createBuffer: (how: GPUBufferDescriptor) => new Buffer(gl, how),
    createTexture: (how: GPUTextureDescriptor) => made(new Texture(gl, how)),
    createRenderPipeline: (how: GPURenderPipelineDescriptor) => pipeline(how).pipe,
    async createRenderPipelineAsync(how: GPURenderPipelineDescriptor) { const { linking, pipe } = pipeline(how); await linking?.built(); return pipe },
    createComputePipeline: (how: GPUComputePipelineDescriptor) => compute(how).pipe,
    async createComputePipelineAsync(how: GPUComputePipelineDescriptor) { const { linking, pipe } = compute(how); await linking?.built(); return pipe },
    createCommandEncoder() {
      const commands: Command[] = []
      return { beginRenderPass: (how: GPURenderPassDescriptor) => renderPass(how, commands), beginComputePass: () => computePass(commands), clearBuffer() {}, finish: () => commands }
    },
    queue: {
      writeBuffer(buffer: Buffer, offset: number, data: ArrayBufferView & { BYTES_PER_ELEMENT?: number }, from = 0, count?: number) {
        const each = data.BYTES_PER_ELEMENT ?? 1
        buffer.write(offset, new Uint8Array(data.buffer, data.byteOffset + from * each, count === undefined ? data.byteLength - from * each : count * each))
      },
      writeTexture({ texture }: { texture: Texture }, data: ArrayBufferView, _: unknown, [width, height]: [number, number]) {
        const [, format, type] = formats[texture.format]!
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(texture.target, texture.image)
        gl.texSubImage2D(texture.target, 0, 0, 0, width, height, format, type, new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
      },
      copyExternalImageToTexture({ source }: { source: ImageBitmap }, { texture, origin = [0, 0, 0] }: { texture: Texture; origin?: number[] }) {
        const [, format, type] = formats[texture.format]!
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(texture.target, texture.image)
        gl.texSubImage2D(texture.target === gl.TEXTURE_CUBE_MAP ? gl.TEXTURE_CUBE_MAP_POSITIVE_X + origin[2]! : texture.target, 0, 0, 0, format, type, source)
      },
      submit(all: Command[][]) {
        for (const commands of all) for (const command of commands) command()
        if (drawn) copy(frameOf([whole(screen!)]), null, screen!.width, screen!.height, gl.COLOR_BUFFER_BIT, true)
        drawn = false
        if (import.meta.env.DEV) for (let wrong; (wrong = gl.getError());) console.error("WebGL2 refused something:", wrong.toString(16))
      },
      onSubmittedWorkDone: reached,
    },
  }
  return { device: device as unknown as GPUDevice, context: context as unknown as GPUCanvasContext }
}
