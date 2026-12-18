import { followPointers, firstPersonView, orbitView, startCamera, enterFirstPerson } from "../../src/graphics/camera"
import { buildScene } from "../../src/graphics/scene"
import { WinterView } from "../../src/graphics/winter"
import { forestMode, previewPlan, publish } from "./preview-plan"
import { levels } from "./clearing"
import { planting } from "./distance"
import { spruceForest, varieties } from "../../src/graphics/spruces"
import { apply, distance, diversify, initial, limit, readPlan, type Brush, type Plan, type Point, type Stroke } from "../../src/graphics/groves"
import { plantingMap } from "./map"

if (!import.meta.env.DEV) throw new Error("Run the forest studio on the development server.")
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const input = (id: string) => el<HTMLInputElement>(id)
const status = (s: string) => { el("status").textContent = s }
const storage = "sonata.winter.planting.1"
const canvas = el<HTMLCanvasElement>("winter")
const map = el<HTMLCanvasElement>("map")
const chart = plantingMap(map)
const undo: Plan[] = [], redo: Plan[] = []
let plan = initial()
let saved = false
try {
  const raw = localStorage.getItem(storage)
  if (raw) { plan = readPlan(raw); saved = true }
} catch { status("Could not read local plan") }
let camera = startCamera("winter")
let brush: Brush = "plant"
let cursor: Point | undefined
let stroke: Stroke | undefined
let refresh: (plan: Plan) => void
let ready = false
let redraw = false
const perspective = () => camera.firstPerson ? firstPersonView(camera) : orbitView(camera)

function overlay() {
  if (map.clientWidth === 0) return
  const {eye,target} = perspective()
  const fov = Math.atan(Math.tan(25*Math.PI/180)*canvas.clientWidth/canvas.clientHeight)
  chart.draw(eye, target, fov, cursor, brush === "pin" ? 3 : Number(input("radius").value), brush === "clear")
  el("coords").textContent = cursor ? 'X '+cursor.x.toFixed(1)+'   Z '+cursor.z.toFixed(1) : "150 m across"
}

function draw() {
  if (!ready || redraw) return
  redraw = true
  requestAnimationFrame(() => {
    redraw = false
    const {eye,target} = perspective()
    view.draw(8,0,eye,target,camera.firstPerson ? null : 0)
  })
}

const variety = el<HTMLSelectElement>("variety")
for (const [i, name] of varieties.entries()) {
  variety.add(new Option(String.fromCharCode(65+i)+" · "+name, String(i)))
}
el("diversify").onclick = () => commit(diversify(plan))

function describe(p: Plan) {
  el("diversify").hidden = !p.trees.some(t => !t.pinned) || p.trees.some(t => !t.pinned && t.layout > 1)
  el("count").textContent = String(p.trees.length)
  el("pins").textContent = String(p.trees.filter(t=>t.pinned).length)
  const counts = Array<number>(20).fill(0)
  for (const tree of p.trees) {
    const bin = Math.round(tree.height)-4
    counts[bin] = counts[bin]!+1
  }
  el("hist").replaceChildren(...counts.map((n,i) => {
    const bar = document.createElement("i")
    bar.style.height = Math.max(1,27*n/Math.max(1,...counts))+"px"
    bar.title = (i+4)+" m · "+n+" trees"
    return bar
  }))
  chart.plant(p.trees)
  overlay()
}

function commit(next: Plan, history = true) {
  if (next === plan) {
    status(plan.trees.length >= limit ? "Tree limit reached" : "No change here")
    describe(plan)
    return
  }
  if (history) {
    undo.push(plan)
    if (undo.length > 50) undo.shift()
    redo.length = 0
  }
  plan = next
  previewStatus()
  input("seed").value = String(plan.seed)
  seedLabel()
  el<HTMLButtonElement>("undo").disabled = !undo.length
  el<HTMLButtonElement>("redo").disabled = !redo.length
  try {
    localStorage.setItem(storage,JSON.stringify(plan))
    status("Saved locally")
  } catch { status("Storage full · export to save") }
  describe(plan)
  if (ready) { refresh(plan); draw() }
}

