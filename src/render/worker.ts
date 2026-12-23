import { HIGHEST_NOTE, LOWEST_NOTE } from "../engine/keymap"
import { firstPersonView, orbitView, rigFor } from "../graphics/camera"
import type { FromWorker, ToWorker } from "../graphics/protocol"
import { PerformanceMotion } from "../graphics/motion"
import { AutoResolution } from "../graphics/resolution"
import { openAfterHours } from "./after-hours/after-hours"
import { openGpu } from "./gpu"
import { openHorizon } from "./horizon"
import { openWinter } from "./winter/winter"

const ORIGIN = performance.now()
/** Press time of a key that was never used. */
const UNUSED = -1e4
/** Seconds on this worker's clock, from epoch milliseconds. Small numbers keep GPU precision. */
const toSeconds = (epochMs: number) => (epochMs - performance.timeOrigin - ORIGIN) / 1000

const send = (message: FromWorker) => postMessage(message)
const fail = (error: unknown) => send({ type: "failed", reason: String(error) })
const slowest1Percent = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * 0.99)] ?? 0

async function run({ canvas, quality, scene, camera: firstCamera, size: firstSize }: Extract<ToWorker, { type: "init" }>) {
  const gpu = await openGpu(canvas)
  let lost = false
  gpu.device.lost.then(({ message }) => { lost = true; fail(`The graphics device was lost. ${message}`) })
  send({ type: "context" })
  /** Onset, release and velocity per key, then pedal state and transition time. */
  const presses = new Float32Array((HIGHEST_NOTE - LOWEST_NOTE + 1) * 3 + 2).fill(UNUSED)
  const view = await { horizon: openHorizon, winter: openWinter, "after-hours": openAfterHours }[scene](gpu, quality, presses)
  view.onMoment = (moment) => send({ type: "moment", moment })

  const resolution = new AutoResolution()
  let size = firstSize
  let covered = firstSize.covered
  let resized = true
  let target = firstCamera
  const camera = { ...firstCamera }
  let moving = false
  const viewpoint = () => (camera.firstPerson ? firstPersonView(camera) : orbitView(camera, rigFor(scene)))
  let position = viewpoint()
  /** Presses whose key is still down. */
  const held = new Set<number>()
  const motion = new PerformanceMotion()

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
      // The last of the easing is too small to see, and a camera at rest costs far less to draw.
      camera[key] = Math.abs(delta) < 1e-5 ? target[key] : camera[key] + delta * ease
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
  if (view.timer) view.timer.onTime = (ms) => gpuTimes.push(ms)

  function endPeriod(now: number) {
    const frameMs = (now - periodStart) / Math.max(1, periodFrames)
    if (measuring) {
      const readout = {
        fps: 1000 / frameMs, cpu: slowest1Percent(cpuTimes), gpu: gpuTimes.length ? slowest1Percent(gpuTimes) : null,
        width: canvas.width, height: canvas.height,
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
    if (lost) return
    requestAnimationFrame(frame)
    const now = performance.now()
    const elapsed = now - last
    last = now
    // A pause means the page was hidden, not that drawing was slow.
    if (elapsed > 250) {
      periodStart = now
      periodFrames = 0
    } else if (now - periodStart > 1000) endPeriod(now)

    const seconds = Math.min(0.1, elapsed / 1000)
    if (resized) {
      resized = false
      const scaled = (pixels: number) => Math.max(1, Math.round(pixels * resolution.scale))
      view.resize(scaled(size.width), scaled(size.height))
    }
    if (covered !== size.covered) {
      covered += (size.covered - covered) * (1 - Math.exp(-seconds * 14))
      if (Math.abs(size.covered - covered) < 0.5) covered = size.covered
    }
    moveCamera(seconds)
    const visible = 1 - Math.min(covered / Math.max(1, size.height), 0.8)
    const time = (now - ORIGIN) / 1000
    if (view.draw(time, { ...position, visible, firstPerson: camera.firstPerson }, motion.amount(time))) periodFrames++
    cpuTimes.push(performance.now() - now)
  }

  // After this turn of the event loop, so what was played while the Scene loaded is in the first picture.
  setTimeout(() => {
    last = periodStart = performance.now()
    frame()
    send({ type: "ready" })
  })

  return (message: ToWorker) => {
    switch (message.type) {
      case "start": {
        const { id, note, velocity } = message, time = toSeconds(message.time)
        held.add(id)
        motion.play(time)
        view.press(id, (note - LOWEST_NOTE) / (HIGHEST_NOTE - LOWEST_NOTE), time)
        presses.set([time, Infinity, velocity], (note - LOWEST_NOTE) * 3)
        return
      }
      case "stop": {
        const time = toSeconds(message.time)
        if (!held.delete(message.id)) return
        view.release(message.id, time)
        if (!held.size) motion.release(time)
        if (message.lifted) presses[(message.note - LOWEST_NOTE) * 3 + 1] = time
        return
      }
      case "sustain":
        presses.set([message.on ? 1 : 0, toSeconds(message.time)], presses.length - 2)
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
        if (view.timer) view.timer.on = message.on
        return
    }
  }
}

let handle: ((message: ToWorker) => void) | undefined
/** What arrived while the Scene was loading. */
const early: ToWorker[] = []
onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type !== "init") return handle ? handle(data) : void early.push(data)
  run(data).then((ready) => {
    handle = ready
    for (const message of early.splice(0)) ready(message)
  }).catch(fail)
}
