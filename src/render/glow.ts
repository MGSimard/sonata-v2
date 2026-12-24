import FINISH from "./shaders/finish.wgsl?raw"
import GLOW from "./shaders/glow.wgsl?raw"
import SHAFTS from "./shaders/shafts.wgsl?raw"
import SHOW from "./shaders/show.wgsl?raw"
import { type Film, fresh } from "./film"
import { UNIFORM, type Gpu } from "./gpu"
import { all, type Workshop } from "./workshop"

/** The glow's colours from its sharpest halo to its widest veil. */
export type Tints = readonly (readonly [number, number, number])[]

/** The pipelines that spread a picture's brightest light and turn it into what the screen shows. */
export async function glowPipes({ layout, light, screen }: Gpu, { code, make }: Workshop) {
  const groups = { glow: layout("picture", "picture", "uniform"), finish: layout("exact", "picture", "picture", "picture"), one: layout("picture") }
  const glow = code(GLOW), finish = code(FINISH), targets = [{ format: light }], shown = [{ format: screen }]
  const pipes = await all({
    extract: make(glow, { group: groups.glow, fragment: "extract", targets }), shrink: make(glow, { group: groups.glow, fragment: "shrink", targets }),
    grow: make(glow, { group: groups.glow, fragment: "grow", targets }), shafts: make(code(SHAFTS), { group: groups.one, fragment: "shafts", targets }),
    sunny: make(finish, { group: groups.finish, fragment: "finish", targets: shown, constants: { SUNNY: 1 } }),
    shady: make(finish, { group: groups.finish, fragment: "finish", targets: shown, constants: { SUNNY: 0 } }),
    show: make(code(SHOW), { group: groups.one, fragment: "show", targets: shown }),
  })
  return { groups, pipes }
}

/** Lets a picture's brightest light spill over whatever stands in front of it, and finishes the picture for the screen. */
export class Glow {
  readonly #gpu: Gpu
  readonly #made: Awaited<ReturnType<typeof glowPipes>>
  readonly #tints: Tints
  readonly #sunny: () => boolean
  #targets!: ReturnType<Glow["makeTargets"]>

  /** `sunny` says whether a sun is in view, whose rays it adds. */
  constructor(gpu: Gpu, made: Awaited<ReturnType<typeof glowPipes>>, tints: Tints, sunny = () => false) {
    this.#gpu = gpu
    this.#made = made
    this.#tints = tints
    this.#sunny = sunny
  }

  /** Where the finished picture goes first when it can't go straight to the screen. */
  get whole() { return this.#targets.whole }

  /** `picture` is what it reads, and `apart` whether the finished picture goes to the screen in a step of its own. */
  resize(width: number, height: number, picture: GPUTextureView, apart: boolean) {
    this.#targets?.textures.forEach(this.#gpu.drop)
    this.#targets = this.makeTargets(width, height, picture, apart)
  }

  private makeTargets(width: number, height: number, picture: GPUTextureView, apart: boolean) {
    const { bind, target, light, buffer, screen } = this.#gpu, { groups, pipes: { extract, shrink, grow } } = this.#made, tints = this.#tints, levels = tints.length
    const textures: GPUTexture[] = []
    const made = (format: GPUTextureFormat, w: number, h: number) => {
      const texture = target(w, h, format)
      textures.push(texture)
      return texture.createView()
    }
    // A fixed height keeps the glow's size the same at every resolution.
    const tall = (level: number): [number, number] => [Math.round(540 / 2 ** level * width / height), Math.round(540 / 2 ** level)]
    const down = tints.map((_, i) => made(light, ...tall(i))), up = down.slice(1).map((_, i) => made(light, ...tall(i))), shafts = made(light, ...tall(1)), shown = made(screen, width, height), whole = apart ? made(screen, width, height) : undefined
    const step = (level: number, tint: readonly number[] = [0, 0, 0], wide: readonly number[] = [1, 1, 1]) =>
      ({ buffer: buffer(new Float32Array([1 / tall(level)[0], 1 / tall(level)[1], 0, 0, ...tint, 0, ...wide, 0]), UNIFORM) })
    const steps = [{ to: down[0]!, pipe: extract, group: bind(groups.glow, picture, picture, step(0)) }]
    for (let i = 1; i < levels; i++) steps.push({ to: down[i]!, pipe: shrink, group: bind(groups.glow, down[i - 1]!, down[i - 1]!, step(i - 1)) })
    for (let i = levels - 2; i >= 0; i--) {
      const widest = i === levels - 2
      steps.push({ to: up[i]!, pipe: grow, group: bind(groups.glow, down[i]!, widest ? down[i + 1]! : up[i + 1]!, step(i + 1, tints[i], widest ? tints[levels - 1] : undefined)) })
    }
    return {
      textures, steps, shafts, shown, whole,
      groups: { shafts: bind(groups.one, down[2]!), finish: bind(groups.finish, picture, up[0]!, down[4]!, shafts), shown: bind(groups.one, shown), whole: whole && bind(groups.one, whole) },
    }
  }

  draw(film: Film) {
    const { steps, shafts, groups } = this.#targets
    for (const { to, pipe, group } of steps) {
      const on = film.pass([fresh(to)])
      film.fill(on, pipe, group)
      on.end()
    }
    if (!this.#sunny()) return
    const on = film.pass([fresh(shafts)])
    film.fill(on, this.#made.pipes.shafts, groups.shafts)
    on.end()
  }

  finish(film: Film, on: GPURenderPassEncoder) {
    film.fill(on, this.#made.pipes[this.#sunny() ? "sunny" : "shady"], this.#targets.groups.finish)
  }

  /** Finishes the picture into a copy that later frames can show again. */
  keep(film: Film) {
    const on = film.pass([fresh(this.#targets.shown)])
    this.finish(film, on)
    on.end()
  }

  show(film: Film, on: GPURenderPassEncoder) { film.fill(on, this.#made.pipes.show, this.#targets.groups.shown) }

  /** Stretches the finished picture over the whole screen. */
  stretch(film: Film, on: GPURenderPassEncoder) { film.fill(on, this.#made.pipes.show, this.#targets.groups.whole!) }
}
