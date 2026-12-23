import type { PlayingEvent } from "../engine/engine"
import type { Moment } from "../audio/ambience"
import type { Ears } from "../audio/hearing"
import { enterFirstPerson, firstPersonView, followPointers, orbitView, rigFor, startCamera } from "./camera"
import type { CameraPlace, FromWorker, GraphicsReadout, Quality, SceneId, ToWorker } from "./protocol"
import EngineWorker from "../render/worker?worker"
import GraphicsWorker from "./worker?worker"

/** Sharpness limit per quality, in device pixels per CSS pixel. */
const MAX_PIXEL_RATIO: Record<Quality, number> = { low: 1, medium: 1.5, high: 3 }

/** ?engine in the address draws Infinite Horizon with Sonata's own engine. The other Scenes aren't on it yet. */
const onEngine = (scene: SceneId) => scene === "horizon" && new URLSearchParams(location.search).has("engine")

const supported = () => "transferControlToOffscreen" in HTMLCanvasElement.prototype

/** The page's side of the 3D view. All drawing happens in a worker. */
export class Graphics {
  onReadout: (readout: GraphicsReadout) => void = () => {}
  onFailure: (reason: string) => void = () => {}
  /** The GPU is free for a while: the Scene is being built. */
  onContext: () => void = () => {}
  onReady: () => void = () => {}
  onCamera: (camera: CameraPlace) => void = () => {}
  onMoment: (moment: Moment) => void = () => {}
  /** The player's eye moved, and with it what they hear. */
  onMove: (ears: Ears) => void = () => {}

  #container: HTMLElement
  #quality: Quality
  #scene: SceneId
  #camera: CameraPlace
  #measuring = false
  #covered = 0
  // Replay physical holds with their original timestamps when quality replaces the worker.
  #held = new Map<number, Extract<ToWorker, { type: "start" }>>()
  #pedal?: Extract<ToWorker, { type: "sustain" }>
  #worker: Worker | undefined
  #canvas: HTMLCanvasElement | undefined
  #stopFollowing: (() => void) | undefined

  constructor(container: HTMLElement, quality: Quality, scene: SceneId) {
    this.#container = container
    this.#quality = quality
    this.#scene = scene
    this.#camera = startCamera(scene)
    addEventListener("resize", () => this.#post({ type: "size", size: this.#size() }))
  }

  start() {
    this.#end()
    if (!supported()) return this.onFailure("This browser can't draw off the main thread.")
    const canvas = document.createElement("canvas")
    this.#canvas = canvas
    this.#container.append(canvas)
    this.#stopFollowing = followPointers(canvas, (update) => this.#moveCamera(update), rigFor(this.#scene))

    const offscreen = canvas.transferControlToOffscreen()
    this.#worker = onEngine(this.#scene) ? new EngineWorker() : new GraphicsWorker()
    this.#worker.onerror = (event) => this.#fail(event.message)
    this.#worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === "failed") this.#fail(data.reason)
      else if (data.type === "context") this.onContext()
      else if (data.type === "ready") this.onReady()
      else if (data.type === "readout") this.onReadout(data.readout)
      else if (data.type === "moment") this.onMoment(data.moment)
    }
    this.#post(
      {
        type: "init", canvas: offscreen, quality: this.#quality, scene: this.#scene, camera: this.#camera, size: this.#size(),
      },
      [offscreen],
    )
    this.#post({ type: "measure", on: this.#measuring })
    for (const press of this.#held.values()) this.#post(press)
    if (this.#pedal) this.#post(this.#pedal)
  }

  handle(event: PlayingEvent) {
    if (event.type === "start") {
      const { type, id, note } = event
      const press = { type, id, note, velocity: event.velocity, time: performance.timeOrigin + event.time }
      this.#held.set(id, press)
      this.#post(press)
    } else if (event.type === "stop") {
      const { type, id, note, lifted } = event
      this.#held.delete(id)
      this.#post({ type, id, note, lifted, time: performance.timeOrigin + event.time })
    } else if (event.type === "sustain") {
      this.#pedal = { type: "sustain", on: event.on, time: performance.timeOrigin + event.time }
      this.#post(this.#pedal)
    }
  }

  /** Some of it is fixed once drawing starts, so this begins again on a new canvas. */
  setQuality(quality: Quality) {
    if (quality === this.#quality) return
    this.#quality = quality
    this.start()
  }

  setScene(scene: SceneId) {
    if (scene === this.#scene) return
    this.#scene = scene
    this.#camera = startCamera(scene)
    this.onMove(this.ears())
    this.onCamera(this.#camera)
    this.start()
  }

  ears(): Ears {
    const { eye, target } = this.#camera.firstPerson ? firstPersonView(this.#camera) : orbitView(this.#camera, rigFor(this.#scene))
    return { x: eye[0], y: eye[1], z: eye[2], yaw: Math.atan2(target[0] - eye[0], eye[2] - target[2]) }
  }

  setMeasuring(on: boolean) {
    this.#measuring = on
    this.#post({ type: "measure", on })
  }

  /** Tells the camera how many CSS pixels at the bottom are hidden behind the overlay piano. */
  setCovered(pixels: number) {
    this.#covered = pixels
    this.#post({ type: "size", size: this.#size() })
  }

  setFirstPerson(firstPerson: boolean) {
    this.#moveCamera((camera) => (firstPerson ? enterFirstPerson(camera) : startCamera(this.#scene)))
  }

  #end() {
    this.#stopFollowing?.()
    if (this.#worker) {
      this.#worker.onmessage = this.#worker.onerror = null
      this.#worker.terminate()
    }
    this.#canvas?.remove()
    this.#worker = undefined
  }

  #fail(reason: string) {
    this.#end()
    this.onFailure(reason)
  }

  #moveCamera(update: (camera: CameraPlace) => CameraPlace) {
    const camera = update(this.#camera)
    if (camera === this.#camera) return
    const switched = camera.firstPerson !== this.#camera.firstPerson
    this.#camera = camera
    this.#post({ type: "camera", camera })
    this.onMove(this.ears())
    if (switched) this.onCamera(camera)
  }

  #size() {
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO[this.#quality])
    return {
      width: Math.round(innerWidth * ratio),
      height: Math.round(innerHeight * ratio),
      covered: Math.round(this.#covered * ratio),
    }
  }

  #post(message: ToWorker, transfer: Transferable[] = []) {
    this.#worker?.postMessage(message, transfer)
  }
}
