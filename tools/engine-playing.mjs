// Pictures of the Pianist playing, in today's app or in the new engine: node tools/engine-playing.mjs <folder> [engine|today] [close] [port], with SCENE=winter for another Scene
import { chromium } from "playwright-core"
const [folder, which = "engine", from = "", port = 5311] = process.argv.slice(2), close = from === "close"
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }), said = new Set()
const scene = process.env.SCENE ?? "horizon"
await page.addInitScript(scene => { if (!localStorage.getItem("sonata")) localStorage.setItem("sonata", JSON.stringify({ scene })) }, scene)
let stop
const stopped = new Promise((_, reject) => { stop = reject })
stopped.catch(() => {})
page.on("console", message => {
  const text = message.text()
  if (["error", "warning"].includes(message.type()) && !text.includes("AudioContext")) said.add(text.slice(0, 1500))
  if (text.includes("3D view stopped")) stop(new Error("The 3D view stopped"))
})
page.on("pageerror", error => said.add("page: " + error.message))
const shot = name => page.screenshot({ path: `${folder}/${close ? "close-" : ""}${name}-${which}.png` })
const down = async keys => { for (const key of keys) await page.keyboard.down(key) }, up = async keys => { for (const key of keys) await page.keyboard.up(key) }
const drag = async (dx, dy, during) => {
  await page.mouse.move(800, 250); await page.mouse.down(); await page.mouse.move(800 + dx, 250 + dy, { steps: 10 })
  if (during) await during()
  await page.mouse.up()
}
async function pictures() {
  await page.goto(`http://localhost:${port}/${which === "engine" ? "?engine" : ""}`)
  await page.getByRole("button", { name: /play|start|begin/i }).first().click({ timeout: 30000 })
  await page.waitForFunction(() => document.querySelector("canvas"), null, { timeout: 15000 })
  await page.waitForTimeout(1500)
  await drag(...(close ? [-60, 130] : [-260, 40]))
  for (let i = 0; i < (close ? 5 : 4); i++) await page.mouse.wheel(0, -200)
  await page.waitForTimeout(1200); await shot("idle")
  await down(["4", "8", "o", "s"]); await page.waitForTimeout(700); await shot("chord"); await up(["4", "8", "o", "s"])
  await down([" ", "1", "5", "z", "m"]); await page.waitForTimeout(700); await shot("wide")
  await drag(300, 0, () => shot("turning")); await page.waitForTimeout(700); await shot("behind"); await up([" ", "1", "5", "z", "m"])
  await page.waitForTimeout(6500); await shot("rested")
}
try { await Promise.race([pictures(), stopped]) } catch (error) { console.log("STOPPED", error.message.slice(0, 600)); await shot("stopped") }
console.log(which, said.size ? [...said].join("\n---\n") : "no errors")
await browser.close()