const mode = forestMode(new URLSearchParams(location.search).get("forest"))
let active: Awaited<ReturnType<typeof previewPlan>> = null
function previewStatus() {
  const same = active && active.mode === mode && JSON.stringify(active.trees) === JSON.stringify(plan.trees)
  el("active").textContent = active ? (same ? "Applied to Sonata" : "Earlier plan applied") : "Development preview"
  el("note").textContent = active ? "Reload Winter Clearing on this browser to see the applied plan."
    : "Apply a snapshot, then reload Winter Clearing in Sonata."
  el("restore").hidden = !active
  el<HTMLButtonElement>("apply").disabled = !!same
}
async function preview(next: Plan | null) {
  try {
    await publish(next,mode)
    active = next && { ...next, mode }
    previewStatus()
    if (!active) status("Default forest restored on reload")
  } catch { status("Preview storage unavailable") }
}
el("apply").onclick = () => preview(plan)
el("restore").onclick = () => preview(null)
previewPlan().then(p => { active = p; previewStatus() }).catch(() => {
  el("restore").hidden = false
  status("Remove unreadable preview")
})

function travel(back: boolean) {
  if (stroke) return
  const [from, to] = back ? [undo,redo] as const : [redo,undo] as const
  const next = from.pop()
  if (!next) return
  to.push(plan)
  commit(next,false)
}
el("undo").onclick = () => travel(true)
el("redo").onclick = () => travel(false)
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && document.body.classList.contains("large")) el("expand").click()
  if (e.target instanceof HTMLInputElement || !(e.ctrlKey || e.metaKey)) return
  if (["z","y"].includes(e.key.toLowerCase())) {
    e.preventDefault()
    travel(!e.shiftKey && e.key.toLowerCase()==="z")
  }
})
input("seed").value = String(plan.seed)
function seedLabel() {
  el("regenerate").textContent = input("seed").valueAsNumber === plan.seed ? "Next seed" : "Regrow"
}
input("seed").oninput = seedLabel
seedLabel()
el("regenerate").onclick = () => {
  const seed = input("seed").valueAsNumber
  if (!Number.isInteger(seed) || seed<1 || seed>999999) return status("Choose a seed from 1 to 999999")
  commit(initial(seed === plan.seed ? seed%999999+1 : seed, plan.trees.filter(t=>t.pinned)))
}
el("export").onclick = () => {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)],{type:"application/json"}))
  link.download = "winter-clearing-"+plan.seed+".json"
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),1000)
}
el("import").onclick = () => input("file").click()
input("file").onchange = async () => {
  const file = input("file").files?.[0]
  if (!file) return
  input("file").value = ""
  try { commit(readPlan(await file.text())) }
  catch { status("Could not open this plan") }
}

