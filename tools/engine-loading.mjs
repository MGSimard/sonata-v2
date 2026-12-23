// Times loading and changing Scenes on a production build: node tools/engine-loading.mjs <port>, a preview server running there. Milliseconds from asking for the Scene to its first picture, and how long the page was stuck meanwhile.
import { chromium } from "playwright-core"
const [port = 5312] = process.argv.slice(2)
const names = { horizon: "Infinite Horizon", winter: "Winter Clearing", "after-hours": "After Hours" }
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] })
async function visit(scene, change) {
  const context = await browser.newContext({ viewport: { width: 2560, height: 1440 } }), page = await context.newPage()
  page.on("console", message => { if (message.type() === "error" || message.text().includes("stopped")) console.log("  !", message.text().slice(0, 300)) })
  await page.addInitScript(scene => {
    if (!localStorage.getItem("sonata")) localStorage.setItem("sonata", JSON.stringify({ scene }))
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
  let line = `${scene.padEnd(12)} load ${first.ready} (device ${first.context}), page stuck ${first.longest}`
  if (change) {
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
  await context.close()
}
await visit("horizon", ["winter", "after-hours", "horizon", "winter"])
await visit("winter")
await visit("after-hours")
await browser.close()
