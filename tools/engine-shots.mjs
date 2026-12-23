// Takes the same pictures of any version that runs on a port, for comparing them: node tools/engine-shots.mjs <folder> [name] [port], with SCENE=winter for another Scene and GPU=none for a browser without WebGPU
import { chromium } from "playwright-core"
const [folder, which = "new", port = 5311] = process.argv.slice(2)
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), said = new Set()
const scene = process.env.SCENE ?? "horizon"
await page.addInitScript(scene => { if (!localStorage.getItem("sonata")) localStorage.setItem("sonata", JSON.stringify({ scene })) }, scene)
if (process.env.GPU === "none") await page.route(/render\/worker\.ts\?worker_file/, async route => {
  const response = await route.fetch()
  await route.fulfill({ response, body: `${await response.text()}\nObject.defineProperty(navigator, "gpu", { value: undefined })` })
})
let stop
const stopped = new Promise((_, reject) => { stop = reject })
stopped.catch(() => {})
page.on("console", message => {
  if (["error", "warning"].includes(message.type())) said.add(message.text().slice(0, 1500))
  if (message.text().includes("3D view stopped")) stop(new Error("The 3D view stopped"))
})
page.on("pageerror", error => said.add("page: " + error.message))
const shot = async name => { await page.waitForTimeout(900); await page.screenshot({ path: `${folder}/${name}-${which}.png` }) }
async function pictures() {
  await page.goto(`http://localhost:${port}/`)
  const play = page.getByRole("button", { name: /play|start|begin/i }).first()
  await play.waitFor({ timeout: 60000 })
  await page.waitForFunction(() => document.querySelector("canvas"), null, { timeout: 30000 })
  await play.click({ timeout: 60000 })
  await page.waitForTimeout(3000)
  await shot("opening")
  const drag = async (dx, dy) => { await page.mouse.move(960, 300); await page.mouse.down(); await page.mouse.move(960 + dx, 300 + dy, { steps: 12 }); await page.mouse.up() }
  await drag(-160, 60); await shot("turned")
  for (let i = 0; i < 6; i++) { await page.mouse.move(960, 300); await page.mouse.wheel(0, -200) }
  await shot("near")
  for (const key of ["t", "u", "o"]) await page.keyboard.down(key)
  await page.waitForTimeout(500); await page.screenshot({ path: `${folder}/playing-${which}.png` })
  for (const key of ["t", "u", "o"]) await page.keyboard.up(key)
  for (let i = 0; i < 8; i++) { await page.mouse.move(960, 300); await page.mouse.wheel(0, -240) }
  await shot("seated")
}
try { await Promise.race([pictures(), stopped]) } catch (error) { console.log("STOPPED", error.message.slice(0, 600)); await page.screenshot({ path: `${folder}/stopped-${which}.png` }) }
console.log(which, said.size ? [...said].join("\n---\n") : "no errors")
await browser.close()
