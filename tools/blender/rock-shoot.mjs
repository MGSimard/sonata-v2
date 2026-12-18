// Saves the four rocks side by side. Args: out file.
import { createRequire } from "node:module"
import { resolve } from "node:path"
const { chromium } = createRequire(resolve("assets/infinite-horizon/any.js"))("playwright-core")
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] })
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
  page.on("console", m => { if (m.type() === "error" || m.type() === "warning") console.log(m.text().slice(0, 900)) })
  page.on("pageerror", e => console.log(e.message))
  await page.goto("http://localhost:5173/tools/blender/rock-study.html")
  await page.locator("body[data-ready]").waitFor({ timeout: 30000 })
  await page.screenshot({ path: process.argv[2] })
} finally { await browser.close() }
