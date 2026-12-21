// Run with Vite on localhost:5173, or set SONATA_URL to measure a preview of the build. Chrome is uncapped to
// measure throughput. Phases: at rest, orbiting, 20 held keys, and the same keys held for 45 s so sustained
// playing changes the Scene. The readout names the canvas size, which drops when frames are slow.
// Headless audio latency includes the test output device and isn't a wired latency test.
import { chromium } from "playwright-core"

const url = process.env.SONATA_URL ?? "http://localhost:5173"
const scenes = process.argv.slice(2)
const available = ["horizon", "winter", "after-hours"]
if (scenes.some(scene => !available.includes(scene))) throw Error("Choose horizon, winter or after-hours")
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--disable-frame-rate-limit", "--disable-gpu-vsync", "--mute-audio"],
})
try {
  for (const scene of scenes.length ? scenes : available) {
    const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } })
    await page.addInitScript(scene => {
      localStorage.setItem("sonata", JSON.stringify({ scene, readout: true, quality: "high" }))
    }, scene)
    page.on("pageerror", error => console.error(error.message))
    page.on("console", message => {
      if (message.type() === "error") console.error(message.text().slice(0, 300))
    })
    const start = performance.now()
    await page.goto(url, { waitUntil: "domcontentloaded" })
    await page.getByText("Play in window", { exact: true }).click({ timeout: 180000 })
    console.log(scene, "ready in", Math.round(performance.now() - start), "ms")
    const readout = page.locator(".readout")
    await readout.getByText("Frames", { exact: true }).waitFor()
    const chord = "qwertyuiopasdfghjklz"
    const report = async phase => console.log(scene, phase, (await readout.innerText()).replaceAll("\n", " "))
    let held = 0
    for (const phase of ["idle", "orbit", "chord", "sustained"]) {
      if (phase === "orbit") {
        // Swing the camera back and forth so nothing can be reused between frames.
        await page.mouse.move(1280, 600)
        await page.mouse.down()
        let x = 1280, step = 6
        const until = Date.now() + 8000
        let next = Date.now() + 3500
        while (Date.now() < until) {
          x += step
          if (x > 1500 || x < 1060) step = -step
          await page.mouse.move(x, 600)
          if (Date.now() > next) {
            await report(phase)
            next += 1500
          }
        }
        await page.mouse.up()
        continue
      }
      if (phase === "chord") {
        for (const key of chord) await page.keyboard.down(key)
        held = Date.now()
        await readout.getByText(/20 voices/).waitFor({ timeout: 5000 })
      }
      await page.waitForTimeout(phase === "sustained" ? Math.max(0, held + 45000 - Date.now()) : 2500)
      for (let i = 0; i < 3; i++) {
        await page.waitForTimeout(1100)
        await report(phase)
      }
    }
    for (const key of chord) await page.keyboard.up(key)
    await page.close()
  }
} finally {
  await browser.close()
}
