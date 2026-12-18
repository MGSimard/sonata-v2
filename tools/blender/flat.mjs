import { chromium } from "playwright-core"
import { mkdir, writeFile } from "node:fs/promises"

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] })
try {
  const page = await browser.newPage()
  page.on("pageerror", e => console.error(e.message))
  page.on("console", m => { if(m.type() === "error") console.error(m.text().slice(0, 700)) })
  await page.goto("http://localhost:5173/tools/blender/flat.html")
  await page.waitForSelector("body[data-ready]")
  for (const name of ["code","blender"]) {
    const url = await page.locator("#"+name).getAttribute("src")
    await mkdir(new URL(`../../assets/winter-clearing/trees/blender/${name}/`, import.meta.url), { recursive: true })
    await writeFile(new URL(`../../assets/winter-clearing/trees/blender/${name}/flat.png`, import.meta.url), Buffer.from(url.split(",")[1],"base64"))
  }
} finally {
  await browser.close()
}
