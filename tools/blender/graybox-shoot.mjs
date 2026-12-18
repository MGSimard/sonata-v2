// Saves the storyboard as one picture. Args: out file.
import { createRequire } from "node:module"
import { resolve } from "node:path"
const { chromium } = createRequire(resolve("package.json"))("playwright-core")
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] })
try {
  const page = await browser.newPage({ viewport: { width: 2200, height: 1200 } })
  page.on("console", m => { if (m.type() === "error" || m.type() === "warning") console.log(m.text().slice(0, 600)) })
  page.on("pageerror", e => console.log(e.message))
  await page.goto("http://localhost:5173/tools/blender/graybox.html")
  await page.locator("body[data-ready]").waitFor({ timeout: 40000 })
  await page.screenshot({ path: process.argv[2], fullPage: true })
  // The live view opens from a frame, and a drag turns it.
  await page.locator("#valley .shot").first().click()
  await page.mouse.move(1100, 600); await page.mouse.down(); await page.mouse.move(1300, 620, { steps: 5 }); await page.mouse.up()
  await page.waitForTimeout(300)
  await page.screenshot({ path: process.argv[2].replace(".png", "-live.png") })
} finally { await browser.close() }
