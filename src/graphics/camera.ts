import { lowest, PIVOT, reach } from "./after-hours-place"
import type { CameraPlace, SceneId } from "./protocol"

/** Down at the keys. */
const START_LOOK = { lookYaw: 0, lookPitch: -0.7 }
/** Low and to the side, tilted up, with the sun, the piano and the whole tree in frame. */
export const START_CAMERA: CameraPlace = { yaw: 0.86, pitch: -0.15, distance: 14.5, firstPerson: false, ...START_LOOK }

/**
 * Where each Scene opens. The winter clearing opens low at the creek's end, the piano side-on and the sky above it.
 * After Hours opens low beside the piano, with the player on the left and the shelves on the right.
 */
export function startCamera(scene: SceneId): CameraPlace {
  if (scene === "winter") return { ...START_CAMERA, yaw: 1.5, pitch: -0.22, distance: 12.5 }
  if (scene === "after-hours") return { ...START_CAMERA, yaw: 1.524, pitch: 0.055, distance: 2.92 }
  return START_CAMERA
}

/** How the third-person camera moves round the piano in a Scene: what it circles, how near and far it goes, and what is in its way. */
export type Rig = {
  /** The point the eye circles. */
  centre: readonly [number, number, number]
  /** The point the eye looks at, until the view tilts up. */
  aim: readonly [number, number, number]
  /** Zooming in past this distance enters first person. */
  nearest: number
  farthest: number
  /** Distance to return to when leaving first person by zooming out. */
  exit: number
  /** How far the eye can back away from the centre in a direction before something is in the way. Out of doors, nothing is. */
  reach?: (direction: readonly [number, number, number]) => number
  /** The lowest the eye may pass at a point in plan, to clear what stands in the way. */
  lowest?: (x: number, z: number) => number
}

/** Out of doors the eye circles the keys and looks a little into the case. */
const OPEN: Rig = { centre: [0, 0.7, 0], aim: [0, 0.7, -0.8], nearest: 3, farthest: 18, exit: 3.6 }
/** In the listening room the eye circles the keyboard end, where the keyframe is aimed, and stays inside the room. */
const LISTENING_ROOM: Rig = { centre: PIVOT, aim: PIVOT, nearest: 1.6, farthest: 6, exit: 2.4, reach, lowest }

/** A picture has nothing to walk around. */
export const cameraFixed = (scene: SceneId) => scene === "print"
export const rigFor = (scene: SceneId): Rig => (scene === "after-hours" ? LISTENING_ROOM : OPEN)
/**
 * How far a seated player can comfortably turn their head: 80° to each side and 60° up.
 * Down stops at 47°, before the empty bench under them shows.
 */
const LOOK = { side: 1.4, up: 1.05, down: -0.82 }
/** The eyes of a player seated at the piano. */
const SEAT = [0, 1.31, 0.55] as const

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Turns the player's head, the same way a drag turns the view while orbiting. */
export function look(camera: CameraPlace, dx: number, dy: number): CameraPlace {
  return {
    ...camera,
    lookYaw: clamp(camera.lookYaw + dx * 0.003, -LOOK.side, LOOK.side),
    lookPitch: clamp(camera.lookPitch - dy * 0.003, LOOK.down, LOOK.up),
  }
}

export function enterFirstPerson(camera: CameraPlace): CameraPlace {
  return { ...camera, ...START_LOOK, firstPerson: true }
}

/** The eye and a point it looks at, in first person. */
export function firstPersonView({ lookYaw, lookPitch }: CameraPlace): { eye: [number, number, number]; target: [number, number, number] } {
  const [x, y, z] = SEAT
  const flat = Math.cos(lookPitch)
  return { eye: [x, y, z], target: [x + Math.sin(lookYaw) * flat, y + Math.sin(lookPitch), z - Math.cos(lookYaw) * flat] }
}