const hints = {
  plant:"Paint groups of spruces on the map. The tallest trees grow near the centre of your brush.",
  clear:"Sweep over trees to thin them. At 100% the brush clears every unpinned tree.",
  height:"Brush over trees to bring them closer to the selected height. Pinned trees stay fixed.",
  pin:"Tap a tree to lock or unlock it. Tap open ground to plant a pinned spruce.",
}
function controls() {
  el("hint").textContent = hints[brush]
  el("strengthLabel").textContent = brush === "plant" ? "Density" : "Strength"
  for (const name of ["radius","strength","height"]) {
    const item = input(name)
    item.parentElement!.hidden = name === "height" ? brush === "clear" : brush === "pin"
    item.nextElementSibling!.textContent = item.value + (name==="strength" ? "%" : " m")
    item.oninput = controls
  }
  overlay()
}
const tools = document.querySelectorAll<HTMLButtonElement>("[data-brush]")
for (const btn of tools) btn.onclick = () => {
  brush = btn.dataset.brush as Brush
  for (const other of tools) other.ariaPressed = String(other===btn)
  controls()
}
function append(p: Point) {
  if (!stroke || stroke.brush === "pin") return
  const prev = stroke.path.at(-1)!
  const d = distance(p,prev)
  const spacing = Math.max(1,stroke.radius*.32)
  if (d < spacing) return
  for (let step=spacing;step<=d;step+=spacing) {
    stroke.path.push({ x:prev.x+(p.x-prev.x)*step/d, z:prev.z+(p.z-prev.z)*step/d })
  }
  describe(apply(plan,stroke))
}
map.onpointerdown = e => {
  if (stroke || e.button !== 0) return
  map.setPointerCapture(e.pointerId)
  cursor = chart.point(e)
  stroke = { brush, path:[cursor], radius:+input("radius").value, strength:+input("strength").value/100,
    layout: variety.value === "" ? undefined : Number(variety.value),
    height:+input("height").value, seed:plan.seed+plan.strokes.length*374761393 }
  describe(apply(plan,stroke))
}
map.onpointermove = e => {
  cursor = chart.point(e)
  if (map.hasPointerCapture(e.pointerId)) append(cursor)
  overlay()
}
map.onpointerleave = () => { cursor = undefined; overlay() }
map.onpointercancel = () => { stroke = undefined; describe(plan) }
map.onpointerup = e => {
  if (!stroke || !map.hasPointerCapture(e.pointerId)) return
  append(chart.point(e))
  const next = apply(plan,stroke)
  stroke = undefined
  commit(next)
}
const views = document.querySelectorAll<HTMLButtonElement>("[data-view]")
for (const btn of views) btn.onclick = () => {
  camera = startCamera("winter")
  if (btn.dataset.view === "right") camera.yaw -= 3
  if (btn.dataset.view === "seat") camera = enterFirstPerson(camera)
  for (const other of views) other.ariaPressed = String(btn===other)
  overlay()
  draw()
}
followPointers(canvas,update => {
  camera = update(camera)
  for (const btn of views) btn.ariaPressed = "false"
  overlay()
  draw()
})
el("expand").onclick = () => {
  const large = document.body.classList.toggle("large")
  el("expand").textContent = large ? "Back to map" : "Enlarge scene"
}
controls()
describe(plan)
const view = new WinterView(canvas, buildScene("high","winter"), "high", async (sky,reflect,renderer) => {
  async function stand() {
    if (mode !== "current") {
      const { treeline } = await import("./treeline")
      return spruceForest(sky,plan.trees,limit,mode==="candidate" ? cards => treeline(renderer,sky,cards) : undefined)
    }
    const original = await planting(sky,limit)
    function update(trees: Plan["trees"]) {
      const { near, far } = levels(trees)
      original.update(near,far)
    }
    update(plan.trees)
    return {root:original.root,update}
  }
  const stands = await stand()
  let shown = plan
  refresh = p => {
    if (shown === p) return
    stands.update(p.trees)
    reflect()
    shown = p
  }
  return stands.root
})

function resize() {
  if (!canvas.clientWidth || !canvas.clientHeight) return
  const ratio = Math.min(2,devicePixelRatio)
  view.resize(Math.round(canvas.clientWidth*ratio),Math.round(canvas.clientHeight*ratio))
  view.frame(0)
  overlay()
  draw()
}
new ResizeObserver(resize).observe(canvas)
view.ready.then(() => {
  ready = true
  refresh(plan)
  el("loading").hidden = true
  status(saved || undo.length ? "Saved locally" : "Original planting")
  resize()
  document.body.dataset.ready = "true"
}).catch(error => {
  console.error(error)
  el("loading").textContent = "Could not load the scene. Check the spruce GLB and piano assets."
  status("Map only")
})
