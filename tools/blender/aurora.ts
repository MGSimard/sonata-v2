// The moon giving way to the aurora, over the valley layout.
import type { SkyState } from "../../src/graphics/aurora"
import { enterFirstPerson, firstPersonView, followPointers, orbitView, startCamera } from "../../src/graphics/camera"
import type { CameraPlace } from "../../src/graphics/protocol"
import { buildScene } from "../../src/graphics/scene"
import { WinterView } from "../../src/graphics/winter"
import { initial } from "../../src/graphics/groves"
import { spruceForest } from "../../src/graphics/spruces"
import { WinterMusic } from "../../src/graphics/winter-music"

const canvas = document.querySelector<HTMLCanvasElement>("#scene")!
const start = startCamera("winter")
const view = new WinterView(canvas, buildScene("high", "winter"), "high", async sky => (await spruceForest(sky, initial().trees)).root)

const views: Record<string, CameraPlace> = {
  open: start, left: { ...start, yaw: 2.5 }, right: { ...start, yaw: .5 }, back: { ...start, yaw: -1.64 }, up: { ...start, pitch: -.8, distance: 9 }, zenith: { ...start, pitch: -1.4, distance: 5 }, stream: { ...start, yaw: 1.36, pitch: .3, distance: 17 },
  piano: { ...start, yaw: 1.05, pitch: .12, distance: 4.2 }, seat: enterFirstPerson(start),
}
/** Seconds into the sequence, then the sky there. */
const STEPS: [number, SkyState][] = [
  [0, { moon: 1, open: 0, active: 0 }], [5, { moon: 1, open: 0, active: 0 }], [11, { moon: 0, open: 0, active: 0 }], [13, { moon: 0, open: 0, active: 0 }],
  [23, { moon: 0, open: .55, active: 0 }], [28, { moon: 0, open: .75, active: .15 }], [38, { moon: 0, open: 1, active: 1 }], [60, { moon: 0, open: 1, active: 1 }],
]
const LAST = STEPS.at(-1)![0]
function nightAt(at: number): SkyState {
  const k = Math.max(1, STEPS.findIndex(([when]) => when >= at)), [t0, a] = STEPS[k - 1]!, [t1, b] = STEPS[k]!
  const f = Math.min(1, Math.max(0, (at - t0) / (t1 - t0))), e = f * f * (3 - 2 * f)
  return { moon: a.moon + (b.moon - a.moon) * e, open: a.open + (b.open - a.open) * e, active: a.active + (b.active - a.active) * e }
}

/** Right beside the hand lantern. */
const close: { eye: [number, number, number]; target: [number, number, number] } = { eye: [1.35, 1.35, .42], target: [.6, 1.19, -.13] }
let beside = false

let camera = start, at = 50, playing = false, last = 0
const slider = document.querySelector<HTMLInputElement>("#at")!, play = document.querySelector<HTMLElement>("#play")!
slider.max = String(LAST)
const show = () => { slider.value = String(at); play.textContent = playing ? "Pause" : "Play the awakening" }
slider.oninput = () => { pianist = undefined; at = Number(slider.value); playing = false; show() }
play.onclick = () => { pianist = undefined; playing = !playing; if (playing && at >= LAST) at = 0; show() }
for (const button of document.querySelectorAll<HTMLElement>("[data-view]")) button.onclick = () => { beside = button.dataset.view === "lantern"; camera = views[button.dataset.view!] ?? start }
for (const button of document.querySelectorAll<HTMLElement>("[data-at]")) button.onclick = () => { pianist = undefined; at = Number(button.dataset.at); playing = false; show() }
// A made-up pianist: ten seconds of easy playing, a build, a full minute of changing strength, then silence. Only the first wait is shortened.
let pianist: { start: number; next: number; id: number } | undefined
const perform = document.querySelector<HTMLElement>("#perform")!
perform.onclick = () => { playing = false; view.music = new WinterMusic(8); pianist = { start: -1, next: 0, id: 0 }; show() }
function performUntil(time: number) {
  if (!pianist) return
  if (pianist.start < 0) pianist.start = pianist.next = time
  while (pianist.next <= time && pianist.next < pianist.start + 75) {
    const t = pianist.next - pianist.start, strength = t < 20 ? .25 : t < 34 ? .35 : .5 + .5 * Math.sin((t - 34) / 41 * Math.PI)
    const notes = Math.random() < .12 + strength * .2 ? 3 : 1
    for (let i = 0; i < notes; i++) { const id = ++pianist.id; view.press(id, .25 + .55 * Math.random(), pianist.next); view.release(id, pianist.next + .2) }
    pianist.next += .55 - .42 * strength
  }
}
followPointers(canvas, update => { beside = false; camera = update(camera) })

const fit = () => { view.resize(Math.round(innerWidth * devicePixelRatio), Math.round(innerHeight * devicePixelRatio)); view.frame(0) }
fit()
addEventListener("resize", fit)
show()
// For measuring scripts.
Object.assign(window, { view })
await view.ready
const loop = (now: number) => {
  if (playing) { at = Math.min(LAST, at + Math.min(.1, (now - last) / 1000)); if (at >= LAST) playing = false; show() }
  last = now
  view.night = pianist ? undefined : nightAt(at)
  performUntil(now / 1000 + 40)
  const { eye, target } = beside ? close : camera.firstPerson ? firstPersonView(camera) : orbitView(camera)
  view.draw(now / 1000 + 40, 0, eye, target, camera.firstPerson ? null : 0)
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
setTimeout(() => { document.body.dataset.ready = "true" }, 1500)
