// Photographs the sakura for the piano and the player to mirror. Run it again whenever the tree changes:
// start the dev server, then run node tools/prepare-grove.mjs from the repository root.
// Needs Chrome, and playwright-core from npm install --no-save playwright-core.
import { mkdirSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { resolve } from "node:path"

// Also finds the copy kept beside the source art.
const { chromium } = createRequire(resolve("assets/infinite-horizon/any.js"))("playwright-core")
const output = "public/grove"
mkdirSync(output, { recursive: true })

const browser = await chromium.launch({ channel: "chrome" })
try {
  const page = await browser.newPage()
  page.on("console", message => { if (message.type() === "error") console.error(message.text()) })
  await page.goto("http://localhost:5173/credits")
  const faces = await page.evaluate(async () => (await import("/tools/photograph-grove.ts")).photographGrove())
  for (const [i, name] of ["px", "nx", "py", "ny", "pz", "nz"].entries()) {
    const image = Buffer.from(faces[i].split(",")[1], "base64")
    writeFileSync(`${output}/${name}.webp`, image)
    console.log(name, image.length)
  }
} finally {
  await browser.close()
}
