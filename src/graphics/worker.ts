import { HIGHEST_NOTE, LOWEST_NOTE } from "../engine/keymap"
import { firstPersonView, orbitView, rigFor } from "./camera"
import { GpuTimer } from "./gpu-timer"
import type { FromWorker, ToWorker } from "./protocol"
import { PerformanceMotion } from "./motion"
import { AutoResolution } from "./resolution"
import { buildScene } from "./scene"
import { View, type SceneView } from "./view"
import { AfterHoursView } from "./after-hours"
import { WinterView } from "./winter"

const ORIGIN = performance.now()
/** Seconds on this worker's clock, from epoch milliseconds. Small numbers keep GPU precision. */
const toSeconds = (epochMs: number) => (epochMs - performance.timeOrigin - ORIGIN) / 1000

const send = (message: FromWorker) => postMessage(message)
const slowest1Percent = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * 0.99)] ?? 0

function run({ canvas, quality, scene: id, camera: firstCamera, size: firstSize }: Extract<ToWorker, { type: "init" }>) {
  // Three.js picks this context up. Made after the page's own effects, it would wait for all of them.
  canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" })
  send({ type: "context" })
  const scene = buildScene(quality, id)
  const rig = rigFor(id)
  const view: SceneView = id === "winter" ? new WinterView(canvas, scene, quality)
    : id === "after-hours" ? new AfterHoursView(canvas, scene, quality) : new View(canvas, scene, quality)
  view.onMoment = (moment) => send({ type: "moment", moment })
  const gpu = new GpuTimer(view.gl)
  const resolution = new AutoResolution()
  let size = firstSize
  let covered = firstSize.covered
  let resized = true

  let target = firstCamera
  const camera = { ...firstCamera }
  let moving = false
  const viewpoint = () => camera.firstPerson ? firstPersonView(camera) : orbitView(camera, rig)
  let position = viewpoint()
  /** How lively the scene glows; rises with each note and settles on its own. */
  let energy = 0
  const motion = new PerformanceMotion()

  /** Presses whose key is still down. */
  const held = new Set<number>()

  function start(id: number, note: number, velocity: number, time: number) {
    const place = (note - LOWEST_NOTE) / (HIGHEST_NOTE - LOWEST_NOTE)
    held.add(id)
    motion.play(time)
    view.press(id, place, time)
    scene.presses.set([time, Infinity, velocity], (note - LOWEST_NOTE) * 3)
    energy = Math.min(1, energy + 0.1)
  }

  function stop(id: number, note: number, lifted: boolean, time: number) {
    if (!held.delete(id)) return
    if (!held.size) motion.release(time)
    view.release(id, time)
    if (lifted) scene.presses[(note - LOWEST_NOTE) * 3 + 1] = time
  }

  function draw(time: number) {
    view.draw(time, energy, position.eye, position.target, camera.firstPerson ? null : motion.amount(time))
  }

  function moveCamera(elapsed: number) {
    if (!moving) return
    moving = false
    // Sitting down starts from the resting gaze, not from where the player last looked.
    if (camera.firstPerson !== target.firstPerson) {
      camera.lookYaw = target.lookYaw
      camera.lookPitch = target.lookPitch
    }
    camera.firstPerson = target.firstPerson
    const ease = 1 - Math.exp(-elapsed * 14)
    for (const key of ["yaw", "pitch", "distance", "lookYaw", "lookPitch"] as const) {
      const delta = target[key] - camera[key]
      // Finish subpixel easing so a resting view has a stable camera matrix.
      camera[key] = Math.abs(delta) < 1e-7 ? target[key] : camera[key] + delta * ease
      if (camera[key] !== target[key]) moving = true
    }
    position = viewpoint()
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
      view.frame(covered / Math.max(1, size.height))
    }
    if (covered !== size.covered) {
      covered += (size.covered - covered) * (1 - Math.exp(-seconds * 14))
      if (Math.abs(size.covered - covered) < 0.5) covered = size.covered
      view.frame(covered / Math.max(1, size.height))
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
        return start(message.id, message.note, message.velocity, toSeconds(message.time))
      case "stop":
        return stop(message.id, message.note, message.lifted, toSeconds(message.time))
      case "sustain":
        scene.presses.set([message.on ? 1 : 0, toSeconds(message.time)], scene.presses.length - 2)
        return
      case "size":
        // The piano overlay can change the framing without resizing the canvas.
        if (size.width !== message.size.width || size.height !== message.size.height) resized = true
        size = message.size
        return
      case "camera":
        target = message.camera
        moving = true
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
