import type { Moment } from "../../audio/ambience"
import type { PrintMoment } from "../../audio/print-air"
import type { Quality } from "../../graphics/protocol"
import { depthOf, Film, fresh } from "../film"
import { DEPTH, HDR, INDEX, UNIFORM, VERTEX, type Gpu } from "../gpu"
import type { Instrument } from "../instrument"
import { VIEW } from "../lens"
import { draw } from "../surfaces"
import type { Sight, SceneView } from "../view"
import { air } from "./air"
import { drawPicture, METRE, PITCH, SHEET, STAGE } from "./drawing"
import { inkData, paper } from "./inks"
import { PrintMusic } from "./music"
import { BLOCKS, buildPipelines, commonLayout, DROPS, LIMBS, ROOTS, STREAMS, type Built } from "./pipelines"
import { Printing } from "./printing"

/** What the piano's picture shows around the middle of the keyboard, in metres: left, right, down and up. */
const AROUND = { left: 1.35, right: 2.75, down: .35, up: 2.1 }
/** Metres from the keyboard to the middle of the whole group. */
const LEAN = .55
/** The piano is seen exactly from the side, as the bridge is. */
const YAW = Math.PI / 2
/** The player's stool and the far end of the eye, and the bridge's deck. Narrow and low screens are framed around these. */
const LEFT = 548, RIGHT = 1068, FOOT = 605
/** Metres nobody can see at this size. */
const FINE = .004

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))

/** Where everything starts in the numbers the shaders read. */
const AT = { life: 24, drops: 28, limbs: 28 + DROPS * 4, roots: 28 + DROPS * 4 + LIMBS * 12, inks: 0, streams: 0, blocks: 0, end: 0 }
AT.inks = AT.roots + ROOTS * 4
AT.streams = AT.inks + inkData.length
AT.blocks = AT.streams + STREAMS * 12
AT.end = AT.blocks + BLOCKS * 4

let picture: ReturnType<typeof drawPicture> | undefined

export async function openPrint(opening: Promise<Gpu>, _quality: Quality, playing: Promise<Instrument>): Promise<SceneView> {
  const building = opening.then(async gpu => {
    const layout = gpu.device.createBindGroupLayout({ entries: commonLayout })
    return { gpu, layout, built: await gpu.once("print", () => buildPipelines(gpu, layout)) }
  })
  const [{ gpu, layout, built }, piano] = await Promise.all([building, playing])
  return new Print(gpu, layout, built, piano)
}

/** A woodblock print that is drawn anew in every frame. The camera never moves, so there is no world around it. */
class Print implements SceneView {
  onMoment: (moment: Moment) => void = () => {}
  readonly #gpu: Gpu
  readonly #built: Built
  readonly #piano: Instrument
  readonly #film: Film
  readonly #music = new PrintMusic()
  readonly #printing: Printing
  readonly #picture: { corners: GPUBuffer; index: GPUBuffer; solid: number; behind: number; all: number }
  readonly #lens: GPUBuffer
  readonly #frame = new Float32Array(320)
  readonly #print: GPUBuffer
  readonly #numbers: Float32Array
  #textures: GPUTexture[] = []
  #sheet!: GPUTextureView; #figure!: GPUTextureView; #figured!: GPUTextureView; #inked!: GPUTextureView; #order!: GPUTextureView; #flat!: GPUTextureView
  #groups!: { sheet: GPUBindGroup; staged: GPUBindGroup; pulled: GPUBindGroup }
  #full: [number, number] = [1, 1]
  #size: [number, number] = [1, 1]
  #wanted: [width: number, height: number, scale: number] | undefined
  #visible = 1
  #shown = false
  #anew = true
  #last = 0
  #told = 0

