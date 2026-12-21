// Fixed inspection views in the live room. Run with Vite at localhost:5173.
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "playwright-core"

const nook = ["nook", [-.42, 1.08, .13], [-1.54, .58, 1.64]]
const top = ["top", [-.35, 1.06, 1.055], [-.90, .55, 1.47]]
const views = {
  decor: [
    ["opening", [2.9124, 1.1005, -.2136], [0, .94, -.35]],
    ["seat", [-.78, 1.16, -.52], [-2.39, .83, .91]],
    ["entry", [4.04, 1.54, .75], [-.25, .85, -.31]],
    ["reverse", [-2.05, 1.58, .31], [3.12, 1.15, -.75]],
    ["door", [1.08, 1.32, -.71], [4.3, 1.23, -.55]],
    ["corner", [1.18, 1.37, 1.33], [3.68, 1.2, -2.42]],
    ["profile", [3.05, .44, .12], [4.26, .29, -.07]],
    ["console", [2.36, 1.38, .075], [4.28, 1.171, -1.45]],
    ["tea", [-1.53, .995, -.25], [-2.33, .533, .28]],
    ["cove", [1.52, 1.55, .18], [-2.06, 2.49, -.27]],
    ["bench", [0, 1.31, .55], [.731, 1.26, -.13]],
  ],
  lacquer: [
    ["rim", [2.09, .98, .27], [.61, .89, -.72]],
    ["lid", [2.44, 1.47, -.24], [-.23, 1.28, -.94]],
    ["low", [2.61, .61, 1.32], [.35, .89, -.78]],
    ["spine", [-2.16, 1.23, -.61], [-.69, 1.04, -1.03]],
    ["tail", [1.93, 1.21, -2.28], [.17, .95, -.99]],
    ...Array.from({ length: 9 }, (_, i) => {
      const yaw = 1.12 + .1 * i
      return ["orbit-" + i, [2.92 * Math.sin(yaw), 1.10, 2.92 * Math.cos(yaw) - .35], [0, .94, -.35]]
    }),
  ],
  timber: [
    ["cove", [1.55, 1.59, .08], [-1.81, 2.54, -1.22]],
    ["overhead", [.61, 1.04, 1.02], [-.49, 2.62, .14]],
    ["floor", [2.69, .65, 1.88], [-.24, .075, 1.18]],
    ["grain", [1.94, .43, 2.03], [1.13, 0, 1.52]],
    ["entry", [4.04, 1.54, .75], [-.25, .85, -.31]],
  ],
  nook: [
    ["seat", [-.44, 1.24, .39], [-1.945, 1.12, 1.71]],
    ["slats", [-.47, 1.52, 1.66], [-1.62, 1.43, 2.47]],
    ["finish", [-1.91, 1.44, 1.48], [-2.77, 1.52, 2.22]],
    ["across", [-.62, 1.63, -.36], [-2.11, 1.22, 1.53]],
    ["entry", [4.04, 1.54, .75], [-.25, .85, -.31]],
  ],
  rug: [
    ["edge", [1.92, .31, 1.53], [1.19, .012, .89]],
    ["bench", [1.77, .61, 1.66], [.21, .08, .36]],
    ["tail", [1.62, .74, -1.76], [.15, .055, -2.6]],
    ["entry", [4.04, 1.54, .75], [-.25, .85, -.31]],
  ],
  window: [
    ["nook", [2.02, 1.31, .44], [-.54, 1.26, 2.19]],
    ["pane", [.24, 1.46, 1.55], [-.4, 1.56, 2.53]],
    ["across", [-1.2, 1.23, .66], [-.14, 1.31, 2.5]],
    ["hem", [.71, .38, 1.43], [-.24, .32, 2.39]],
  ],
  folds: [
    ["drop", [1.3, 1.12, .84], [.13, 1.16, 2.37]],
    ["seam", [.57, .295, 1.81], [.26, .171, 2.4]],
    ["profile", [.05, 1.25, 1.99], [.05, 1.245, 2.46]],
    ["heading", [.86, 2.09, 1.56], [-.12, 2.45, 2.395]],
  ],
  door: [
    ["approach", [1.4, 1.43, -.83], [4.3, 1.085, .58]],
    ["handle", [3.52, 1.25, .774], [4.28, 1.03, 1.046]],
    ["room", [-1.42, 1.49, 1.12], [2.57, .91, -.39]],
    ["entry", [4.04, 1.54, .75], [-.25, .85, -.31]],
  ],
  "wall-study": [
    ["corner", [-.98, 1.28, -.38], [-2.39, 1.28, -2.89]],
    ["wide", [.09, 2.14, .92], [-1.62, 1.16, -2.47]],
    ["left", [-1.49, 1.31, -.98], [-2.81, 1.31, -2.37]],
    ["room", [.87, 1.54, 1.46], [-1.67, 1.29, -2.26]],
  ],
  // The record wall and the books in the corner. Bench views are seated, the rest third person.
  library: [
    ["opening", [2.9124, 1.1005, -.2136], [0, .94, -.35]],
    ["bench", [0, 1.31, .55], [0, 1.31 + Math.sin(-.7), .55 - Math.cos(-.7)]],
    ["bench-up", [0, 1.31, .55], [0, 1.31 + Math.sin(-.12), .55 - Math.cos(-.12)]],
    ["across", [.87, 1.54, 1.46], [-1.67, 1.29, -2.26]],
    ["elevation", [-.55, 1.25, -1.05], [-1.75, 1.1, -3.1]],
    ["wall", [.35, 1.45, .35], [.75, 1.2, -3.1]],
    ["run", [2.0, 1.75, 2.1], [.4, 1.2, -3.1]],
  ],
  "record-wall": [
    ["elevation", [3.15, 1.23, -1.56], [2.7, 1.25, -3.18]],
    ["oblique", [1.3, 1.25, -1.58], [3.4, 1.19, -3.13]],
    ["deck", [3.386, 1.018, -2.76], [3.052, .747, -3.286]],
    ["print", [3.2, 1.31, -2.66], [2.84, 1.237, -3.214]],
  ],
  banquette: [
    ["across", [-.65, 1.12, .04], [-2.03, .53, 1.66]],
    ["end", [-.4, .93, 1.86], [-1.36, .69, 2.1]],
    ["plan", [-1.96, 2.47, 1.3], [-2.07, 0, 1.36]],
  ],
  "lamp-table": [
    ["pair", [.50, .97, 1.18], [-.96, .61, 1.47]],
    ["shade", [-.38, 1.065, 1.50], [-.96, .993, 1.605]],
    top, nook,
    ["above", [-.4, 1.76, 1.24], [-.96, .98, 1.59]],
  ],
  headphones: [
    ["detail", [-.503, .779, 1.448], [-.847, .608, 1.384]],
    ["sleeve", [-.677, 1.012, 1.472], [-.866, .568, 1.38]],
    ["side", [-.382, .679, 1.34], [-.872, .621, 1.411]],
    ["joint", [-1.083, .606, 1.234], [-.886, .605, 1.369]],
    nook, top,
  ],
}
const asset = process.argv[2] ?? "banquette"
if (!Object.hasOwn(views, asset)) throw new Error(`Choose one of ${Object.keys(views).join(", ")}`)
const folder = process.argv[3] ?? `assets/after-hours/${asset}/room`
// An optional prefix for the file names.
const prefix = process.argv[4] ?? ""
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist"] })
try {
  const page = await browser.newPage()
  page.on("pageerror", error => console.error(error.message))
  page.on("console", message => {
    if (["error", "warning"].includes(message.type())) console.warn(message.text().slice(0, 1000))
  })
  await page.route("http://localhost:5173/seat-study", route => route.fulfill({
    contentType: "text/html",
    body: '<canvas width="1680" height="880"></canvas>',
  }))
  await page.goto("http://localhost:5173/seat-study")
  await page.evaluate(async () => {
    const { AfterHoursView } = await import("/src/graphics/after-hours.ts")
    const { buildScene } = await import("/src/graphics/scene.ts")
    const canvas = document.querySelector("canvas")
    const view = new AfterHoursView(canvas, buildScene("high", "after-hours"), "high")
    await view.ready
    view.resize(canvas.width, canvas.height)
    view.frame(0)
    window.shoot = (eye, target, seated) => {
      view.draw(0, 0, eye, target, seated ? null : 0)
      return canvas.toDataURL()
    }
  })
  for (const [name, eye, target] of views[asset]) {
    const seated = name.startsWith("bench") && (asset === "decor" || asset === "library")
    const url = await page.evaluate(([a, b, seated]) => window.shoot(a, b, seated), [eye, target, seated])
    writeFileSync(join(folder, prefix + name + ".png"), Buffer.from(url.split(",")[1], "base64"))
  }
} finally {
  await browser.close()
}
