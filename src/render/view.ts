import type { Moment } from "../audio/ambience"
import type { Point } from "../graphics/space"
import type { FrameTimer } from "./gpu"

/** From the Pianist's own eyes, in first person, there is no Pianist to see. */
export interface Sight { eye: Point; target: Point; visible: number; firstPerson: boolean }

/** A Scene as the worker drives it. */
export interface SceneView {
  readonly timer: FrameTimer | undefined
  onMoment: (moment: Moment) => void
  press(id: number, place: number, time: number): void
  release(id: number, time: number): void
  /** Whether the canvas has its first picture. */
  readonly shown: boolean
  /** The pixels that are drawn, which can be fewer than the canvas has. */
  readonly size: readonly [width: number, height: number]
  /** `scale` is the share of the canvas's width and height that is drawn, then stretched over it. */
  resize(width: number, height: number, scale: number): void
  /** Draws one frame. `lively` is how much the Pianist sways, from 0 to 1. Returns false when it left the frame out, because the graphics card is still busy with the last ones. */
  draw(time: number, sight: Sight, lively: number): boolean
}
