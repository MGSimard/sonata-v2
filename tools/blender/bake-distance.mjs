// Vite serves the exact same Three.js modules as the studio. The atlas is
// resolved once in Chrome and saved as raw compressed RGBA without colour management.
import { chromium } from "playwright-core"
import { writeFile } from "node:fs/promises"

const browser = await chromium.launch({ channel:"chrome", args:["--enable-gpu","--ignore-gpu-blocklist"] })
try {
  const page = await browser.newPage()
  const url = "http://localhost:5173/tools/blender/atlas.html"
  await page.route(url,route => route.fulfill({contentType:"text/html",body:"<!doctype html>"}))
  page.on("console",m=>{ if(m.type()==="error") console.error(m.text()) })
  await page.goto(url)
  const bake = await page.evaluateHandle(async () => {
    const { createBake } = await import("./distance.ts")
    return createBake()
  })
  for (const mode of ["colour","normal"]) {
    const data = await bake.evaluate(async (render, pass) => {
      const pixels = render(pass)
      const compressed = new Blob([pixels]).stream().pipeThrough(new CompressionStream("deflate"))
      const blob = await new Response(compressed).blob()
      return new Promise((resolve,reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result.split(",")[1])
        reader.onerror = reject
        reader.readAsDataURL(blob)
      })
    },mode)
    const bytes = Buffer.from(data,"base64")
    console.log(mode,bytes.length)
    await writeFile(new URL(`../../assets/winter-clearing/trees/blender/Spruce-${mode}.bin`,import.meta.url),bytes)
  }
} finally { await browser.close() }
