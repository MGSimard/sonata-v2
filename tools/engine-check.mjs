// Looks for errors in the new engine where a picture alone won't show them: node tools/engine-check.mjs <folder> wake|change [port]
import { chromium } from "playwright-core"
const [folder, what, port = 5311] = process.argv.slice(2)
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }), said = new Set()
page.on("console", message => { if (["error", "warning"].includes(message.type())) said.add(message.text().slice(0, 1200)) })
page.on("pageerror", error => said.add("page: " + error.message))
const shot = name => page.screenshot({ path: `${folder}/${what}-${name}.png` })
const drag = async (dx, dy) => { await page.mouse.move(800, 250); await page.mouse.down(); await page.mouse.move(800 + dx, 250 + dy, { steps: 20 }); await page.mouse.up() }
try {
  await page.goto(`http://localhost:${port}/?engine`)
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
  } else {
    await page.setViewportSize({ width: 1100, height: 800 }); await page.waitForTimeout(700); await shot("resized")
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.getByRole("combobox", { name: "Scene" }).or(page.getByLabel("Scene")).first().click(); await page.getByText("Winter Clearing").first().click()
    await page.waitForTimeout(9000); await shot("winter")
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
