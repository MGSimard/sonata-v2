// Run with Vite on localhost:5173. Chrome is uncapped to measure throughput.
// Headless audio latency includes the test output device and isn't a wired latency test.
import { chromium } from "playwright-core"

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
    await page.goto("http://localhost:5173", { waitUntil: "domcontentloaded" })
    await page.getByText("Play in window", { exact: true }).click({ timeout: 180000 })
    console.log(scene, "ready in", Math.round(performance.now() - start), "ms")
    const readout = page.locator(".readout")
    await readout.getByText("Frames", { exact: true }).waitFor()
    const chord = "qwertyuiopasdfghjklz"
    for (const phase of ["idle", "chord"]) {
      if (phase === "chord") {
        for (const key of chord) await page.keyboard.down(key)
        await readout.getByText(/20 voices/).waitFor({ timeout: 5000 })
      }
      await page.waitForTimeout(2500)
      for (let i = 0; i < 3; i++) {
        await page.waitForTimeout(1100)
        console.log(scene, phase, (await readout.innerText()).replaceAll("\n", " "))
      }
    }
    for (const key of chord) await page.keyboard.up(key)
    await page.close()
  }
} finally {
  await browser.close()
}
