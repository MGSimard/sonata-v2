import { firefox } from "playwright-core"
import { createServer } from "vite"

const server = process.argv[2] ? null : await createServer({ server: { host: "127.0.0.1" } })
await server?.listen()
const browser = await firefox.launch({ firefoxUserPrefs: { "webgl.force-enabled": true } })
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
  await page.goto(process.argv[2] ?? server.resolvedUrls.local[0])
  await page.getByText("Play in window", { exact: true }).click()
  const worker = page.workers()[0]
  await worker.evaluate(() => {
    self.routeShaders = 0
    self.frames = []
    const gl = WebGL2RenderingContext.prototype
    const source = gl.shaderSource
    gl.shaderSource = function (shader, text) {
      if (text.includes("uRoutes")) self.routeShaders++
      return source.call(this, shader, text)
    }
    addEventListener("message", ({ data }) => {
      if (data.type === "start") requestAnimationFrame(() => {
        self.frames.push(Math.round(performance.timeOrigin + performance.now() - data.time))
      })
    })
  })
  for (const key of "asdfghjklqwe") {
    await page.keyboard.press(key, { delay: 45 })
    await page.waitForTimeout(95)
  }
  await page.waitForTimeout(1500)
  const result = await worker.evaluate(() => ({ routeShaders: self.routeShaders, frames: self.frames }))
  console.log(result)
  if (result.frames.length !== 12 || result.routeShaders || Math.max(...result.frames) > 250) process.exitCode = 1
} finally {
  await browser.close()
  await server?.close()
}
