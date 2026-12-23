// What the engine puts on the graphics card, kept in WebGL2.
import { ROW } from "./key"

type GL = WebGL2RenderingContext
const STORAGE = 128, UNIFORM = 64, INDEX = 16, VERTEX = 32

/** The ten bits a colour of PACKED are not enough once the card averages the samples, so it gets sixteen. */
export const FORMATS = (gl: GL): Record<string, readonly [inside: number, format: number, type: number]> => ({
  "rgba8unorm": [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], "rgba8unorm-srgb": [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE], "rg8unorm": [gl.RG8, gl.RG, gl.UNSIGNED_BYTE],
  "rgba16float": [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], "rgb10a2unorm": [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], "rg11b10ufloat": [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
  "r16float": [gl.R16F, gl.RED, gl.HALF_FLOAT], "r32float": [gl.R32F, gl.RED, gl.FLOAT], "depth32float": [gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT],
})

let count = 0

export class Buffer {
  readonly size: number
  readonly usage: number
  /** What it holds, where something other than the card may read it. */
  readonly bytes: Uint8Array<ArrayBuffer> | undefined
  /** What the sort leaves for its last step. */
  order: Uint32Array | undefined
  readonly #gl: GL
  readonly #target: number
  #staged: Uint8Array<ArrayBuffer> | undefined
  #data: WebGLBuffer | undefined
  #picture: WebGLTexture | undefined

  constructor(gl: GL, { size, usage, mappedAtCreation }: GPUBufferDescriptor) {
    this.#gl = gl
    this.size = Math.ceil(size / 16) * 16
    this.usage = usage
    this.#target = usage & INDEX ? gl.ELEMENT_ARRAY_BUFFER : usage & UNIFORM ? gl.UNIFORM_BUFFER : gl.ARRAY_BUFFER
    if (usage & STORAGE || usage & UNIFORM) this.bytes = new Uint8Array(this.size)
    if (mappedAtCreation) this.#staged = this.bytes ?? new Uint8Array(this.size)
    else if (usage & (INDEX | VERTEX | UNIFORM)) this.#fill()
  }

  getMappedRange() { return this.#staged!.buffer }
  unmap() {
    if (this.usage & (INDEX | VERTEX | UNIFORM)) this.#fill(this.#staged)
    this.#staged = undefined
  }

  #fill(data?: Uint8Array<ArrayBuffer>) {
    const gl = this.#gl
    this.#data = gl.createBuffer()
    gl.bindBuffer(this.#target, this.#data)
    const often = data ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW
    if (data) gl.bufferData(this.#target, data, often)
    else gl.bufferData(this.#target, this.size, often)
  }

  write(offset: number, data: Uint8Array) {
    const gl = this.#gl
    this.bytes?.set(data, offset)
    if (this.#data) {
      gl.bindBuffer(this.#target, this.#data)
      gl.bufferSubData(this.#target, offset, data)
    }
    if (this.#picture) this.#paint(offset, data.byteLength)
  }

  get data() { return this.#data! }
  get rows() { return Math.ceil(this.size / 16 / ROW) }
  /** The same bytes as a picture of whole numbers, four to a texel, for the shaders to look things up in. */
  get picture() {
    if (this.#picture) return this.#picture
    const gl = this.#gl
    this.#picture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.#picture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, ROW, this.rows)
    this.#paint(0, this.size)
    return this.#picture
  }

  #paint(offset: number, length: number) {
    const gl = this.#gl, numbers = new Uint32Array(this.bytes!.buffer)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.#picture!)
    let at = Math.floor(offset / 16)
    for (const end = Math.ceil((offset + length) / 16); at < end;) {
      const x = at % ROW, y = Math.floor(at / ROW), wide = Math.min(ROW - x, end - at), high = x ? 1 : Math.max(1, Math.floor((end - at) / ROW))
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, wide, high, gl.RGBA_INTEGER, gl.UNSIGNED_INT, numbers, at * 4)
      at += wide * high
    }
  }

  destroy() {
    this.#gl.deleteBuffer(this.#data ?? null)
    this.#gl.deleteTexture(this.#picture ?? null)
  }
}

export class Texture {
  readonly id = ++count
  readonly width: number
  readonly height: number
  readonly depthOrArrayLayers: number
  readonly mipLevelCount: number
  readonly sampleCount: number
  readonly format: GPUTextureFormat
  readonly target: number
  readonly deep: boolean
  /** Many samples a pixel, which only a render pass can reach. */
  readonly samples: WebGLRenderbuffer | undefined
  /** Whether the samples changed since they were last averaged. */
  stale = false
  levels = ""
  onDestroy = () => {}
  readonly #gl: GL
  #image: WebGLTexture | undefined

  constructor(gl: GL, { size, format, dimension = "2d", mipLevelCount = 1, sampleCount = 1 }: GPUTextureDescriptor) {
    this.#gl = gl
    const [width, height = 1, layers = 1] = size as number[]
    this.width = width!
    this.height = height
    this.depthOrArrayLayers = layers
    this.format = format
    this.mipLevelCount = mipLevelCount
    this.sampleCount = sampleCount
    this.deep = format === "depth32float"
    this.target = dimension === "3d" ? gl.TEXTURE_3D : layers === 6 ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D
    if (sampleCount > 1) {
      this.samples = gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.samples)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, sampleCount, FORMATS(gl)[format]![0], this.width, height)
    } else this.image
  }

  /** What shaders read. For many samples a pixel, their average. */
  get image() {
    if (this.#image) return this.#image
    const gl = this.#gl, [inside] = FORMATS(gl)[this.format]!
    this.#image = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(this.target, this.#image)
    if (this.target === gl.TEXTURE_3D) gl.texStorage3D(this.target, this.mipLevelCount, inside, this.width, this.height, this.depthOrArrayLayers)
    else gl.texStorage2D(this.target, this.mipLevelCount, inside, this.width, this.height)
    return this.#image
  }

  createView({ baseArrayLayer = 0, baseMipLevel = 0, mipLevelCount = this.mipLevelCount - baseMipLevel }: GPUTextureViewDescriptor = {}): View {
    return { texture: this, layer: baseArrayLayer, level: baseMipLevel, levels: mipLevelCount }
  }

  destroy() {
    this.onDestroy()
    this.#gl.deleteTexture(this.#image ?? null)
    this.#gl.deleteRenderbuffer(this.samples ?? null)
  }
}
export interface View { texture: Texture; layer: number; level: number; levels: number }
