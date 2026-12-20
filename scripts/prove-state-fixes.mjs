// Run from the repository root with node scripts/prove-state-fixes.mjs
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { relative } from "node:path"
import { chromium } from "playwright-core"
import { createServer } from "vite"

const base = "111e085bff4ae1cf2908c8fb05cbd7486a6a6a95"
const changed = new Set(execFileSync("git", ["diff", "--name-only", base, "--", "src"], { encoding: "utf8" }).trim().split(/\r?\n/))
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
console.log("Chromium", browser.version())

async function run(original) {
  const label = original ? base : "working tree"
  console.log(label)
  // Serve original application modules straight from Git without changing the checkout.
  const server = await createServer({
    server: { host: "127.0.0.1", port: 0 },
    plugins: [{
      name: "state-regression-probes",
      enforce: "pre",
      load(id) {
        const file = relative(process.cwd(), id).replaceAll("\\", "/")
        if (original && changed.has(file)) {
          return execFileSync("git", ["show", base + ":" + file], { encoding: "utf8" })
        }
      },
      transform(code, id) {
        if (id.endsWith("/src/main.tsx")) return code.replace("const sonata =", "const sonata = window.app =")
        if (id.endsWith("/src/sonata.ts")) return code.replace("const ambience = audio.ambience()", "const ambience = window.mix = audio.ambience()")
        if (id.endsWith("/src/audio/ambience.ts")) return code.replace("  start() {", `
          get probe() { return { night: this.#night, air: this.#air.gain.gain } }
          start() {`)
      },
    }],
  })
  const page = await browser.newPage({ deviceScaleFactor: 0.5, viewport: { width: 680, height: 540 } })
  page.setDefaultTimeout(45000)
  const errors = []
  page.on("pageerror", error => errors.push(error.message))
  page.on("console", msg => { if (msg.type() === "error") console.error(msg.text().slice(0, 300)) })
  const results = {}
  try {
    await server.listen()
    await page.addInitScript(() => {
      localStorage.setItem("sonata", JSON.stringify({ quality: "medium", volume: 0 }))
      // Observe actual gain targets without altering Web Audio automation.
      const target = AudioParam.prototype.setTargetAtTime
      AudioParam.prototype.setTargetAtTime = function (...args) {
        if (this === window.mix?.probe.air) window.airTarget = args[0]
        return target.apply(this, args)
      }
    })
    await page.goto(server.resolvedUrls.local[0], { waitUntil: "domcontentloaded" })
    const ready = async () => {
      await page.waitForFunction(() => window.app && !app.sceneLoading(), undefined, { timeout: 90000 })
      assert.equal(await page.evaluate(() => app.sceneFailed()), false, "3D scene failed")
    }
    await ready()
    console.log("Scene ready")
    await page.getByText("Play in window", { exact: true }).click()
    const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    // Compress 40 seconds of playing into timestamped input. The actual worker
    // detects the passage, draws the fuse and sends wake. Wait for a new worker.
    const sample = () => page.evaluate(() => {
      mix.update()
      return { night: mix.probe.night, gain: window.airTarget }
    })
    await page.waitForTimeout(2600)
    const day = await sample()
    assert.equal(day.night, false)
    await page.evaluate(() => {
      const now = performance.now()
      for (let i = 40; i >= 0; i--) {
        app.press("phrase", 60, now - i * 1000)
        app.release("phrase", now - i * 1000 + 20)
      }
    })
    await page.waitForFunction(() => mix.probe.night, undefined, { timeout: 45000 })
    await page.waitForTimeout(2600)
    const night = await sample()
    assert.equal(night.night, true)
    console.log("Night reached", night)
    const oldCanvas = await page.locator(".scene canvas").elementHandle()
    await page.evaluate(() => app.change({ quality: "low" }))
    await ready()
    assert.equal(await oldCanvas.evaluate(canvas => canvas.isConnected), false)
    const after = await sample()
    results.night = after.night
    results.gainRatio = +(after.gain / day.gain).toFixed(3)
    console.log("Air gain targets", { day, night, after })
    const keys = () => page.locator(".key[data-pressed], rect[data-pressed]").count()
    const toggle = page.getByRole("button", { name: "Overlay piano", exact: true })
    await page.keyboard.down("a")
    await frame()
    assert.equal(await keys(), 2)
    await toggle.click()
    await page.waitForSelector(".overlay", { state: "detached" })
    await toggle.click()
    await page.waitForSelector(".overlay")
    await frame()
    results.litKeys = await keys()
    await page.keyboard.up("a")
    assert.equal(await keys(), 0)
    console.log("Lit keys after remount", results.litKeys)

    // Hold the first Bright request until the player cancels it.
    await page.evaluate(() => {
      const fetch = window.fetch
      window.fetch = (url, options) => {
        if (!String(url).includes("/samples/bright-1/")) return fetch(url, options)
        window.fetch = fetch
        window.blocked = options.signal
        return new Promise((_, reject) => options.signal.addEventListener("abort", () => reject(options.signal.reason)))
      }
    })
    const choose = async name => {
      await page.locator(".edge-menu .soundfont").click()
      await page.locator(".soundfont-menu [role=menuitemradio]").filter({ hasText: name }).first().click()
      console.log("Selected", name)
    }
    await choose("Bright")
    await page.waitForFunction(() => !!window.blocked)
    const state = () => page.locator(".edge-menu").getAttribute("data-state")
    assert.equal(await state(), "loading")
    await choose("Grand")
    await frame()
    results.cancel = await state()
    assert.equal(await page.evaluate(() => window.blocked.aborted), true)
    assert.equal(await page.evaluate(() => app.settings().soundfont), "grand")
    console.log("After cancelling Bright", results.cancel)
    await choose("Bright")
    await page.waitForFunction(() => app.settings().soundfont === "bright")
    await frame()
    assert.equal(await state(), "filled")

    // Delay clipboard completion until a different Sheet is on screen.
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: {
      writeText() {
        window.write = Promise.withResolvers()
        return write.promise
      },
    } }))
    await page.getByRole("button", { name: "Sheets", exact: true }).click()
    const rows = page.locator(".sheet-rows li button")
    await rows.first().click()
    const title = page.locator(".sheet-title")
    const first = await title.textContent()
    await page.locator(".sheet-copy").click()
    await page.locator(".sheet-back").click()
    await rows.nth(1).click()
    assert.notEqual(await title.textContent(), first)
    await page.evaluate(() => window.write.reject(new Error("delayed denial")))
    await frame()
    results.clipboard = await page.locator(".sheet-message").textContent()
    console.log("Second Sheet message", JSON.stringify(results.clipboard))
    await page.locator(".sheet-copy").click()
    await page.evaluate(() => window.write.resolve())
    await page.waitForSelector(".sheet-copy[data-copied]", { state: "attached" })
    await page.getByRole("button", { name: "Close Sheets" }).click()

    assert.deepEqual(errors, [])
    return results
  } catch (error) {
    console.error(error, await page.locator("body").innerText({timeout:1000}).catch(() => ""))
    throw error
  } finally {
    await page.close()
    await server.close()
  }
}

try {
  const before = await run(true)
  const after = await run(false)
  console.log(JSON.stringify({ before, after }, null, 2))
  assert.match(before.clipboard, /clipboard/)
  assert.deepEqual(before, { litKeys: 0, cancel: "filled", clipboard: before.clipboard, night: true, gainRatio: 1.5 })
  assert.deepEqual(after, { litKeys: 2, cancel: null, clipboard: "", night: false, gainRatio: 1 })
} finally {
  await browser.close()
}
