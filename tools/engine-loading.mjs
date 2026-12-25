// Times loading and changing Scenes on a production build: node tools/engine-loading.mjs <port>, a preview server running there. Milliseconds from asking for the Scene to its first picture, and how long the page was stuck meanwhile.
// A browser keeps the shaders it has compiled, so a first visit and a return are timed apart, each Scene in a profile of its own.
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { chromium } from "playwright-core"
const [port = 5312] = process.argv.slice(2)
const names = { horizon: "Infinite Horizon", winter: "Winter Clearing", "after-hours": "After Hours", print: "Answering Hills" }
async function visit(scene, profile, change) {
  const context = await chromium.launchPersistentContext(profile, { channel: "chrome", viewport: { width: 2560, height: 1440 }, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] }), page = await context.newPage()
  page.on("console", message => { if (message.type() === "error" || message.text().includes("stopped")) console.log("  !", message.text().slice(0, 300)) })
  await page.addInitScript(scene => {
    localStorage.setItem("sonata", JSON.stringify({ scene }))
    const log = window.log = { asked: 0, ready: [], context: [], stuck: [] }
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message, ...rest) {
      if (message?.type === "init" || message?.type === "scene") {
        log.asked = performance.now()
        if (!this.heard) this.heard = (this.addEventListener("message", ({ data }) => { if (data.type === "ready" || data.type === "context") log[data.type].push(Math.round(performance.now() - log.asked)) }), true)
      }
      return post.call(this, message, ...rest)
    }
    let last = performance.now()
    const tick = () => { const now = performance.now(); log.stuck.push(now - last); last = now; requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  }, scene)
  await page.goto(`http://localhost:${port}/`)
  const ready = count => page.waitForFunction(count => window.log.ready.length >= count, count, { timeout: 60000 })
  await ready(1)
  const read = () => page.evaluate(() => { const { ready, context, stuck } = window.log, longest = Math.round(Math.max(...stuck)); window.log.stuck = []; return { ready: ready.at(-1), context: context.at(-1), longest } })
  const first = await read()
  let line = `${scene.padEnd(12)} ${change ? "first visit" : "return"} load ${first.ready} (device ${first.context}), page stuck ${first.longest}`
  if (change?.length) {
    await page.getByRole("button", { name: /play/i }).first().click({ timeout: 60000 })
    await page.waitForTimeout(1200)
    let count = 1
    for (const next of change) {
      await page.evaluate(() => { window.log.stuck = [] })
      await page.getByLabel("Scene").first().click(); await page.getByText(names[next]).last().click()
      await ready(++count)
      const { ready: took, longest } = await read()
      line += `\n   to ${next.padEnd(12)} ${took}, page stuck ${longest}`
      await page.waitForTimeout(600)
    }
  }
  console.log(line)
  // The browser saves its shaders a few seconds later.
  if (change) await page.waitForTimeout(5000)
  await context.close()
}
for (const [scene, ...change] of [["horizon", "winter", "after-hours", "horizon", "winter"], ["winter"], ["after-hours"], ["print", "horizon", "print"]]) {
  const profile = mkdtempSync(join(tmpdir(), "sonata-"))
  await visit(scene, profile, change)
  await visit(scene, profile)
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
