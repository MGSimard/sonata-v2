// Judges the ice in the real clearing, on either shore, from fixed views. ?ice=ring|channel&view=open|low|above|near|rockleft|rockright
import { firstPersonView, followPointers, orbitView, startCamera } from "../../src/graphics/camera"
import type { CameraPlace } from "../../src/graphics/protocol"
import { LANTERNS } from "../../src/graphics/winter-place"
import { buildScene } from "../../src/graphics/scene"
import { WinterView } from "../../src/graphics/winter"

const canvas = document.querySelector("canvas")!
const query = new URLSearchParams(location.search)
const start = startCamera("winter")
const views: Record<string, CameraPlace> = {
  open: start,
  low: { ...start, yaw: 1.5, pitch: .08, distance: 8.5 },
  above: { ...start, yaw: 1.2, pitch: 1.4, distance: 17 },
  near: { ...start, yaw: 1.35, pitch: .42, distance: 5 },
  rockleft: { ...start, yaw: -2.9, pitch: .16, distance: 12.5 },
  rockright: { ...start, yaw: .2, pitch: .16, distance: 12.5 },
}
// A lantern from nearby, as the concept sheet's close-up tile shows it.
const [lx, ly, lz] = LANTERNS[0]!
const portraits: Record<string, ReturnType<typeof orbitView>> = {
  lantern: { eye: [lx + 1.25, ly + 1.05, lz - .5], target: [lx, ly + .98, lz] },
  post: { eye: [lx + 2.3, ly + .95, lz - 1.6], target: [lx, ly + .7, lz] },
}
let portrait = portraits[query.get("view") ?? ""]
let camera = views[query.get("view") ?? "open"] ?? start
const view = new WinterView(canvas, buildScene("high", "winter"), "high")
const draw = () => {
  const { eye, target } = portrait ?? (camera.firstPerson ? firstPersonView(camera) : orbitView(camera))
  view.draw(performance.now() / 1000, 0, eye, target, camera.firstPerson ? null : 0)
}
const fit = () => {
  view.resize(Math.round(innerWidth * devicePixelRatio), Math.round(innerHeight * devicePixelRatio))
  view.frame(0)
}
fit()
addEventListener("resize", fit)
followPointers(canvas, update => { portrait = undefined; camera = update(camera) })
for (const link of document.querySelectorAll("a")) {
  if (new URL(link.href).searchParams.get("ice") === (query.get("ice") ?? "ring")) link.setAttribute("aria-current", "page")
}
for (const button of document.querySelectorAll("button")) button.onclick = () => {
  portrait = portraits[button.dataset.view!]
  camera = views[button.dataset.view!] ?? camera
}

await view.ready
const loop = () => { draw(); requestAnimationFrame(loop) }
loop()
setTimeout(() => { document.body.dataset.ready = "true" }, 1500)