  constructor(gpu: Gpu, layout: GPUBindGroupLayout, built: Built, piano: Instrument) {
    const { device, buffer, room, pixels } = gpu, { corners, index, solid, behind, stage, limbs, roots, blocks } = picture ??= drawPicture(), linear = { magFilter: "linear", minFilter: "linear" } as const
    this.#gpu = gpu
    this.#built = built
    this.#printing = new Printing(blocks)
    const tell = (moment: PrintMoment) => this.onMoment({ kind: "print", moment })
    this.#music.onLife = kind => tell({ kind })
    this.#printing.onSky = x => tell({ kind: "sky", from: (x - this.#numbers[0]!) / (this.#printing.wide / 2) })
    this.#piano = piano
    this.#picture = { corners: buffer(corners, VERTEX), index: buffer(index, INDEX), solid, behind, all: index.length }
    this.#lens = room(this.#frame.byteLength, UNIFORM)
    const numbers = this.#numbers = new Float32Array(AT.end)
    numbers.set([...paper, 1], 16)
    numbers.set(limbs.flat(), AT.limbs)
    numbers[AT.life + 3] = stage
    roots.forEach((root, i) => numbers.set(root, AT.roots + i * 4))
    numbers.set(inkData, AT.inks)
    this.#print = room(numbers.byteLength, UNIFORM)
    this.#film = new Film(gpu, device.createBindGroup({ layout, entries: [
      { binding: 0, resource: { buffer: this.#lens, size: 256 } }, { binding: 1, resource: { buffer: this.#lens, size: 128 } }, { binding: 2, resource: { buffer: this.#print } },
      { binding: 3, resource: device.createSampler({ ...linear, mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat" }) }, { binding: 4, resource: device.createSampler(linear) },
      { binding: 5, resource: pixels(air(), 256) },
    ] }))
    this.#look()
  }

  get timer() { return this.#film.timer }
  get shown() { return this.#shown }
  get size() { return this.#size }
  press(id: number, place: number, time: number) {
    this.#printing.press(id, place, time, this.#music.played, this.#music.stirring)
    this.#music.press(id)
  }
  release(id: number, time = this.#last) {
    this.#printing.release(id, time)
    this.#music.release(id)
  }
  resize(width: number, height: number, scale: number) { this.#wanted = [width, height, scale] }

  /** The piano is seen without perspective, as everything in the picture is. */
  #look() {
    const { left, right, down, up } = AROUND, flat = Math.cos(PITCH), f = [-Math.sin(YAW) * flat, -Math.sin(PITCH), -Math.cos(YAW) * flat] as const
    const r = [Math.cos(YAW), 0, -Math.sin(YAW)] as const, u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] as const
    const wide = (left + right) / 2, tall = (down + up) / 2, x = (right - left) / 2, y = (up - down) / 2, view = VIEW.straight / 4
    for (const i of [0, 1, 2] as const) this.#frame.set([r[i] / wide, u[i] / tall, -f[i] / 10, 0], view + i * 4)
    this.#frame.set([-x / wide, -y / tall, .5, 1], view + 12)
    this.#frame.set([...r, 0, ...u, 0, ...f, 0], view + 20)
    this.#numbers.set([STAGE[0] - (left + LEAN) * METRE, STAGE[1] + down * METRE, wide * 2 * METRE, tall * 2 * METRE], 12)
  }

  #resize([across, down, scale]: [number, number, number]) {
    const { target, drop, bind } = this.#gpu, { groups } = this.#built, scaled = (pixels: number) => Math.max(1, Math.round(pixels * scale))
    this.#textures.forEach(drop)
    this.#textures = []
    const hold = (width: number, height: number, format: GPUTextureFormat, samples = 1) => {
      const texture = target(width, height, format, samples)
      this.#textures.push(texture)
      return texture.createView()
    }
    const [width, height] = this.#size = [scaled(across), scaled(down)], numbers = this.#numbers
    this.#full = [across, down]
    const unit = Math.max(width / SHEET[0], height / SHEET[1])
    const twice = [Math.ceil(numbers[14]! * unit * 2), Math.ceil(numbers[15]! * unit * 2)] as const
    this.#sheet = hold(across, down, "rgba8unorm")
    this.#figure = hold(...twice, HDR)
    this.#figured = hold(...twice, DEPTH)
    this.#inked = hold(width, height, "rgba8unorm", 4)
    this.#order = hold(width, height, DEPTH, 4)
    this.#flat = hold(width, height, "rgba8unorm")
    this.#groups = { sheet: bind(groups.sheet, this.#sheet), staged: bind(groups.two, this.#sheet, this.#figure), pulled: bind(groups.two, this.#sheet, this.#flat) }
    this.#frame.set([width, height, 1 / width, 1 / height], 32)
    this.#place()
  }

  /** The picture always fills what can be seen of the screen. What doesn't fit is cut off, never the player, and the eye only if nothing else helps. */
  #place() {
    const numbers = this.#numbers, visible = this.#visible, [width, height] = this.#size
    const unit = Math.max(width / SHEET[0], height * visible / SHEET[1], Math.min(height / SHEET[1], width / (RIGHT - LEFT))), wide = width / unit, tall = height / unit
    const middle = Math.min(SHEET[0] - wide / 2, Math.max(wide / 2, Math.min(LEFT + wide / 2, 740 + clamp((1200 - wide) / 680) * 68)))
    const top = clamp(FOOT - tall * visible, 0, Math.max(0, SHEET[1] - tall))
    numbers.set([middle, top + tall / 2, 2 / wide, 2 / tall], 0)
    this.#printing.look(middle - wide / 2 + 14, middle + wide / 2 - 14, top + tall * Math.min(.8, visible))
    numbers[7] = unit
    numbers[19] = unit * this.#full[0] / width
    this.#anew = true
  }

  draw(time: number, { visible }: Sight, lively: number) {
    const film = this.#film, { pipes } = this.#built, { queue } = this.#gpu, piano = this.#piano, music = this.#music, numbers = this.#numbers
    if (film.busy) return false
    if (this.#wanted) {
      this.#resize(this.#wanted)
      this.#wanted = undefined
    }
    if (visible !== this.#visible) {
      this.#visible = visible
      this.#place()
    }
    const elapsed = Math.min(.1, time - this.#last), printing = this.#printing
    music.update(time, elapsed)
    printing.update(time, elapsed, music.rise > .5, music.asleep)
    this.#last = time
    if (time - this.#told > .25) {
      this.#told = time
      const [blue, green, warm] = printing.colours()
      this.onMoment({ kind: "print", moment: { kind: "printed", blue, green, warm, rise: music.rise } })
    }
    piano.update(time)
    piano.send()
    piano.play(time, lively)
    numbers.set([time, music.run, music.stir, numbers[7]!, music.spread, music.amount * .66, music.struck, 0], 4)
    numbers.set([music.rise, music.open, music.look, music.reach], 20)
    numbers.set([music.lungs, music.voice, music.travelled], AT.life)
    numbers.set(printing.drops, AT.drops)
    numbers.set(printing.streams, AT.streams)
    numbers.set(printing.blocks, AT.blocks)
    queue.writeBuffer(this.#print, 0, numbers)
    film.begin()
    if (this.#anew) {
      this.#anew = false
      // The paper is as sharp as the screen, however few pixels the rest is drawn with.
      queue.writeBuffer(this.#lens, 0, this.#frame)
      const on = film.encoder.beginRenderPass({ colorAttachments: [fresh(this.#sheet)] })
      film.from(on, VIEW.straight)
      on.setPipeline(pipes.made)
      on.draw(3)
      on.end()
    }
    const posed = film.pass([fresh(this.#figure)], depthOf(this.#figured))
    film.from(posed, VIEW.straight)
    draw(posed, piano.look({ shown: pipes.figure }, { view: VIEW.straight, mirrored: false, eye: [1, 1, 0], planes: [], part: "whole", fine: FINE, alone: false, fixed: true }))
    posed.end()

    const on = film.pass([fresh(this.#inked, this.#flat)], { ...depthOf(this.#order), depthStoreOp: "discard" }), { corners, index, solid, behind, all } = this.#picture
    film.from(on, VIEW.straight)
    on.setVertexBuffer(0, corners)
    on.setIndexBuffer(index, "uint32")
    on.setPipeline(pipes.opaque)
    on.setBindGroup(1, this.#groups.sheet)
    on.drawIndexed(solid)
    on.setPipeline(pipes.inked)
    on.drawIndexed(behind - solid, 1, solid)
    on.setPipeline(pipes.stage)
    on.setBindGroup(1, this.#groups.staged)
    on.draw(4)
    on.setPipeline(pipes.inked)
    on.setBindGroup(1, this.#groups.sheet)
    on.drawIndexed(all - behind, 1, behind)
    if (printing.many) {
      on.setPipeline(pipes.stream)
      on.draw(146, printing.many * 3)
    }
    on.end()

    const last = film.pass([fresh(this.#canvas())], undefined, true)
    film.fill(last, pipes.pulled, this.#groups.pulled)
    last.end()
    film.submit()
    return true
  }

  #canvas() {
    const { canvas } = this.#gpu.context, [width, height] = this.#full
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height }
    this.#shown = true
    return this.#gpu.context.getCurrentTexture().createView()
  }
}
