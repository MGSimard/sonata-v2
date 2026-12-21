// Original wool pattern for After Hours. Draw in millimetres, then lay the design
// onto rows of slightly uneven knots. No photographs or fonts are required.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { chromium } from "playwright-core"

const dir = "assets/after-hours/rug"
mkdirSync(dir, { recursive: true })
const plan = JSON.parse(readFileSync("src/graphics/rug.json", "utf8"))
const browser = await chromium.launch({ channel: "chrome" })
try {
  const page = await browser.newPage()
  const jpg = await page.evaluate(({ width, depth }) => {
    const canvas = document.createElement("canvas")
    const w = canvas.width = Math.round(width * 1000), h = canvas.height = Math.round(depth * 1000)
    const c = canvas.getContext("2d", { willReadFrequently: true })
    const red = "#833b2a", rust = "#a05436", night = "#282432", blue = "#45515a"
    const bark = "#462c24", ochre = "#b28052", flax = "#d2ae7c", moss = "#807455", wine = "#622a28"
    const tau = Math.PI * 2
    c.lineCap = c.lineJoin = "round"
    function at(x, y, angle, draw) {
      c.save()
      c.translate(x, y)
      c.rotate(angle)
      draw()
      c.restore()
    }
    function shape(path, fill, line = night, weight = 3) {
      const p = new Path2D(path)
      if (fill) {
        c.fillStyle = fill
        c.fill(p)
      }
      if (line) {
        c.strokeStyle = line
        c.lineWidth = weight
        c.stroke(p)
      }
    }
    function dot(x, y, r, dye) {
      c.fillStyle = dye
      c.beginPath()
      c.arc(x, y, r, 0, tau)
      c.fill()
    }
    function flower(x, y, radius, petals, dye, heart) {
      at(x, y, 0, () => {
        c.scale(radius/32, radius/32)
        for (let i = 0; i < petals; i++) at(0, 0, i*tau/petals, () => {
          shape("M-4 0 L-10 -19 -7 -26 0 -32 7 -26 10 -19 4 0Z", dye, bark, 2.6)
          dot(0, -21, 3.4, heart)
        })
        dot(0, 0, 15, night)
        dot(0, 0, 11, heart)
        dot(0, 0, 5, dye)
      })
    }
    function leaf(dye) {
      shape("M-47 5 Q-16 -31 30 -12 L49 -18 38 -3 44 1 21 5 25 10 3 7 6 14 -15 6 -14 12 -30 5Z", dye)
      shape("M-40 3 Q-15 -10 29 -6", null, flax, 3)
    }

    // A lattice of blossoms alternates with curved leaves and small palmettes.
    function spray(i, j) {
      const odd = (Math.abs(i+j)%2) === 1
      for (let n = 0; n < 4; n++) at(0, 0, n*tau/4, () => {
        shape("M0 -132 Q-9 -98 0 -76 L-20 -62 -14 -44 0 -25 14 -44 20 -62 0 -76", null, bark, 8)
        shape("M0 -132 Q-9 -98 0 -76 L-20 -62 -14 -44 0 -25 14 -44 20 -62 0 -76", null, ochre, 3)
        shape("M0 -68 L-9 -56 0 -42 9 -56Z", blue, night)
        dot(0, -56, 3, flax)
        at(0, -99, 0, () => leaf(n%2 ? blue : moss))
        shape("M0 -124 Q52 -68 117 0", null, night, 6)
        shape("M0 -124 Q52 -68 117 0", null, ochre, 2)
        flower(53, -58, 22, 6, odd ? rust : ochre, blue)
        at(91, -92, -.82, () => {
          shape("M0 31 Q-28 9 -17 -15 L-7 -14 0 -32 7 -14 17 -15 Q28 9 0 31Z", night, bark)
          shape("M0 15 Q-15 5 -10 -6 L0 -15 10 -6 Q15 5 0 15Z", rust, ochre)
          dot(0, 0, 4, flax)
        })
        dot(28, -31, 4, flax)
      })
      flower(0, 0, 40, 8, odd ? blue : night, odd ? flax : rust)
    }
    c.fillStyle = red
    c.fillRect(0, 0, w, h)
    const inset = 320
    const nx = 9, ny = 12
    const dx = (w-2*inset)/nx, dy = (h-2*inset)/ny
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = inset + i*dx, y = inset + j*dy
        at(x, y, 0, () => {
          c.scale(dx/264, dy/264)
          spray(i, j)
        })
        flower(x+dx/2, y+dy/2, 42, 8, (i+j)%2 ? rust : ochre, night)
        flower(x+dx/2, y, 16, 5, moss, ochre)
        flower(x, y+dy/2, 16, 5, blue, flax)
      }
    }

    // Small indigo corners leave most of the patterned field visible under the piano.
    for (const x of [inset,w-inset]) for (const y of [inset,h-inset]) {
      at(x, y, 0, () => {
        c.scale(x === inset ? 1 : -1, y === inset ? 1 : -1)
        shape("M-5 -5 H341 L-5 341Z", night, ochre, 14)
        shape("M0 336 L336 0", null, wine, 6)
        for (let k = 0; k < 13; k++) dot(k*26, 336-k*26, 4, flax)
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3-i; j++) {
          flower(54+95*i, 54+95*j, 33, 8, i+j === 1 ? blue : red, ochre)
          at(98+95*i, 98+95*j, -tau/8, () => leaf(moss))
        }
      })
    }
    // Four mitred borders. The stems turn through flowers at the corners.
    function band(length, count) {
      c.save()
      c.clip(new Path2D("M0 0H"+length+"L"+(length-inset)+" "+inset+"H"+inset+"Z"))
      for (const [a,b,dye] of [[0,320,night],[9,15,ochre],[19,54,blue],[58,92,red],[93,99,ochre],
          [104,109,wine],[232,237,wine],[240,246,ochre],[249,281,red],[286,310,blue],[314,318,ochre]]) {
        c.fillStyle = dye
        c.fillRect(0, a, length, b-a)
      }
      for (let x = 0; x < length; x += 36) {
        for (const y of [36,298]) at(x, y, 0, () => {
          shape("M-13 0 L0 -10 13 0 0 10Z", rust, night, 2)
          dot(0, 0, 4, flax)
        })
        for (const y of [74,265]) at(x, y, 0, () => {
          shape("M-18 10 L0 -10 18 10", null, moss, 6)
          dot(0, 5, 5, ochre)
        })
      }
      const pitch = (length-340)/count
      for (let i = 0; i < count; i++) at(170+pitch*i, 170, 0, () => {
        shape("M0 0 C48 -70 80 70 "+pitch+" 0", null, moss, 6)
        for (const s of [-1,1]) at(pitch/2, s*38, s < 0 ? 0 : Math.PI, () => leaf(i%2 ? rust : ochre))
        flower(pitch/2, 0, 22, 6, i%2 ? blue : red, flax)
        flower(0, 0, 58, 8, i%2 ? red : ochre, i%2 ? flax : blue)
        flower(0, 0, 22, 6, moss, rust)
      })
      c.restore()
    }
    at(0,0,0,()=>band(w,14))
    at(w,0,tau/4,()=>band(h,18))
    at(w,h,tau/2,()=>band(w,14))
    at(0,h,-tau/4,()=>band(h,18))
    for (const x of [170,w-170]) for (const y of [170,h-170]) flower(x,y,59,8,rust,flax)

    // Dye variations run across a row, wear spans whole patches, flecks belong to individual knots.
    const pattern = c.getImageData(0,0,w,h).data
    const wool = c.createImageData(w,h)
    let seed = 33117
    const random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0)/4294967296)
    const clamp = (n, size) => Math.max(0,Math.min(size-1,Math.round(n)))
    for (let y = 0; y < h; y+=3) {
      const shift = 2.8*Math.sin(y*.013)+1.1*Math.sin(y*.056)
      const dye = .96+.04*Math.sin(y*.017)+.068*random()
      for (let x = 0; x < w; x+=3) {
        const u = clamp(x+shift+1.6*Math.sin(x*.017+y*.009)+random()*2,w)
        const v = clamp(y+2.1*Math.cos(.023*x)+random()*2,h)
        const k = (v*w+u)*4
        const fade = .14+.04*Math.sin(x*.012+y*.017)+.09*random()
        const value = dye*(.82+.32*random())
        for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) {
          const o = ((y+b)*w+x+a)*4
          const gain = value*(.94+random()*.16-(b===2 ? .12 : 0))
          wool.data[o] = (pattern[k]*(1-fade)+115*fade)*gain
          wool.data[o+1] = (pattern[k+1]*(1-fade)+66*fade)*gain
          wool.data[o+2] = (pattern[k+2]*(1-fade)+48*fade)*gain
          wool.data[o+3] = 255
        }
      }
    }
    c.putImageData(wool, 0, 0)
    return canvas.toDataURL("image/jpeg", .92)
  }, plan)
  writeFileSync(dir+"/Madder.jpg", Buffer.from(jpg.split(",")[1], "base64"))
} finally {
  await browser.close()
}
