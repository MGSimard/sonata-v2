import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from "three"

const SIZE = 1024
const TAU = 2 * Math.PI

/**
 * Four sprays of five-petalled blossom. Red is brightness and green is how deep into a flower's
 * throat a point lies. Colours are multiplied by alpha so that smaller sizes blend cleanly.
 */
export function blossomTexture() {
  let state = 7
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const draw = new OffscreenCanvas(SIZE, SIZE).getContext("2d", { willReadFrequently: true })!
  const half = SIZE / 4

  function flower(x: number, y: number, radius: number, shade: number) {
    draw.save()
    draw.translate(x, y)
    draw.rotate(random() * TAU)
    draw.scale(1, .74 + .26 * random())
    draw.rotate(random() * TAU)
    // A dark edge separates each blossom from the ones behind it.
    draw.fillStyle = `rgb(${Math.round(120 * shade)},70,0)`
    draw.beginPath()
    draw.arc(0, 0, radius * 1.08, 0, TAU)
    draw.fill()
    for (let petal = 0; petal < 5; petal++) {
      draw.save()
      draw.rotate(petal * TAU / 5 + (random() - .5) * .16)
      const r = radius * (.92 + .16 * random()), tone = shade * (.86 + .2 * random())
      const value = (v: number, throat: number) => `rgb(${Math.round(255 * Math.min(1, v))},${Math.round(255 * throat)},0)`
      const fill = draw.createRadialGradient(0, 0, 0, 0, 0, r)
      fill.addColorStop(0, value(tone * .62, .5))
      fill.addColorStop(.25, value(tone * .78, .25))
      fill.addColorStop(.62, value(tone * .92, .15))
      fill.addColorStop(1, value(tone * 1.05, 0))
      draw.fillStyle = fill
      draw.beginPath()
      draw.ellipse(0, r * .50, r * .50, r * .50, 0, 0, TAU)
      draw.fill()
      draw.strokeStyle = value(tone * .5, .35)
      draw.lineWidth = radius * .035
      draw.globalAlpha = .4
      draw.stroke()
      draw.restore()
    }
    draw.restore()
  }

  const flowers = 7
  for (let tile = 0; tile < 4; tile++) {
    const x = (tile % 2) * 2 * half + half, y = Math.floor(tile / 2) * 2 * half + half
    for (let i = 0; i < flowers; i++) {
      // From the shaded back of the spray to its lit front.
      const front = i / (flowers - 1), angle = i * 2.39996 + tile
      const far = (1 - front * .72) * (.60 + .08 * random()) * half
      flower(x + Math.cos(angle) * far, y + Math.sin(angle) * far, half * (.30 + .05 * random()), .55 + .42 * front)
    }
  }

  const { data } = draw.getImageData(0, 0, SIZE, SIZE)
  const pixels = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]!
    for (let k = 0; k < 3; k++) pixels[i + k] = data[i + k]! * alpha / 255
    pixels[i + 3] = alpha
  }
  const texture = new DataTexture(pixels, SIZE, SIZE)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}
