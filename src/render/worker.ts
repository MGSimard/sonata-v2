import { HIGHEST_NOTE, LOWEST_NOTE } from "../engine/keymap"
import { firstPersonView, orbitView, rigFor } from "../graphics/camera"
import type { FromWorker, SceneOrder, ToWorker } from "../graphics/protocol"
import { PerformanceMotion } from "../graphics/motion"
import { AutoResolution } from "../graphics/resolution"
import { openAfterHours } from "./after-hours/after-hours"
import { openGpu } from "./gpu"
import { openHorizon } from "./horizon"
import { Instrument } from "./instrument"
import type { SceneView } from "./view"
import { openWinter } from "./winter/winter"
import { loadWorld } from "./world"

const ORIGIN = performance.now()
/** Press time of a key that was never used. */
const UNUSED = -1e4
/** Seconds on this worker's clock, from epoch milliseconds. Small numbers keep GPU precision. */
const toSeconds = (epochMs: number) => (epochMs - performance.timeOrigin - ORIGIN) / 1000
const placeOf = (note: number) => (note - LOWEST_NOTE) / (HIGHEST_NOTE - LOWEST_NOTE)

const send = (message: FromWorker) => postMessage(message)
const fail = (error: unknown) => send({ type: "failed", reason: String(error) })
const slowest1Percent = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * 0.99)] ?? 0

const OPEN = { horizon: openHorizon, winter: openWinter, "after-hours": openAfterHours }

type Start = Extract<ToWorker, { type: "start" }>
type Stop = Extract<ToWorker, { type: "stop" }>
/** Onset, release and velocity per key, then pedal state and transition time. */
const presses = new Float32Array((HIGHEST_NOTE - LOWEST_NOTE + 1) * 3 + 2).fill(UNUSED)
/** Presses whose key is still down. */
const held = new Map<number, Start>()
const motion = new PerformanceMotion()
let measuring = false

/** Read while the browser is still opening the graphics card. */
const world = loadWorld()
let session: ReturnType<typeof begin> | undefined
let order!: SceneOrder
/** Ends the Scene that is drawn or loading. */
let leave = () => {}
let view: SceneView | undefined
/** What a Scene that is still loading has to hear once it is there. */
let missed: (Start | Stop)[] = []

/** The graphics card and the piano stay for the whole visit, and only the Scene around them changes. */
function begin(canvas: OffscreenCanvas) {
  const gpu = openGpu(canvas)
  gpu.then(({ device }) => device.lost).then(({ message }) => { leave(); fail(`The graphics device was lost. ${message}`) }, () => {})
  return { gpu, piano: Promise.all([gpu, world]).then(([gpu, world]) => new Instrument(gpu, world, presses)) }
}

async function enter({ turn, scene, quality }: SceneOrder) {
  leave()
  view = undefined
  missed = [...held.values()]
  let left = false, end = () => {}
  leave = () => { left = true; end() }
  try {
    const { gpu, piano } = session!, opening = gpu.then(gpu => {
      const own = gpu.shelf()
      if (left) own.clear()
      else {
        end = own.clear
        send({ type: "context", turn })
      }
      return own
    })
    const [own, opened] = await Promise.all([opening, OPEN[scene](opening, quality, piano)])
    // Until the card has everything, frames would only pile up. Waiting also lets what was played meanwhile into the first picture.
    await own.queue.onSubmittedWorkDone()
    if (left) return
    view = opened
    for (const message of missed.splice(0)) tell(message)
    const halt = run(opened, own.context.canvas as OffscreenCanvas, turn)
    end = () => { halt(); own.clear() }
  } catch (error) {
    if (!left) fail(error)
  }
}

function tell(message: Start | Stop) {
  if (!view) missed.push(message)
  else if (message.type === "start") view.press(message.id, placeOf(message.note), toSeconds(message.time))
  else view.release(message.id, toSeconds(message.time))
}

/** Draws a Scene for as long as the player stays. Call the result to stop. */
function run(view: SceneView, canvas: OffscreenCanvas, turn: number) {
  view.onMoment = moment => send({ type: "moment", turn, moment })
  const resolution = new AutoResolution(), rig = rigFor(order.scene)
  let { size, camera: target } = order
  let covered = size.covered
  let resized = true
  const camera = { ...target }
  let moving = false
  const viewpoint = () => (camera.firstPerson ? firstPersonView(camera) : orbitView(camera, rig))
  let position = viewpoint()

  function moveCamera(elapsed: number) {
    if (order.camera !== target) {
      target = order.camera
      moving = true
    }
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

  let next = 0, shown = 0
  function frame() {
    next = requestAnimationFrame(frame)
    // The page still has the last Scene's picture until this one's first has gone out.
    if (shown++ === 1) send({ type: "ready", turn })
    const now = performance.now()
    const elapsed = now - last
    last = now
    // A pause means the page was hidden, not that drawing was slow.
    if (elapsed > 250) {
      periodStart = now
      periodFrames = 0
    } else if (now - periodStart > 1000) endPeriod(now)

    const seconds = Math.min(0.1, elapsed / 1000)
    // The piano overlay can change the framing without resizing the canvas.
    if (size.width !== order.size.width || size.height !== order.size.height) resized = true
    size = order.size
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
    if (view.timer) view.timer.on = measuring
    const visible = 1 - Math.min(covered / Math.max(1, size.height), 0.8)
    const time = (now - ORIGIN) / 1000
    if (view.draw(time, { ...position, visible, firstPerson: camera.firstPerson }, motion.amount(time))) periodFrames++
    cpuTimes.push(performance.now() - now)
  }
  frame()
  return () => cancelAnimationFrame(next)
}

onmessage = ({ data }: MessageEvent<ToWorker>) => {
  switch (data.type) {
    case "init":
      session = begin(data.canvas)
      return
    case "scene":
      order = data
      void enter(data)
      return
    case "start": {
      const time = toSeconds(data.time)
      held.set(data.id, data)
      motion.play(time)
      tell(data)
      presses.set([time, Infinity, data.velocity], (data.note - LOWEST_NOTE) * 3)
      return
    }
    case "stop": {
      if (!held.delete(data.id)) return
      const time = toSeconds(data.time)
      tell(data)
      if (!held.size) motion.release(time)
      if (data.lifted) presses[(data.note - LOWEST_NOTE) * 3 + 1] = time
      return
    }
    case "sustain":
      presses.set([data.on ? 1 : 0, toSeconds(data.time)], presses.length - 2)
      return
    case "size":
      order = { ...order, size: data.size }
      return
    case "camera":
      order = { ...order, camera: data.camera }
      return
    case "measure":
      measuring = data.on
  }
}
