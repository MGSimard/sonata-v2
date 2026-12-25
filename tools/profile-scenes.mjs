// Times every Scene silent, playing and awake, with the camera parked and turning: node tools/profile-scenes.mjs [scene...]
// with a dev server on port 5311, or URL=http://localhost:4173 for a preview of the build. About 45 seconds a Scene.
// PASSES=0 leaves out each pass's own time, FOLDER=<folder> saves a picture of every situation, VIEW=near|seated|above moves the camera,
// WITHOUT="needles;settled;needles,settled" times each situation again with those shaders' drawing left out, and lists all of them with their triangles,
// AGAINST=<url> compares with another version: the other, this one, this one, the other, so that a card that warms up favours neither.
// CAPPED=1 keeps the screen's own frame rate, SAVE=<file> keeps the numbers. The clock is run ahead to wake a Scene, so a minute of music takes seconds.
import { mkdirSync, writeFileSync } from "node:fs"
import { chromium } from "playwright-core"

const { URL: url = "http://localhost:5311", PASSES = process.env.AGAINST ? "0" : "1", AGAINST, FOLDER, VIEW, CAPPED, SAVE, ONLY, WITHOUT } = process.env
const available = ["horizon", "winter", "after-hours", "print"], scenes = process.argv.slice(2)
if (scenes.some(scene => !available.includes(scene))) throw Error(`Choose from ${available.join(", ")}`)

