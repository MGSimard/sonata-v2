// How long a Scene takes from being asked for to its first picture, with nothing compiled before: AGAINST=<url> URL=<url> node tools/load-scenes.mjs <scene...>. Both are finished builds.
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { chromium } from "playwright-core"
const { AGAINST, URL: url } = process.env, scenes = process.argv.slice(2), rounds = 5
const patch = `;{ const make = GPUDevice.prototype.createRenderPipelineAsync, show = GPUCanvasContext.prototype.getCurrentTexture; self.load = { pipes: 0 };
GPUDevice.prototype.createRenderPipelineAsync = function (what) { self.load.pipes++; return make.call(this, what) };
addEventListener("message", ({ data }) => { if (data.type === "scene") self.load.from ??= performance.now() });
GPUCanvasContext.prototype.getCurrentTexture = function () { self.load.to ??= performance.now(); return show.call(this) } };\n`
async function one(at, scene) {
  const folder = mkdtempSync(join(tmpdir(), "sonata-load-")), browser = await chromium.launchPersistentContext(folder, { channel: "chrome", viewport: { width: 1920, height: 1080 }, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] })
  try {
    const page = await browser.newPage()
    await page.addInitScript(scene => localStorage.setItem("sonata", JSON.stringify({ scene, quality: "high" })), scene)
    await page.route(/assets\/worker-/, async route => { const response = await route.fetch(); await route.fulfill({ response, body: patch + await response.text() }) })
    await page.goto(at, { waitUntil: "domcontentloaded" })
    for (;;) {
      const worker = page.workers().find(one => /assets\/worker-/.test(one.url())), load = await worker?.evaluate(() => self.load).catch(() => undefined)
      if (load?.to && load.from) return { ms: load.to - load.from, pipes: load.pipes }
      await page.waitForTimeout(50)
    }
  } finally { await browser.close(); rmSync(folder, { recursive: true, force: true }) }
}
const middle = all => all.sort((a, b) => a - b)[all.length >> 1]
for (const scene of scenes) {
  const got = [[], []]; let pipes = []
  for (let i = 0; i < rounds; i++) for (const k of i % 2 ? [1, 0] : [0, 1]) { const { ms, pipes: many } = await one([AGAINST, url][k], scene); got[k].push(Math.round(ms)); pipes[k] = many }
  got.forEach((all, k) => console.log(scene, ["other", "this "][k], "pipelines", pipes[k], "ms", all.join(" "), "middle", middle([...all])))
}
