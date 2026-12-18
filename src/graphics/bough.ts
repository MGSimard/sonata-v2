import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from "three"
import { seeded } from "./winter-place"

const W = 512, H = 256

/**
 * One spruce bough under snow, seen from above, as the concept sheet's detail tile draws it: a stem running
 * along the texture, shoots angled forward off both sides and thinning toward the tip, needles bristling from
 * each shoot, and lumps of snow piled along them with dark gaps between. Red and green are the slopes of
 * the surface along and across the bough, blue is how deep the snow lies, 0 on bare needles, and alpha is whether anything does.
 */
export function boughTexture() {
  const random = seeded(11)
  const snow = new Float32Array(W * H), needles = new Float32Array(W * H), bumps = new Float32Array(W * H)

  /** Adds a soft round lump of snow. */
  const lump = (x: number, y: number, r: number, amount = 1) => {
    const r2 = r * r
    for (let j = Math.max(0, Math.floor(y - 2 * r)); j < Math.min(H, y + 2 * r); j++) {
      for (let i = Math.max(0, Math.floor(x - 2 * r)); i < Math.min(W, x + 2 * r); i++) {
        const d2 = (i - x) ** 2 + (j - y) ** 2
        if (d2 < 4 * r2) snow[j * W + i]! += amount * Math.exp(-d2 / r2)
      }
    }
  }
  /** Draws a needle or a twig from a to b, `width` pixels wide. */
  const line = (ax: number, ay: number, bx: number, by: number, width: number, height = .3) => {
    const dx = bx - ax, dy = by - ay, length2 = dx * dx + dy * dy || 1
    for (let j = Math.max(0, Math.floor(Math.min(ay, by) - width)); j < Math.min(H, Math.max(ay, by) + width + 1); j++) {
      for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - width)); i < Math.min(W, Math.max(ax, bx) + width + 1); i++) {
        const t = Math.min(1, Math.max(0, ((i - ax) * dx + (j - ay) * dy) / length2))
        const d = Math.hypot(i - ax - t * dx, j - ay - t * dy)
        const cover = Math.min(1, Math.max(0, width - d + .5))
        const k = j * W + i
        if (cover > needles[k]!) { needles[k] = cover; bumps[k] = height * (1 - d / (width + .5)) }
      }
    }
  }

  // The stem bends a little, and the shoots leave it at intervals that shrink toward the tip.
  const stem = (u: number) => [8 + u * (W - 20), H / 2 + Math.sin(u * 3.1 + .4) * 4] as const
  for (let s = .03; s < .97; s += .028 + .012 * random()) {
    for (const side of [-1, 1]) {
      const [bx, by] = stem(s + random() * .01)
      // Widest a third of the way out, as the sheet's boughs are.
      const reach = H * .47 * (.35 + .65 * Math.sin(Math.PI * Math.min(1, s * 1.25 + .12))) * (.8 + .35 * random())
      const angle = (.95 + .25 * random()) * side, bend = -.35 * side
      let x = bx, y = by, a = angle, laden = random() < .85
      const steps = Math.ceil(reach / 3)
      for (let k = 0; k < steps; k++) {
        const t = k / steps
        const nx = x + Math.cos(a) * 3, ny = y + Math.sin(a) * 3
        line(x, y, nx, ny, 1.3 * (1 - t * .6) + .3, .5)
        // Needles slant forward off both sides of the shoot, shorter toward its tip.
        const length = (13 - 7 * t) * (.75 + .5 * random())
        for (const flank of [-1, 1]) {
          const n = a + flank * (.6 + .35 * random())
          line(nx, ny, nx + Math.cos(n) * length, ny + Math.sin(n) * length, .9)
          // Now and then a twig, bristling with needles of its own.
          if (random() < .12 && t < .8) {
            const tw = a + flank * (.7 + .3 * random()), tl = (16 - 10 * t) * (.7 + .5 * random())
            for (let q = 0; q < tl; q += 2.5) {
              const px = nx + Math.cos(tw) * q, py = ny + Math.sin(tw) * q
              line(px, py, px + Math.cos(tw) * 2.5, py + Math.sin(tw) * 2.5, .8)
              for (const f of [-1, 1]) line(px, py, px + Math.cos(tw + f * .8) * 6, py + Math.sin(tw + f * .8) * 6, .7)
            }
          }
        }
        // Snow lies along the shoot as one broad lobe, now and then broken, leaving its tip bare.
        if (random() < (laden ? .07 : .4)) laden = !laden
        if (laden && t < .72 + .15 * random()) lump(nx + (random() - .5) * 3, ny + (random() - .5) * 3, (6.8 - 3.6 * t) * (.8 + .4 * random()), .8)
        x = nx; y = ny; a += bend / steps
      }
    }
  }
  // The stem carries the deepest snow.
  for (let u = .02; u < .9; u += .015) {
    const [x, y] = stem(u)
    line(x - 4, y, x + 4, y, 2.6 - 1.8 * u, .6)
    // The lobes of neighbouring shoots merge over it.
    lump(x + (random() - .5) * 6, y + (random() - .5) * 8, (11 - 6 * u) * (.75 + .4 * random()), .9)
  }

  const hash = (x: number, y: number) => {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295
  }
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const noise = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), p = smooth(x - i), q = smooth(y - j)
    return (hash(i, j) * (1 - p) + hash(i + 1, j) * p) * (1 - q) + (hash(i, j + 1) * (1 - p) + hash(i + 1, j + 1) * p) * q
  }
  const data = new Uint8Array(W * H * 4)
  const height = (i: number, j: number) => {
    const k = Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))
    // A dome over each lump, not a plateau, so the light rounds it.
    return Math.sqrt(Math.min(snow[k]!, 2.5)) * 7 + bumps[k]! * 2 * Math.max(0, 1 - snow[k]! * 2)
  }
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i
      // A soft, cottony edge: the outline wanders at two scales.
      const grain = noise(i / 9, j / 9) * .6 + noise(i / 3.5 + 50, j / 3.5) * .4
      const covered = Math.min(1, Math.max(0, (snow[k]! - .5 - grain * .35) / .9))
      const alpha = Math.max(covered > 0 ? 1 : 0, needles[k]!)
      data[k * 4] = Math.round(Math.min(1, Math.max(0, .5 + (height(i + 1, j) - height(i - 1, j)) * .12)) * 255)
      data[k * 4 + 1] = Math.round(Math.min(1, Math.max(0, .5 + (height(i, j + 1) - height(i, j - 1)) * .12)) * 255)
      data[k * 4 + 2] = Math.round(covered * 255)
      data[k * 4 + 3] = Math.round(alpha * 255)
    }
  }
  const texture = new DataTexture(data, W, H)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
