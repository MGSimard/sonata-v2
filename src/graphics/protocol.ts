import type { Moment } from "../audio/ambience"

export type Quality = "low" | "medium" | "high"

export const SCENE_IDS = ["horizon", "winter", "after-hours", "print"] as const
export type SceneId = (typeof SCENE_IDS)[number]

/** Where the camera sits: angles in radians and distance in metres around the piano. */
export interface CameraPlace {
  yaw: number
  pitch: number
  distance: number
  firstPerson: boolean
  /** Where the player's head points in first person: right and up are positive, straight ahead is 0. */
  lookYaw: number
  lookPitch: number
}

/** In device pixels. `covered` is how much of the bottom lies behind the overlay piano. */
export interface ViewSize {
  width: number
  height: number
  covered: number
}

/** Asks for a Scene. `turn` counts up, so the page can tell the answers apart. */
export interface SceneOrder { type: "scene"; turn: number; scene: SceneId; quality: Quality; size: ViewSize; camera: CameraPlace }

/** Times are milliseconds since the Unix epoch, because a worker's clock starts later than the page's. */
export type ToWorker =
  | { type: "init"; canvas: OffscreenCanvas }
  | SceneOrder
  | { type: "start"; id: number; note: number; velocity: number; time: number }
  | { type: "sustain"; on: boolean; time: number }
  | { type: "stop"; id: number; note: number; lifted: boolean; time: number }
  | { type: "size"; size: ViewSize }
  | { type: "camera"; camera: CameraPlace }
  | { type: "measure"; on: boolean }

export interface GraphicsReadout {
  fps: number
  /** Milliseconds, slowest 1% of recent frames. GPU time is only available in some browsers. */
  cpu: number
  gpu: number | null
  width: number
  height: number
}

export type FromWorker =
  /** The worker has its hold on the GPU and will build the Scene for a while before using it. */
  | { type: "context"; turn: number }
  /** The Scene's first picture is on its way to the screen. */
  | { type: "ready"; turn: number }
  | { type: "failed"; reason: string }
  | { type: "readout"; readout: GraphicsReadout }
  | { type: "moment"; turn: number; moment: Moment }
