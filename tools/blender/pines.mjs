// A sepia landscape for the jacket propped above the turntable.
import { mkdirSync, writeFileSync } from "node:fs"
import { chromium } from "playwright-core"

const browser = await chromium.launch({ channel: "chrome" })
try {
  const page = await browser.newPage()
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 768
    const c = canvas.getContext("2d")
    let seed = 173
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const sky = c.createLinearGradient(0, 0, 0, 705)
    sky.addColorStop(0, "#897366")
    sky.addColorStop(.56, "#e3d2b9")
    sky.addColorStop(.71, "#f3dfbf")
    sky.addColorStop(1, "#988268")
    c.fillStyle = sky
    c.fillRect(0, 0, 768, 768)
    function stroke(x, y, tx, ty, colour, width) {
      c.strokeStyle = colour
      c.lineWidth = width
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(tx, ty)
      c.stroke()
    }
    // Thin horizontal strokes break up the reflection of the far shore.
    for (let i = 0; i < 1800; i++) {
      const x = random() * 768, y = 525 + random() * 215
      stroke(x, y, x + random()*98, y, random() < .55 ? "#63453229" : "#fff8d739", random()*3)
    }
    for (const [base, height, phase, ink] of [[518,92,3,"#9883756b"], [522,55,.8,"#887568a6"], [539,30,1.7,"#645444"]]) {
      let jitter = 0
      for (let x = 0; x < 768; x++) {
        jitter = .94*jitter + (random()-.5)*3
        const high = base - height*(.53+.23*Math.sin(.012*x+phase)+.32*Math.cos(.021*x+phase))
        stroke(x, high+jitter - random() * 8, x, base + random()*3, ink, 1.7)
      }
    }
    function branch(x, y, angle, length, radius, forks) {
      const pieces = 8
      for (let i = 0; i < pieces; i++) {
        const a = angle + (random()-.5)*.34
        const tx = x + Math.cos(a)*length/pieces, ty = y + Math.sin(a)*length/pieces
        stroke(x, y, tx, ty, forks > 1 ? "#35271f" : "#35271fbd", radius*(1 - i/pieces) + .8)
        if (forks > 0) {
          for (const side of [-1, 1]) {
            const turn = (.21 + random()*.76)*side
            branch(tx, ty, a + turn, length*(.14+random()*.32)*(1-i*.063), radius*.42, forks-1)
          }
        }
        x = tx
        y = ty
      }
    }
    c.lineCap = "round"
    for (let i = 0; i < 100; i++) {
      const x = random()*298-35
      stroke(x, 557, x+random()*5, 538 - random()**2*32 - 19*Math.cos(x/63), "#4031289d", 3.2)
    }
    for (let x = 0; x < 768; x++) {
      const y = 602 + 26*Math.cos(x*.008) + 9*Math.sin(x*.022)
      stroke(x, y-random()*6, x, 768, "#47362b", 2)
      stroke(x, y+random()*10, x+4, y-3-random()**3*18, "#392b22", 1)
    }
    for (let i = 0; i < 72; i++) {
      const t = i/72, x = 486+8*t+4*Math.sin(t*5), y = 202+419*t
      stroke(x, y-7, x, y+7, "#33251f", 1+16*t)
      if (i > 58) continue
      const side = i%2 ? 1 : -1
      const angle = -Math.PI/2 + side*(.27+.87*t+random()*.45)
      branch(x, y, angle, (28+165*Math.sin(t*2.74))*(.5+.52*random()), 1+t*4, 2)
    }
    // Faded silver print, with an unprinted paper margin.
    const pixels = c.getImageData(0, 0, 768, 768)
    for (let y = 0; y < 768; y++) for (let x = 0; x < 768; x++) {
      const edge = Math.min(x, y, 767-x, 767-y)
      const grain = (random()+random()-1)*35 - .00018*((x-389)**2+(y-406)**2)
      for (let j = 0; j < 3; j++) {
        const p = (y*768+x)*4+j
        pixels.data[p] = edge < 14 ? [231,215,184][j]+grain*.21 : pixels.data[p]+grain
      }
    }
    c.putImageData(pixels, 0, 0)
    return canvas.toDataURL("image/webp", .9)
  })
  mkdirSync("public/after-hours", { recursive: true })
  writeFileSync("public/after-hours/pines.webp", Buffer.from(image.split(",")[1], "base64"))
} finally {
  await browser.close()
}
