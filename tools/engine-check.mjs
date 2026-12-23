// Looks for errors where a picture alone won't show them: node tools/engine-check.mjs <folder> wake|change|aurora|sunrise [name] [port]
// The aurora takes 75 seconds and the sunrise 55, because they only come to someone who plays for half a minute. GPU=none takes WebGPU away.
import { chromium } from "playwright-core"
const [folder, what, which = "new", port = 5311] = process.argv.slice(2)
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }), said = new Set()
page.on("console", message => { if (["error", "warning"].includes(message.type())) said.add(message.text().slice(0, 1200)) })
page.on("pageerror", error => said.add("page: " + error.message))
if (process.env.GPU === "none") await page.route(/render\/worker\.ts\?worker_file/, async route => {
  const response = await route.fetch()
  await route.fulfill({ response, body: `${await response.text()}\nObject.defineProperty(navigator, "gpu", { value: undefined })` })
})
const scene = { aurora: "winter", sunrise: "after-hours" }[what]
if (scene) await page.addInitScript(scene => { if (!localStorage.getItem("sonata")) localStorage.setItem("sonata", JSON.stringify({ scene })) }, scene)
const shot = name => page.screenshot({ path: `${folder}/${what}-${name}-${which}.png` })
const drag = async (dx, dy) => { await page.mouse.move(800, 250); await page.mouse.down(); await page.mouse.move(800 + dx, 250 + dy, { steps: 20 }); await page.mouse.up() }
const play = async (seconds, together = 1) => {
  const keys = "tyuiopasdfghjkl", until = Date.now() + seconds * 1000
  for (let i = 0; Date.now() < until; i++) {
    const now = Array.from({ length: together }, (_, k) => keys[(i * 4 + k * 2) % keys.length])
    await Promise.all(now.map(key => page.keyboard.down(key))); await page.waitForTimeout(110); await Promise.all(now.map(key => page.keyboard.up(key)))
  }
}
try {
  await page.goto(`http://localhost:${port}/`)
  await page.getByRole("button", { name: "Play in window" }).or(page.getByRole("button", { name: "Play" })).first().click({ timeout: 40000 })
  await page.waitForTimeout(1500)
  if (what === "wake") {
    const keys = "tyuiopasdfghjkl", until = Date.now() + 43000
    for (let i = 0; Date.now() < until; i++) {
      await page.keyboard.press(keys[i * 4 % keys.length], { delay: 90 })
      if (i === 60) await drag(-200, 40)
      if (i % 90 === 89) await shot(`${Math.round((43000 - until + Date.now()) / 1000)}s`)
    }
    await drag(120, 0); await shot("end")
  } else if (what === "aurora") {
    await play(32); await play(1, 3); await play(4); await shot("hush")
    await play(13); await shot("opening"); await play(14); await shot("full")
    await drag(-300, 60); await play(2); await shot("turned")
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -200)
    await play(2); await shot("near")
  } else if (what === "sunrise") {
    await play(31); await play(5); await shot("rising"); await play(6); await shot("morning")
    await drag(-240, 0); await play(1.5); await shot("turned"); await drag(-330, 20); await play(1.5); await shot("window")
    await drag(420, 60); for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -200)
    await play(1.5); await shot("near"); for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -200)
    await play(1.5); await shot("seated")
  } else {
    await page.setViewportSize({ width: 1100, height: 800 }); await page.waitForTimeout(700); await shot("resized")
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.getByRole("combobox", { name: "Scene" }).or(page.getByLabel("Scene")).first().click(); await page.getByText("Winter Clearing").first().click()
    await page.waitForTimeout(9000); await shot("winter")
    await page.getByLabel("Scene").first().click(); await page.getByText("After Hours").last().click()
    await page.waitForTimeout(8000); await shot("after-hours")
    await page.getByLabel("Scene").first().click(); await page.getByText("Infinite Horizon").last().click()
    await page.waitForTimeout(6000); await shot("back")
    for (const quality of ["Low", "Medium"]) {
      await page.keyboard.press("Escape"); await page.locator("header button, .top-bar button, button").last().focus()
      await page.getByRole("button", { name: /settings/i }).first().click()
      await page.getByText(quality, { exact: true }).first().click(); await page.waitForTimeout(500)
      await page.keyboard.press("Escape"); await page.waitForTimeout(5000); await shot(quality.toLowerCase())
    }
  }
} catch (error) { console.log("STOPPED", error.message.slice(0, 500)); await shot("stopped") }
console.log(what, [...said].filter(text => !text.includes("AudioContext was not allowed")).join("\n---\n") || "no errors")
await browser.close()
