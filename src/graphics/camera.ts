import type { CameraPlace, SceneId } from "./protocol"

/** Down at the keys. */
const START_LOOK = { lookYaw: 0, lookPitch: -0.436 }
/** Low and to the side, tilted up, with the sun, the piano and the whole tree in frame. */
export const START_CAMERA: CameraPlace = { yaw: 0.86, pitch: -0.15, distance: 14.5, firstPerson: false, ...START_LOOK }

/** Where each Scene opens. The winter clearing opens low at the creek's end, the piano side-on and the sky above it. */
export function startCamera(scene: SceneId): CameraPlace {
  return scene === "winter" ? { ...START_CAMERA, yaw: 1.5, pitch: -0.22, distance: 12.5 } : START_CAMERA
}
const NEAREST = 3
const FARTHEST = 18
/** Distance to return to when leaving first person by zooming out. */
const FIRST_PERSON_EXIT = 3.6
/**
 * How far a seated player can comfortably turn their head: 80° to each side and 60° up.
 * Down stops at 43°, before the empty bench under them shows.
 */
const LOOK = { side: 1.4, up: 1.05, down: -0.75 }
/** The eyes of a player seated at the piano. */
const SEAT = [0, 1.52, 0.94] as const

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

/** The eye and a point it looks at, in third person. */
export function orbitView(camera: CameraPlace): { eye: [number, number, number]; target: [number, number, number] } {
  // The eye stops just above the water. From there, tilt the view up instead.
  const pitch = Math.max(.06, camera.pitch)
  const flat = Math.cos(pitch) * camera.distance
  const height = 0.7 + Math.sin(pitch) * camera.distance
  const aim = camera.pitch < .06 ? height - Math.tan(camera.pitch) * flat : .7
  return { eye: [Math.sin(camera.yaw) * flat, height, Math.cos(camera.yaw) * flat], target: [0, aim, -0.8] }
}

/** Dragging up lowers the eye to the water, then tilts the view to the sky overhead. */
export function orbit(camera: CameraPlace, dx: number, dy: number): CameraPlace {
  return { ...camera, yaw: camera.yaw - dx * 0.005, pitch: clamp(camera.pitch + dy * 0.004, -1.48, 1.45) }
}

/** `factor` below 1 zooms in. Zooming in past the nearest point enters first person. */
export function zoom(camera: CameraPlace, factor: number): CameraPlace {
  if (camera.firstPerson) {
    return factor > 1 ? { ...camera, firstPerson: false, distance: FIRST_PERSON_EXIT } : camera
  }
  const distance = camera.distance * factor
  if (distance < NEAREST) return enterFirstPerson({ ...camera, distance: NEAREST })
  return { ...camera, distance: Math.min(FARTHEST, distance) }
}

type Change = (update: (camera: CameraPlace) => CameraPlace) => void

/** Drag or one finger orbits, or turns the head in first person; scroll or two fingers zoom. Returns a function that stops listening. */
export function followPointers(element: HTMLElement, change: Change) {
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
    else if (pointers.size === 2 && spread() > 0) change((camera) => zoom(camera, spreadBefore / spread()))
  }
  const up = (event: PointerEvent) => void pointers.delete(event.pointerId)
  const wheel = (event: WheelEvent) => {
    event.preventDefault()
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 33 : event.deltaY
    change((camera) => zoom(camera, Math.exp(clamp(pixels, -240, 240) * 0.0012)))
  }

  element.addEventListener("pointerdown", down, { signal })
  element.addEventListener("pointermove", move, { signal })
  element.addEventListener("pointerup", up, { signal })
  element.addEventListener("pointercancel", up, { signal })
  element.addEventListener("wheel", wheel, { signal, passive: false })
  return () => listening.abort()
}
