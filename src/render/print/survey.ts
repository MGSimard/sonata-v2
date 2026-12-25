// Finds what can be seen of each block, so that ink only ever lands where the player can watch it.
/** A place on a block, as it was drawn, and where on the sheet that is. */
export type Spot = [x: number, y: number, across: number, down: number]
export interface Block {
  name: string; ink: number
  /** What it moves with. */
  group: number
  /** How much of it shows, in cells. */
  size: number
  /** Its left, top, right and bottom, as it was drawn. */
  reach: [number, number, number, number]
  /** Where ink can land while the fish lies low, and once it has risen. */
  asleep: Spot[]; awake: Spot[]
}
interface Picture { corners: Float32Array; index: readonly number[]; behind: number; limbs: number[][]; blocks: Block[] }

const CELL = 8, ACROSS = 200, DOWN = 92, SIZE = 10, LIMB = 10, HILLS = 13, WHALE = 2, VEIL = 5, MIST = 4096
/** The piano and the Pianist cover these cells: left, top, right and bottom. */
const PLAYER = [70, 54, 99, 71] as const
const SPOTS = 14
/** How far the shader lowers the fish and lifts the mist while it sleeps. */
const SUNK = [70, 235] as const, RAISED = 78

export function survey({ corners, index, behind, limbs, blocks }: Picture) {
  const count = corners.length / SIZE, across = new Float32Array(count), down = new Float32Array(count), seen = new Int16Array(ACROSS * DOWN), local = new Float32Array(ACROSS * DOWN * 2)
  const [ax, ay, bx, by, cx, cy, dx, dy, far, tight, , from] = limbs[0] as [number, number, number, number, number, number, number, number, number, number, number, number]
  const spine = (a: number): [number, number] => {
    const b = 1 - a, p = b * b * b, q = 3 * b * b * a, r = 3 * b * a * a, s = a * a * a, turn = tight * a + from, wave = far * (.18 + a * a)
    return [p * ax + q * bx + r * cx + s * dx + wave * .25 * Math.cos(turn), p * ay + q * by + r * cy + s * dy + wave * Math.sin(turn)]
  }
  for (const awake of [false, true]) {
    for (let i = 0; i < count; i++) {
      const o = i * SIZE, x = corners[o]!, y = corners[o + 1]!, tag = corners[o + 9]!, group = tag % 16
      across[i] = x
      down[i] = group === VEIL && !awake ? y - RAISED : y
      if (group === LIMB || group === HILLS) {
        const [a, b] = spine(x - .006), [c, d] = spine(x + .006), [e, f] = spine(x), l = Math.hypot(c - a, d - b)
        across[i] = e - (d - b) / l * y + (awake ? 0 : SUNK[0])
        down[i] = f + (c - a) / l * y + (awake ? 0 : SUNK[1])
      }
      if (awake) continue
      const block = blocks[(tag - group) / 16]!, box = block.reach
      if (!block.group && group) block.group = group
      if (block.size++) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y) }
      else block.reach = [x, y, x, y]
    }
    seen.fill(0)
    for (let t = 0; t < index.length; t += 3) {
      if (t === behind) for (let y = PLAYER[1]; y < PLAYER[3]; y++) seen.fill(1, y * ACROSS + PLAYER[0], y * ACROSS + PLAYER[2])
      const i = index[t]!, j = index[t + 1]!, k = index[t + 2]!, o = i * SIZE
      if (awake && corners[o + 9]! % 16 === HILLS) continue
      // Lines cover too little to count, and so does the thin top of the mist.
      if (corners[o + 4] || (corners[o + 6 - 1]! < .6 && corners[o + 8]! >= MIST)) continue
      const x0 = across[i]!, y0 = down[i]!, x1 = across[j]!, y1 = down[j]!, x2 = across[k]!, y2 = down[k]!, area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
      if (!area) continue
      const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2) / CELL - .5)), right = Math.min(ACROSS - 1, Math.floor(Math.max(x0, x1, x2) / CELL - .5))
      const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2) / CELL - .5)), foot = Math.min(DOWN - 1, Math.floor(Math.max(y0, y1, y2) / CELL - .5))
      for (let y = top; y <= foot; y++) for (let x = left; x <= right; x++) {
        const px = (x + .5) * CELL, py = (y + .5) * CELL, u = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / area, v = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / area
        if (u < 0 || v < 0 || u + v > 1) continue
        const cell = y * ACROSS + x, w = 1 - u - v
        seen[cell] = Math.floor(corners[o + 9]! / 16)
        local[cell * 2] = w * corners[o]! + u * corners[j * SIZE]! + v * corners[k * SIZE]!
        local[cell * 2 + 1] = w * corners[o + 1]! + u * corners[j * SIZE + 1]! + v * corners[k * SIZE + 1]!
      }
    }
    blocks.forEach((block, id) => {
      const all: number[] = [], inside: number[] = []
      // The first ink of the fish lands on the hills that hide it.
      const shows = (cell: number) => seen[cell] === id || (id === WHALE && blocks[seen[cell]!]?.group === HILLS)
      for (let cell = 0; cell < seen.length; cell++) if (shows(cell)) {
        all.push(cell)
        if ([1, -1, ACROSS, -ACROSS].every(step => shows(cell + step))) inside.push(cell)
      }
      const cells = inside.length > 1 ? inside : all, few = Math.min(SPOTS, cells.length)
      if (!awake) block.size = all.length
      block[awake ? "awake" : "asleep"] = Array.from({ length: few }, (_, i) => { const cell = cells[Math.floor((i + .5) * cells.length / few)]!; return [local[cell * 2]!, local[cell * 2 + 1]!, (cell % ACROSS + .5) * CELL, (Math.floor(cell / ACROSS) + .5) * CELL] })
    })
  }
}
