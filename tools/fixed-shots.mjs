// Photographs the same instants in any version, pixel for pixel, to compare a change in the drawing with what was there before:
// node tools/fixed-shots.mjs <folder> [scene...], with a dev server on port 5311 or URL=http://localhost:4173 for a preview of the build.
// The drawing worker's clock only moves when told, so nothing depends on how fast the frames come. ONLY="awake" keeps some of the pictures,
// STEPS=400 plays for less than the 1150 steps that wake a Scene, to see it halfway,
// and WITHOUT="drifting,mirrored" leaves out what those fragment shaders draw, such as Winter's snowflakes, which land a little differently each time.
// GPU=none takes WebGPU away, to see what other browsers get.
import { mkdirSync } from "node:fs"
import { chromium } from "playwright-core"

const { WITHOUT = "", URL: url = "http://localhost:5311", ONLY, SIZE = "1920x1080", STEPS = "1150" } = process.env, [folder, ...scenes] = process.argv.slice(2), [width, height] = SIZE.split("x").map(Number)
mkdirSync(folder, { recursive: true })

/** Runs in the drawing worker before anything else. */
function patch(without, bare) {
  const START = 1e5, state = { now: START, steps: 0, moving: false, playing: false, view: {}, frames: 0 }
  self.fixed = state
  performance.now = () => state.now
  Object.defineProperty(performance, "timeOrigin", { value: 0 })
  // Every frame is drawn, however busy the graphics card is.
  GPUQueue.prototype.onSubmittedWorkDone = () => Promise.resolve()
  WebGL2RenderingContext.prototype.clientWaitSync = () => WebGL2RenderingContext.ALREADY_SIGNALED
  if (bare) {
    Object.defineProperty(navigator, "gpu", { value: undefined })
    // The stand-in asks after a millisecond whether the card is done.
    const later = self.setTimeout
    self.setTimeout = (what, wait, ...of) => wait === 1 ? queueMicrotask(what) : later(what, wait, ...of)
  }
  // Coarser models come from workers of their own, and the pictures wait for them.
  const Helper = self.Worker
  state.helpers = 0
  self.Worker = class extends Helper { constructor(...of) { super(...of); state.helpers++ } terminate() { super.terminate(); state.helpers-- } }
  let seed = 1
  Math.random = () => (seed = seed * 48271 % 2147483647) / 2147483647
  const called = new WeakMap(), current = new WeakMap(), drawing = GPURenderPassEncoder.prototype, { setPipeline, draw, drawIndexed } = drawing, create = GPUDevice.prototype.createRenderPipelineAsync
  GPUDevice.prototype.createRenderPipelineAsync = async function (what) { const pipe = await create.call(this, what); called.set(pipe, what.fragment?.entryPoint); return pipe }
  drawing.setPipeline = function (pipe) { current.set(this, called.get(pipe)); setPipeline.call(this, pipe) }
  drawing.draw = function (...of) { if (!without.includes(current.get(this))) draw.apply(this, of) }
  drawing.drawIndexed = function (...of) { if (!without.includes(current.get(this))) drawIndexed.apply(this, of) }
  let scene, base, step = 0, held = []
  addEventListener("message", ({ data }) => { if (data.type === "scene") { scene = data; base ??= data.camera } })
  const tell = data => self.onmessage({ data }), request = self.requestAnimationFrame.bind(self)
  self.requestAnimationFrame = callback => request(() => {
    if (scene) {
      if (state.steps) {
        state.steps--
        // Now and then a jump that the app takes for a pause, or it would find 20 frames a second slow and draw fewer pixels.
        state.now += step % 14 ? 50 : 260
        // A chord every half second, held for a quarter.
        if (state.playing && step % 10 === 0) for (let k = 0; k < 3; k++) { const note = 48 + (step * 7 + k * 4) % 37, id = 1e6 + step * 3 + k; held.push({ id, note }); tell({ type: "start", id, note, velocity: .8, time: state.now }) }
        if (step % 10 === 5) for (const { id, note } of held.splice(0)) tell({ type: "stop", id, note, lifted: true, time: state.now })
        step++
      }
      // Far too little to see, and enough to count as moving.
      const place = { ...base, ...state.view }
      tell({ type: "camera", camera: { ...place, yaw: place.yaw + (state.moving ? state.frames % 2 * 1e-7 : 0) } })
    }
    state.frames++
    callback(state.now)
  })
}

const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] })
const views = { opening: {}, near: { distance: 1.9 }, seated: { firstPerson: true }, above: { pitch: .9 }, behind: { yaw: 2.6 } }
async function shoot(scene) {
  const page = await browser.newPage({ viewport: { width, height } }), said = new Set()
  await page.addInitScript(scene => localStorage.setItem("sonata", JSON.stringify({ scene, quality: "high" })), scene)
  page.on("console", message => { const text = message.text().slice(0, 900); if (message.type() === "error" && !said.has(text) && said.size < 5) console.error(scene, [...said.add(text)].at(-1)) })
  await page.route(/render\/worker\.ts|assets\/worker-/, async route => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `;(${patch})(${JSON.stringify(WITHOUT.split(","))}, ${process.env.GPU === "none"});\n${await response.text()}` })
  })
  await page.goto(url, { waitUntil: "domcontentloaded" })
  await page.getByText("Play in window", { exact: true }).click({ timeout: 60000 })
  const worker = page.workers().find(one => /render\/worker\.ts|assets\/worker-/.test(one.url()))
  const set = what => worker.evaluate(what => Object.assign(self.fixed, what), what)
  const frames = async many => { const to = await worker.evaluate(() => self.fixed.frames) + many; while (await worker.evaluate(() => self.fixed.frames) < to) await page.waitForTimeout(30) }
  const run = async steps => { await set({ steps }); while (await worker.evaluate(() => self.fixed.steps)) await page.waitForTimeout(30) }
  await frames(60)
  while (await worker.evaluate(() => self.fixed.helpers)) await page.waitForTimeout(50)
  // Moves past what the opening does by itself.
  await worker.evaluate(() => { self.fixed.now += 4000 })
  for (const music of ["silent", "awake"]) {
    if (music === "awake") { await set({ playing: true }); await run(+STEPS) }
    for (const [view, place] of Object.entries(views)) for (const moving of [true, false]) {
      const name = `${scene}-${music}-${view}-${moving ? "moving" : "parked"}`
      // The camera eases there, which takes time.
      if (moving) { await set({ view: place }); await run(56) }
      if (ONLY && !ONLY.split(",").every(part => name.includes(part))) continue
      await set({ moving })
      await frames(moving ? 6 : 45)
      await page.screenshot({ path: `${folder}/${name}.png` })
    }
  }
  await page.close()
}
try { for (const scene of scenes.length ? scenes : ["horizon", "winter", "after-hours", "print"]) await shoot(scene) } finally { await browser.close() }
