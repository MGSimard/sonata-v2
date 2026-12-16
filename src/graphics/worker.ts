import { HIGHEST_NOTE, LOWEST_NOTE } from "../engine/keymap"
import { firstPersonView } from "./camera"
import { GpuTimer } from "./gpu-timer"
import type { FromWorker, ToWorker } from "./protocol"
import { MAX_STEMS } from "./mesh"
import { PerformanceMotion } from "./motion"
import { AutoResolution, SLOWEST_DISPLAY_MS } from "./resolution"
import { buildScene } from "./scene"
import { View, type Point } from "./view"

const ORIGIN = performance.now()
/** Seconds on this worker's clock, from epoch milliseconds. Small numbers keep GPU precision. */
const toSeconds = (epochMs: number) => (epochMs - performance.timeOrigin - ORIGIN) / 1000

const send = (message: FromWorker) => postMessage(message)
const slowest1Percent = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * 0.99)] ?? 0

function run({ horizon, canvas, quality, camera: firstCamera, size: firstSize }: Extract<ToWorker, { type: "init" }>) {
  const scene = buildScene(quality, horizon)
  const view = new View(canvas, scene, quality, horizon)
  const gpu = new GpuTimer(view.gl)
  // Infinite Horizon would rather stay sharp at 60 frames a second than blur to reach more.
  const resolution = new AutoResolution(horizon ? SLOWEST_DISPLAY_MS : 0)
  let size = firstSize
  let covered = firstSize.covered
  let resized = true

  let target = firstCamera
  const camera = { ...firstCamera }
  /** How lively the scene glows; rises with each note and settles on its own. */
  let energy = 0
  const motion = new PerformanceMotion()

  /** Stem slots whose key is still held, by press. */
  const growing = new Map<number, number>()
  let nextSlot = 0
  let stemCount = 0

  function setPress(note: number, pressed: boolean, time: number) {
    scene.presses.set([pressed ? 1 : 0, time], (note - LOWEST_NOTE) * 2)
  }

  function start(id: number, note: number, time: number) {
    const held = new Set(growing.values())
    while (held.has(nextSlot)) nextSlot = (nextSlot + 1) % MAX_STEMS
    const place = (note - LOWEST_NOTE) / (HIGHEST_NOTE - LOWEST_NOTE)
    const seed = (++stemCount * 0.618034) % 1
    scene.stems.set([place, time, -1, seed], nextSlot * 4)
    view.changed(scene.stems)
    growing.set(id, nextSlot)
    motion.play(time)
    view.ripple(place, time)
    view.conductor?.press(id, place, time)
    nextSlot = (nextSlot + 1) % MAX_STEMS
    setPress(note, true, time)
    energy = Math.min(1, energy + 0.1)
  }

  function stop(id: number, note: number, lifted: boolean, time: number) {
    const slot = growing.get(id)
    if (slot === undefined) return
    growing.delete(id)
    if (!growing.size) motion.release(time)
    scene.stems[slot * 4 + 2] = time
    view.conductor?.release(id, time)
    view.changed(scene.stems)
    if (lifted) setPress(note, false, time)
  }

  function draw(time: number) {
    if (camera.firstPerson) {
      const { eye, target } = firstPersonView(camera)
      return view.draw(time, energy, eye, target, null)
    }
    // Below the normal orbit limit, tilt the view up from a fixed eye.
    const pitch = Math.max(.06, camera.pitch)
    const flat = Math.cos(pitch) * camera.distance
    const height = 0.7 + Math.sin(pitch) * camera.distance
    const eye: Point = [Math.sin(camera.yaw) * flat, height, Math.cos(camera.yaw) * flat]
    const aim = camera.pitch < .06 ? height - Math.tan(camera.pitch) * flat : .7
    view.draw(time, energy, eye, [0, aim, -0.8], motion.amount(time))
  }

  function moveCamera(elapsed: number) {
    // Sitting down starts from the resting gaze, not from where the player last looked.
    if (camera.firstPerson !== target.firstPerson) {
      camera.lookYaw = target.lookYaw
      camera.lookPitch = target.lookPitch
    }
    camera.firstPerson = target.firstPerson
    const ease = 1 - Math.exp(-elapsed * 14)
    for (const key of ["yaw", "pitch", "distance", "lookYaw", "lookPitch"] as const) camera[key] += (target[key] - camera[key]) * ease
  }

  let measuring = false
  let cpuTimes: number[] = []
  let gpuTimes: number[] = []
  let last = performance.now()
  let periodStart = last
  let periodFrames = 0

  function endPeriod(now: number) {
    const frameMs = (now - periodStart) / periodFrames
    if (measuring) {
      const readout = {
        fps: 1000 / frameMs,
        cpu: slowest1Percent(cpuTimes),
        gpu: gpuTimes.length ? slowest1Percent(gpuTimes) : null,
        width: canvas.width,
        height: canvas.height,
      }
      send({ type: "readout", readout })
    }
    if (resolution.update(frameMs)) resized = true
    cpuTimes = []
    gpuTimes = []
    periodStart = now
    periodFrames = 0
  }

  function frame() {
    requestAnimationFrame(frame)
    const now = performance.now()
    const elapsed = now - last
    last = now
    // A pause means the page was hidden, not that drawing was slow.
    if (elapsed > 250) {
      periodStart = now
      periodFrames = 0
    } else {
      periodFrames++
      if (now - periodStart > 1000) endPeriod(now)
    }

    const seconds = Math.min(0.1, elapsed / 1000)
    if (resized) {
      resized = false
      const scaled = (pixels: number) => Math.max(1, Math.round(pixels * resolution.scale))
      view.resize(scaled(size.width), scaled(size.height))
      view.frame(covered / size.height)
    }
    if (covered !== size.covered) {
      covered += (size.covered - covered) * (1 - Math.exp(-seconds * 14))
      if (Math.abs(size.covered - covered) < 0.5) covered = size.covered
      view.frame(covered / size.height)
    }
    energy *= Math.exp(-seconds * 0.8)
    moveCamera(seconds)
    const time = (now - ORIGIN) / 1000
    if (!measuring) return draw(time)
    const before = performance.now()
    gpu.measure(() => draw(time), (ms) => gpuTimes.push(ms))
    cpuTimes.push(performance.now() - before)
  }

  // Accept timestamped input while the piano loads, including during a quality change.
  view.ready.then(() => {
    last = periodStart = performance.now()
    frame()
    send({ type: "ready" })
  }).catch(error => send({ type: "failed", reason: String(error) }))

  return (message: ToWorker) => {
    switch (message.type) {
      case "start":
        return start(message.id, message.note, toSeconds(message.time))
      case "stop":
        return stop(message.id, message.note, message.lifted, toSeconds(message.time))
      case "sustain":
        scene.presses.set([message.on ? 1 : 0, toSeconds(message.time)], scene.presses.length - 2)
        return
      case "size":
        size = message.size
        resized = true
        return
      case "camera":
        target = message.camera
        return
      case "measure":
        measuring = message.on
        return
    }
  }
}

let handle: ((message: ToWorker) => void) | undefined
onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type !== "init") return handle?.(data)
  try {
    handle = run(data)
  } catch (error) {
    send({ type: "failed", reason: String(error) })
  }
}
