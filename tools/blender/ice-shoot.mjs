// Saves views of the ice and the rocks. Args: out folder, then shore-view names.
import { createRequire } from "node:module"
import { mkdirSync } from "node:fs"
import { resolve } from "node:path"

const [out, ...names] = process.argv.slice(2)
const shots = names.length ? names : ["ring-open", "ring-low", "ring-above", "ring-near", "channel-open", "channel-above"]
const { chromium } = createRequire(resolve("assets/infinite-horizon/any.js"))("playwright-core")
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] })
// One page per shore: the forest loads once, then only the camera moves.
const work = async ice => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on("console", m => { if (m.type() === "error" || m.type() === "warning") console.log(ice, m.text().slice(0, 900)) })
  page.on("pageerror", e => console.log(ice, e.message))
  await page.goto(`http://localhost:5173/tools/blender/ice.html?ice=${ice}`)
  await page.locator("body[data-ready]").waitFor({ timeout: 40000 })
  await page.locator("nav").evaluate(nav => { nav.style.opacity = "0" })
  for (const name of shots.filter(name => name.startsWith(ice + "-"))) {
    await page.locator(`[data-view="${name.split("-")[1]}"]`).evaluate(button => button.click())
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${out}/${name}.png` })
  }
}
try { await Promise.all([...new Set(shots.map(name => name.split("-")[0]))].map(work)) } finally { await browser.close() }
