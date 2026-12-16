import type { CameraPlace } from "./protocol"

export const START_CAMERA: CameraPlace = { yaw: 0.55, pitch: 0.62, distance: 11.5, firstPerson: false }
/** Low and to the side, tilted up, with the sun, the piano and the whole tree in frame. */
export const HORIZON_CAMERA: CameraPlace = { ...START_CAMERA, yaw: 0.86, pitch: -0.15, distance: 14.5 }
const NEAREST = 3
const FARTHEST = 18
/** Distance to return to when leaving first person by zooming out. */
const FIRST_PERSON_EXIT = 3.6

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** `allowSky` lets the view tilt up past the horizon. */
export function orbit(camera: CameraPlace, dx: number, dy: number, allowSky = false): CameraPlace {
  if (camera.firstPerson) return camera
  return { ...camera, yaw: camera.yaw - dx * 0.005, pitch: clamp(camera.pitch + dy * 0.004, allowSky ? -1.48 : 0.06, 1.45) }
}

/** `factor` below 1 zooms in. Zooming in past the nearest point enters first person. */
export function zoom(camera: CameraPlace, factor: number): CameraPlace {
  if (camera.firstPerson) {
    return factor > 1 ? { ...camera, firstPerson: false, distance: FIRST_PERSON_EXIT } : camera
  }
  const distance = camera.distance * factor
  if (distance < NEAREST) return { ...camera, distance: NEAREST, firstPerson: true }
  return { ...camera, distance: Math.min(FARTHEST, distance) }
}

type Change = (update: (camera: CameraPlace) => CameraPlace) => void

/** Drag or one finger orbits; scroll or two fingers zoom. Returns a function that stops listening. */
export function followPointers(element: HTMLElement, change: Change, allowSky = false) {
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
    if (pointers.size === 1) change((camera) => orbit(camera, event.clientX - before.x, event.clientY - before.y, allowSky))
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
