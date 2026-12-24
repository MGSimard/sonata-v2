import type { Moment } from "../audio/ambience"
import { type Film, fresh } from "./film"
import type { Glow } from "./glow"
import type { Gpu } from "./gpu"
import type { Instrument } from "./instrument"
import type { Lens } from "./lens"
import type { Picture, Seen } from "./picture"
import type { Batch } from "./surfaces"
import type { SceneView, Sight } from "./view"

/** Milliseconds between pictures while nothing plays. What is drawn `over` the picture moves in every frame. */
const CALM = 49

/** What happened in a Scene since the last frame. */
export interface News {
  /** The light on what stands still changed, so nothing that was kept in it is right any more. */
  relit: boolean
  /** Which of a picture's fixed lights make up this light, if they do. What was kept in those stays right. */
  lights?: readonly number[]
  /** Something other than the piano and what is drawn `over` the picture moves. */
  busy: boolean
}

/** What a Scene hands the engine: what stands and moves in it. The engine decides when and in which order to draw that. */
export interface Scene {
  readonly film: Film
  readonly lens: Lens
  readonly piano: Instrument
  readonly glow: Glow
  /** The mirror image comes first, because the straight picture shows it. */
  readonly pictures: readonly Picture[]
  onMoment: (moment: Moment) => void
  press(id: number, place: number, time: number): void
  release(id: number, time: number): void
  /** Follows the pictures to a new size. */
  resized?(): void
  /** Brings the Scene up to `time` and draws what its light needs. */
  update(time: number, sight: Sight, moved: boolean): News
  /** What a view sees. The engine draws it. */
  look(seen: Seen): Batch[]
  /** Draws what light shines through, over everything else. */
  loose?(on: GPURenderPassEncoder, seen: Seen): void
  /** Draws what falls between the eye and the finished picture. */
  over?(on: GPURenderPassEncoder): void
}

/** Draws any Scene, frame after frame. */
export class Frame implements SceneView {
  readonly #context: GPUCanvasContext
  readonly #scene: Scene
  /** The canvas's own size, and the pixels that are drawn. */
  #full: [number, number] = [0, 0]
  #size: [number, number] = [0, 0]
  #shown = false
  /** The canvas's size and the share of it to draw, from the next picture on. */
  #wanted: [width: number, height: number, scale: number] | undefined
  #sight: Sight | undefined
  #lastDrawn = 0
  /** Whether the finished picture was kept, so a calm frame can show it again. */
  #resting = false

  constructor({ context }: Gpu, scene: Scene) {
    this.#context = context
    this.#scene = scene
  }

  get timer() { return this.#scene.film.timer }
  get shown() { return this.#shown }
  get size() { return this.#size }
  set onMoment(listener: (moment: Moment) => void) { this.#scene.onMoment = listener }
  press(id: number, place: number, time: number) { this.#scene.press(id, place, time) }
  release(id: number, time: number) { this.#scene.release(id, time) }

  resize(width: number, height: number, scale: number) { this.#wanted = [width, height, scale] }

  #resize([across, down, scale]: [number, number, number]) {
    const { pictures, glow } = this.#scene, scaled = (pixels: number) => Math.max(1, Math.round(pixels * scale))
    const [width, height] = this.#size = [scaled(across), scaled(down)]
    this.#full = [across, down]
    for (const picture of pictures) picture.resize(width, height)
    glow.resize(width, height, pictures.at(-1)!.view, scale < 1)
    this.#scene.resized?.()
    // Everything kept is gone, so the next frame draws as if the camera moved.
    this.#sight = undefined
  }

  /** Whether the view changed since the last picture. */
  #look(sight: Sight) {
    const old = this.#sight
    if (old && old.visible === sight.visible && old.firstPerson === sight.firstPerson && sight.eye.every((v, i) => v === old.eye[i]) && sight.target.every((v, i) => v === old.target[i])) return false
    this.#sight = sight
    this.#scene.lens.look(sight.eye, sight.target, this.#size, sight.visible, sight.firstPerson)
    return true
  }

  draw(time: number, sight: Sight, lively: number) {
    const scene = this.#scene, { film, lens, piano, glow } = scene
    if (film.busy) return false
    if (this.#wanted) {
      this.#resize(this.#wanted)
      this.#wanted = undefined
    }
    const now = performance.now(), moved = this.#look(sight), turned = piano.update(time)
    film.begin()
    const { relit, busy, lights } = scene.update(time, sight, moved), still = !moved && !relit && !turned && !busy
    const pictures = scene.pictures.filter(({ mirrored }) => !mirrored || lens.waterFrom < 1), straight = pictures.at(-1)!
    for (const picture of pictures) picture.expect(moved, relit, lights)
    if (still && this.#resting && now - this.#lastDrawn < CALM) {
      lens.tick(time)
      this.#show()
      return true
    }
    this.#lastDrawn = now
    piano.send()
    if (!sight.firstPerson) piano.play(time, lively)
    lens.aim(time, straight.anew || straight.done ? 0 : straight.turn)
    for (const picture of pictures) picture.draw(sight.firstPerson)
    glow.draw(film)
    this.#resting = still && pictures.every(({ done }) => done)
    if (this.#resting) glow.keep(film)
    this.#show()
    return true
  }

  /** What the canvas shows next. A new size empties it, so that waits until there is a picture to put on it. */
  #canvas() {
    const { canvas } = this.#context, [width, height] = this.#full
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    this.#shown = true
    return this.#context.getCurrentTexture().createView()
  }

  /** The finished picture and what falls in front of it. In a calm frame this is all there is to draw. */
  #show() {
    const { film, glow, over } = this.#scene, { whole } = glow, on = film.pass([fresh(whole ?? this.#canvas())], undefined, true)
    if (this.#resting) glow.show(film, on)
    else glow.finish(film, on)
    over?.call(this.#scene, on)
    on.end()
    if (whole) {
      const last = film.pass([fresh(this.#canvas())])
      glow.stretch(film, last)
      last.end()
    }
    film.submit()
  }
}