/** Runs in the drawing worker before anything else. */
function patch() {
  const clock = performance.now.bind(performance), state = { mode: "off", skip: 0, playing: false, turning: false, cpu: [], frames: [], passes: new Map(), pending: [], sent: 0, without: [], drawn: new Map(), counting: false }
  let skipped = 0, turns = 0, scene, base, device, set, spare = [], id = 1e6, step = 0, nextNote = 0
  self.profile = state
  performance.now = () => clock() + skipped
  // Coarser models come from workers of their own, and the timing waits for them.
  const Helper = self.Worker
  state.helpers = 0
  self.Worker = class extends Helper { constructor(...of) { super(...of); state.helpers++ } terminate() { super.terminate(); state.helpers--; state.helped = clock() } }
  addEventListener("message", ({ data }) => { if (data.type === "scene") { scene = data; base ??= data.camera } })
  const tell = data => self.onmessage({ data }), epoch = () => performance.timeOrigin + performance.now()
  const down = []
  function play() {
    const now = performance.now()
    while (down.length && (down[0].until <= now || !state.playing)) { const { id, note } = down.shift(); tell({ type: "stop", id, note, lifted: true, time: epoch() }) }
    if (!state.playing || now < nextNote) return
    nextNote = now + 125
    // Every eighth step is a chord, because some Scenes wait for a strong moment.
    for (let k = 0; k < (step % 8 ? 1 : 3); k++) {
      const note = 48 + (step * 7 + k * 4) % 37
      tell({ type: "start", id: ++id, note, velocity: .8, time: epoch() })
      down.push({ id, note, until: now + 110 })
    }
    step++
  }
  const request = self.requestAnimationFrame.bind(self)
  self.requestAnimationFrame = callback => request(time => {
    // Now and then a jump that the app takes for a pause, or it would find 20 frames a second slow and draw fewer pixels.
    if (state.skip) skipped += turns++ % 14 ? state.skip : 260
    if (scene) {
      play()
      const place = { ...base, ...state.view }
      if (state.turning) tell({ type: "camera", camera: { ...place, yaw: place.yaw + .25 * Math.sin(clock() * .0012), lookYaw: (place.lookYaw ?? 0) + .2 * Math.sin(clock() * .0012) } })
      else if (state.placed !== state.view) { state.placed = state.view; tell({ type: "camera", camera: place }) }
    }
    const from = clock(), sent = state.sent
    callback(time)
    if (state.mode !== "off" && state.sent > sent) state.cpu.push(clock() - from)
  })

  const adapter = GPUAdapter.prototype, requestDevice = adapter.requestDevice
  adapter.requestDevice = async function (...of) {
    device = await requestDevice.apply(this, of)
    set = device.createQuerySet({ type: "timestamp", count: 2048 })
    spare = Array.from({ length: 12 }, () => ({ resolved: device.createBuffer({ size: 16384, usage: 512 | 4 }), read: device.createBuffer({ size: 16384, usage: 8 | 1 }) }))
    return device
  }
  const encoder = GPUCommandEncoder.prototype, names = new WeakMap()
  const named = () => (new Error().stack.split("\n").slice(3).filter(line => /\/src\/render\//.test(line) && !/render\/film\.ts|worker\.ts/.test(line)).slice(0, 3)
    .map(line => { const [, who = "", file, at] = /at (?:new )?(?:async )?(\S+)? ?\(?.*\/([\w-]+)\.ts[^:]*:(\d+)/.exec(line) ?? []; return `${file}.${who.replace(/^.*[.#]/, "")}:${at}` })).join(" < ") || "pass"
  for (const kind of ["beginRenderPass", "beginComputePass"]) {
    const begin = encoder[kind]
    encoder[kind] = function (what = {}) {
      if (state.mode === "off" || !set) return begin.call(this, what)
      let mine = names.get(this)
      if (!mine) names.set(this, mine = { names: [], ends: false })
      const i = mine.names.length, wanted = what.timestampWrites
      if (state.mode === "whole") {
        mine.names.push("")
        const writes = { querySet: set, ...i ? {} : { beginningOfPassWriteIndex: 0 }, ...wanted?.endOfPassWriteIndex === undefined ? {} : { endOfPassWriteIndex: 1 } }
        if (writes.endOfPassWriteIndex) mine.ends = true
        return begin.call(this, { ...what, timestampWrites: Object.keys(writes).length > 1 ? writes : undefined })
      }
      mine.names.push(named())
      return begin.call(this, { ...what, timestampWrites: { querySet: set, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 } })
    }
  }
  // The app's own timing would read stamps that were moved.
  const resolve = encoder.resolveQuerySet, copy = encoder.copyBufferToBuffer, finish = encoder.finish
  encoder.finish = function (...of) {
    const mine = names.get(this), whole = state.mode === "whole"
    if (mine && spare.length && (!whole || mine.ends)) {
      const room = spare.pop(), count = whole ? 2 : mine.names.length * 2
      resolve.call(this, set, 0, count, room.resolved, 0)
      copy.call(this, room.resolved, 0, room.read, 0, count * 8)
      state.pending.push({ room, count, mode: state.mode, names: mine.names })
    }
    return finish.apply(this, of)
  }
  // Which shader draws what, to leave some out or to count them.
  const called = new WeakMap(), current = new WeakMap(), drawing = GPURenderPassEncoder.prototype, setPipeline = drawing.setPipeline
  for (const how of ["createRenderPipeline", "createRenderPipelineAsync"]) {
    const create = GPUDevice.prototype[how]
    GPUDevice.prototype[how] = function (what) {
      const made = create.call(this, what), name = (what.fragment ?? what.vertex).entryPoint, keep = pipe => { called.set(pipe, name); return pipe }
      return made instanceof Promise ? made.then(keep) : keep(made)
    }
  }
  drawing.setPipeline = function (pipe) { current.set(this, called.get(pipe)); setPipeline.call(this, pipe) }
  for (const how of ["draw", "drawIndexed"]) {
    const draw = drawing[how]
    drawing[how] = function (count, many = 1, ...rest) {
      const name = current.get(this)
      if (state.without.includes(name)) return
      if (state.counting) { const sum = state.drawn.get(name) ?? { draws: 0, triangles: 0 }; sum.draws++; sum.triangles += (how === "draw" ? count - 2 : count / 3) * many; state.drawn.set(name, sum) }
      draw.call(this, count, many, ...rest)
    }
  }
  const submit = GPUQueue.prototype.submit
  GPUQueue.prototype.submit = function (...of) {
    submit.apply(this, of)
    state.sent++
    for (const { room, count, mode, names } of state.pending.splice(0)) room.read.mapAsync(1).then(() => {
      const times = Array.from(new BigInt64Array(room.read.getMappedRange(0, count * 8)), Number), ms = (a, b) => (times[b] - times[a]) / 1e6
      if (mode === state.mode) {
        if (mode === "whole") state.frames.push(ms(0, 1))
        else {
          const met = {}
          names.forEach((name, i) => {
            const turn = met[name] = (met[name] ?? 0) + 1, key = turn > 1 ? `${name} (${turn})` : name, sum = state.passes.get(key) ?? { ms: 0, times: 0, before: 0 }
            sum.ms += ms(i * 2, i * 2 + 1)
            if (i) sum.before += ms(i * 2 - 1, i * 2)
            sum.times++
            state.passes.set(key, sum)
          })
          state.stamped = (state.stamped ?? 0) + 1
        }
      }
      room.read.unmap()
      spare.push(room)
    }, () => {})
  }
}

const args = ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--enable-webgpu-developer-features", ...CAPPED ? [] : ["--disable-frame-rate-limit", "--disable-gpu-vsync"]]
const views = { near: { distance: 1.9 }, seated: { firstPerson: true }, above: { pitch: .9 } }
const browser = await chromium.launch({ channel: "chrome", args }), kept = {}
if (FOLDER) mkdirSync(FOLDER, { recursive: true })
const mean = list => list.reduce((sum, one) => sum + one, 0) / list.length, late = list => [...list].sort((a, b) => a - b)[Math.floor(list.length * .99)]
const say = (...what) => { if (!AGAINST) console.log(...what) }
async function profile(scene, url, kept) {
  const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } })
  await page.addInitScript(scene => localStorage.setItem("sonata", JSON.stringify({ scene, quality: "high" })), scene)
  page.on("pageerror", error => console.error(error.message))
  const said = new Set()
  page.on("console", message => { const text = message.text().slice(0, 600); if (message.type() === "error" && !said.has(text) && said.size < 5) console.error([...said.add(text)].at(-1)) })
  await page.route(/render\/worker\.ts|assets\/worker-/, async route => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `(${patch})();\n${await response.text()}` })
  })
  await page.goto(url, { waitUntil: "domcontentloaded" })
  await page.getByText("Play in window", { exact: true }).click({ timeout: 60000 })
  const worker = page.workers().find(one => /render\/worker\.ts|assets\/worker-/.test(one.url()))
  const set = what => worker.evaluate(what => Object.assign(self.profile, what), what), wait = ms => page.waitForTimeout(ms)
  await set({ view: views[VIEW] ?? {} })
  await worker.evaluate(() => self.onmessage({ data: { type: "measure", on: true } }))
  await wait(1500)
  while (await worker.evaluate(() => self.profile.helpers)) await wait(50)
  for (const music of ["silent", "playing", "awake"]) {
    if (music !== "silent") {
      // Runs the clock ahead, 6 seconds for hands that are well under way and 75 for a Scene that has woken.
      const seconds = music === "awake" ? 75 : 6, waking = music === "awake" && (!ONLY || "waking, turning".includes(ONLY))
      const from = await worker.evaluate(waking => { Object.assign(self.profile, { playing: true, skip: 50, ...waking ? { turning: true, frames: [], mode: "whole" } : {} }); return performance.now() }, waking)
      await worker.evaluate(([from, seconds]) => new Promise(done => { const look = () => performance.now() - from > seconds * 1000 ? done() : setTimeout(look, 10); look() }), [from, seconds])
      await set({ skip: 0 })
      if (waking) {
        // The dearest 20 frames in a row on the way, when the old light and the new are both there.
        const frames = await worker.evaluate(() => { self.profile.mode = "off"; return self.profile.frames }), runs = frames.map((_, i) => mean(frames.slice(i, i + 20))).slice(0, -20), worst = Math.max(...runs)
        kept[`${scene}: waking, turning`] = { gpu: worst, gpuLate: worst, cpu: 0 }
        say(`\n${scene}: waking, turning | GPU at most ${worst.toFixed(2)}, ${Math.round(runs.indexOf(worst) / frames.length * 100)}% of the way`)
      }
    }
    for (const turning of [false, true]) {
      const name = `${music}, ${turning ? "turning" : "parked"}`
      if (ONLY && !name.includes(ONLY)) continue
      await set({ turning })
      await wait(700)
      await worker.evaluate(() => Object.assign(self.profile, { cpu: [], frames: [], passes: new Map(), stamped: 0, mode: "whole" }))
      // One whole swing of the camera, because some directions cost more than others.
      const time = turning ? 2 * Math.PI / .0012 : 1300
      await wait(time)
      const { cpu, frames } = await worker.evaluate(() => ({ cpu: self.profile.cpu, frames: self.profile.frames }))
      const line = { fps: frames.length / time * 1000, gpu: mean(frames), gpuLate: late(frames), gpuLeast: [...frames].sort((a, b) => a - b).slice(0, Math.ceil(frames.length / 20)).at(-1), cpu: mean(cpu), cpuLate: late(cpu), passes: [] }
      if (PASSES !== "0") {
        await set({ mode: "off" }); await wait(60); await set({ mode: "passes", stamped: 0 })
        await wait(900)
        line.passes = await worker.evaluate(() => [...self.profile.passes].map(([name, { ms, times, before }]) => ({ name, ms: ms / self.profile.stamped, before: before / self.profile.stamped, often: times / self.profile.stamped })))
      }
      await set({ mode: "off" })
      if (WITHOUT) {
        const from = await worker.evaluate(() => { Object.assign(self.profile, { drawn: new Map(), counting: true }); return self.profile.sent })
        await wait(300)
        line.drawn = await worker.evaluate(from => { self.profile.counting = false; const many = self.profile.sent - from; return [...self.profile.drawn].map(([name, { draws, triangles }]) => ({ name, draws: Math.round(draws / many), triangles: Math.round(triangles / many) })) }, from)
        line.without = {}
        for (const some of WITHOUT.split(";")) {
          await set({ without: some.split(","), mode: "off" }); await wait(150)
          await worker.evaluate(() => Object.assign(self.profile, { frames: [], mode: "whole" })); await wait(700)
          line.without[some] = mean(await worker.evaluate(() => self.profile.frames))
        }
        await set({ without: [], mode: "off" })
      }
      if (turning) {
        // The camera eases to a stop, and then what stands still is drawn for keeping.
        await worker.evaluate(() => Object.assign(self.profile, { turning: false, frames: [], mode: "whole" })); await wait(1900)
        const after = await worker.evaluate(() => { self.profile.mode = "off"; return self.profile.frames }), top = after.indexOf(Math.max(...after)), rest = after.slice(top + 1)
        const settled = mean(rest.slice(-30)), until = rest.findLastIndex(ms => ms > settled * 1.5) + 1
        line.stopping = `${after[top].toFixed(2)}, then ${until ? `${until} frames at ${mean(rest.slice(0, until)).toFixed(2)}` : "nothing"}, then ${settled.toFixed(2)}`
      }
      kept[`${scene}: ${name}`] = line
      say(`\n${scene}: ${name} | GPU ${line.gpu.toFixed(2)} (fastest 5% ${line.gpuLeast.toFixed(2)}, slowest 1% ${line.gpuLate.toFixed(2)}) | CPU ${line.cpu.toFixed(2)} (${line.cpuLate.toFixed(2)}) | ${Math.round(line.fps)} fps`)
      if (line.stopping) say(`   once the camera stops: ${line.stopping}`)
      for (const { name, ms, before, often } of line.passes.sort((a, b) => b.ms - a.ms).filter(one => one.ms > .02 || one.before > .02)) say(`   ${ms.toFixed(3)}  ${name}${before > .02 ? `  after a wait of ${before.toFixed(3)}` : ""}${often < .98 ? `  in ${Math.round(often * 100)}% of frames` : ""}`)
      for (const { name, draws, triangles } of (line.drawn ?? []).sort((a, b) => b.triangles - a.triangles).filter(one => one.triangles > 500)) say(`   ${String(triangles).padStart(8)} triangles in ${draws} draws  ${name}`)
      for (const [some, gpu] of Object.entries(line.without ?? {})) say(`   ${gpu.toFixed(2)} without ${some}, so ${(line.gpu - gpu).toFixed(2)}`)
      if (FOLDER) await page.screenshot({ path: `${FOLDER}/${scene}-${name.replace(", ", "-")}.png` })
    }
  }
  await page.close()
}
try {
  for (const scene of scenes.length ? scenes : available) {
    if (!AGAINST) { await profile(scene, url, kept); continue }
    const runs = []
    for (const version of [AGAINST, url, url, AGAINST]) { const run = {}; await profile(scene, version, run); runs.push(run) }
    const shown = (a, b, key) => `${((a[key] + b[key]) / 2).toFixed(2)} (${a[key].toFixed(2)}, ${b[key].toFixed(2)})`.padEnd(22)
    console.log(`\n${scene.padEnd(20)}${["GPU other", "GPU this", "slowest 1% other", "slowest 1% this", "CPU other", "CPU this"].map(name => name.padEnd(22)).join("")}`)
    for (const name of Object.keys(runs[0])) {
      const [a, b, c, d] = runs.map(run => run[name])
      kept[name] = { other: [a, d], this: [b, c] }
      console.log(`${name.slice(scene.length + 2).padEnd(20)}${["gpu", "gpuLate", "cpu"].flatMap(key => [shown(a, d, key), shown(b, c, key)]).join("")}`)
    }
  }
} finally {
  await browser.close()
}
if (SAVE) writeFileSync(SAVE, JSON.stringify(kept, null, 1))
