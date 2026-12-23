// Print the original LP jacket with two of Sonata's typefaces, from the originals tools/prepare-fonts.py downloads. No network requests.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { chromium } from "playwright-core"

const dir = "assets/after-hours/headphones"
mkdirSync(dir, { recursive: true })
const fonts = ["newsreader", "figtree"].map(name =>
  [name, readFileSync(`assets/fonts/${name}.ttf`).toString("base64")])
const browser = await chromium.launch({ channel: "chrome" })
try {
  const page = await browser.newPage()
  const png = await page.evaluate(async fonts => {
    for (const [name, bytes] of fonts) {
      const face = new FontFace(name, `url(data:font/ttf;base64,${bytes})`)
      document.fonts.add(await face.load())
    }
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 1280
    const c = canvas.getContext("2d")
    let seed = 3303
    const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    function rect(ink, x, y, w, h) {
      c.fillStyle = ink
      c.fillRect(x, y, w, h)
    }
    function type(text, x, y, size, track, family = "figtree", ink = ivory) {
      c.font = size + "px " + family
      c.letterSpacing = track + "px"
      c.fillStyle = ink
      c.fillText(text, x, y)
    }
    const ivory = "#f2dfbd"
    const red = "#de5935"
    rect("#e3d1af", 0, 0, 1280, 1280)
    c.save()
    c.beginPath()
    c.rect(29, 29, 1222, 1222)
    c.clip()
    const sky = c.createLinearGradient(0, 10, 0, 785)
    sky.addColorStop(0, "#181e27")
    sky.addColorStop(.55, "#483237")
    sky.addColorStop(.84, "#a4573d")
    sky.addColorStop(1, "#da8959")
    rect(sky, 0, 0, 1280, 1280)
    // A woodcut moon setting behind a series of ridgelines.
    c.beginPath()
    c.arc(260, 503, 150, 0, 2 * Math.PI)
    c.fillStyle = red
    c.fill()
    for (let i = 0; i < 260; i++) {
      const y = 332 + rand()*370
      rect("#f6a26928", rand()*1250, y, 5+rand()*170, .4+rand()*1.4)
    }
    for (const [index, ink] of ["#8e4338", "#643439", "#382930", "#1c2028"].entries()) {
      c.fillStyle = ink
      c.beginPath()
      c.moveTo(-10, 825)
      for (let i = -2; i < 646; i++) {
        const q = index*2.5 + i/76
        const y = 556 + 50*index + Math.sin(q)*54 + Math.cos(2.3*q)*20 +
          Math.sin(q*7)*5 + 2*Math.sin(q*16) + rand()*5
        c.lineTo(i*2, y)
      }
      c.lineTo(1290, 825)
      c.fill()
    }
    rect("#14212a", 0, 773, 1280, 507)
    for (let i = 0; i < 2500; i++) {
      const y = 773 + rand()*536
      const x = 1300*rand()
      const length = 4 + 60*rand()*(y-520)/674
      const moon = Math.abs(x + length*.5 - 260) < 20 + rand()*150
      const ink = moon ? (rand() > .36 ? "#cc5635" : "#f5a668") : "#96a4aa"
      c.globalAlpha = moon ? .24 + .66*rand() : .03 + .18*rand()
      rect(ink, x, y, length, rand()*3.4)
    }
    c.globalAlpha = 1
    type("SONATA  RECORDS", 84, 105, 21, 5)
    type("STEREO    SNT  003", 951, 105, 18, 3)
    rect("#e9d3ad97", 84, 129, 1112, 1.7)
    type("Night Pieces", 76, 258, 132, -4, "newsreader")
    type("FOR SOLO PIANO", 86, 326, 19, 5)
    type("SIDE A   /   NOCTURNES", 81, 1190, 17, 3)
    type("SIDE B   /   PRELUDES", 932, 1190, 17, 3)
    c.restore()
    // Fine flecks of unprinted stock. Slightly lighter edges suggest a well-played sleeve.
    const image = c.getImageData(0, 0, 1280, 1280)
    for (let p = 0; p < image.data.length; p += 4) {
      const x = (p/4)%1280, y = Math.floor(p/5120)
      const rim = Math.min(x,y,1279-x,1279-y)
      const grain = (rand()+rand()-1)*18 + (rand() > .991 ? 31*rand() : 0) + (rim < 8 ? 12*rand() : 0)
      for (let k = p; k < p+3; k++) image.data[k] += grain
    }
    c.putImageData(image, 0, 0)
    return canvas.toDataURL()
  }, fonts)
  writeFileSync(dir + "/Night-Pieces.png", Buffer.from(png.split(",")[1], "base64"))
} finally {
  await browser.close()
}