/** Which way the eye lies from the orbit's centre. The eye stops just above the water; from there the view tilts up instead. */
function outward({ yaw, pitch }: CameraPlace): [number, number, number] {
  const lowest = Math.max(.06, pitch)
  return [Math.sin(yaw) * Math.cos(lowest), Math.sin(lowest), Math.cos(yaw) * Math.cos(lowest)]
}

/** The eye and a point it looks at, in third person. Where the room is in the way, the eye comes nearer. */
export function orbitView(camera: CameraPlace, rig = OPEN): { eye: [number, number, number]; target: [number, number, number] } {
  const direction = outward(camera)
  const distance = Math.min(camera.distance, rig.reach?.(direction) ?? Infinity)
  const [cx, cy, cz] = rig.centre
  const x = cx + direction[0] * distance, z = cz + direction[2] * distance
  const height = Math.max(cy + direction[1] * distance, rig.lowest?.(x, z) ?? -Infinity)
  const flat = Math.hypot(direction[0], direction[2]) * distance
  const aim = camera.pitch < .06 ? height - Math.tan(camera.pitch) * flat : rig.aim[1]
  return { eye: [x, height, z], target: [rig.aim[0], aim, rig.aim[2]] }
}

/** Dragging up lowers the eye to the water, then tilts the view to the sky overhead. */
export function orbit(camera: CameraPlace, dx: number, dy: number): CameraPlace {
  return { ...camera, yaw: camera.yaw - dx * 0.005, pitch: clamp(camera.pitch + dy * 0.004, -1.48, 1.45) }
}

/** `factor` below 1 zooms in. Zooming in past the nearest point enters first person. Zooming out stops where the room does. */
export function zoom(camera: CameraPlace, factor: number, rig = OPEN): CameraPlace {
  if (camera.firstPerson) {
    return factor > 1 ? { ...camera, firstPerson: false, distance: rig.exit } : camera
  }
  // Zoom from where the eye stands, which the room may hold nearer than the player put it.
  const room = rig.reach?.(outward(camera)) ?? Infinity
  const distance = Math.min(camera.distance, room) * factor
  if (distance < rig.nearest) return enterFirstPerson({ ...camera, distance: rig.nearest })
  // Zooming out never pulls back an eye the room holds nearer here: elsewhere it may have more room.
  if (factor > 1) return { ...camera, distance: Math.max(camera.distance, Math.min(distance, room, rig.farthest)) }
  return { ...camera, distance }
}

type Change = (update: (camera: CameraPlace) => CameraPlace) => void

/** Drag or one finger orbits, or turns the head in first person; scroll or two fingers zoom. Returns a function that stops listening. */
export function followPointers(element: HTMLElement, change: Change, rig = OPEN) {
  const pointers = new Map<number, { x: number; y: number }>()
  const spread = () => {
    const [a, b] = [...pointers.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  const listening = new AbortController()
  const { signal } = listening

  const down = (event: PointerEvent) => {
    element.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }
  const move = (event: PointerEvent) => {
    const before = pointers.get(event.pointerId)
    if (!before) return
    const spreadBefore = spread()
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const dx = event.clientX - before.x, dy = event.clientY - before.y
    if (pointers.size === 1) change((camera) => (camera.firstPerson ? look(camera, dx, dy) : orbit(camera, dx, dy)))
    else if (pointers.size === 2 && spread() > 0) change((camera) => zoom(camera, spreadBefore / spread(), rig))
  }
  const up = (event: PointerEvent) => void pointers.delete(event.pointerId)
  const wheel = (event: WheelEvent) => {
    event.preventDefault()
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 33 : event.deltaY
    change((camera) => zoom(camera, Math.exp(clamp(pixels, -240, 240) * 0.0012), rig))
  }

  element.addEventListener("pointerdown", down, { signal })
  element.addEventListener("pointermove", move, { signal })
  element.addEventListener("pointerup", up, { signal })
  element.addEventListener("pointercancel", up, { signal })
  element.addEventListener("wheel", wheel, { signal, passive: false })
  return () => listening.abort()
}
