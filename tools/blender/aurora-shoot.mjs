// Saves moments of the awakening. Args: out folder, then view-second names such as open-50.
import { createRequire } from "node:module"
import { mkdirSync } from "node:fs"
import { resolve } from "node:path"
const [out, ...shots] = process.argv.slice(2)
const { chromium } = createRequire(resolve("package.json"))("playwright-core")
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] })
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on("console", m => { if (m.type() === "error" || m.type() === "warning") console.log(m.text().slice(0, 900)) })
  page.on("pageerror", e => console.log(e.message))
  await page.goto("http://localhost:5173/tools/blender/aurora.html" + (process.env.QUERY ?? ""))
  await page.locator("body[data-ready]").waitFor({ timeout: 60000 })
  await page.addStyleTag({ content: "nav { opacity: 0 }" })
  for (const name of shots) {
    const [view, at] = name.split("-")
    await page.evaluate(([view, at]) => {
      document.querySelector(`[data-view="${view}"]`).click()
      const slider = document.querySelector("#at")
      slider.value = at
      slider.dispatchEvent(new Event("input"))
    }, [view, at])
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${out}/${name}.png` })
  }
} finally { await browser.close() }
