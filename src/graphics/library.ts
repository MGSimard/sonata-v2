// Books in an open walnut grid round the corner of the record wall (docs/scenes/after-hours/record-wall.md#library).
// Built in unrolled wall coordinates, like the record wall beside it, and cut into the same walnut.
import { CEILING, CORNER, LIBRARY, NICHE, wallPoint } from "./after-hours-place"
import { box, type Piece, ribbon as strip } from "./shape"
import { Matrix4, Quaternion, Vector3 } from "./space"
import { seeded } from "./winter-place"

const { x: bend, radius } = CORNER
const start = bend - radius * Math.PI / 2
const stations = Array.from({ length: 81 }, (_, i) => start + (bend - start) * i / 80)
const span = (from: number, to: number) => [from, ...stations.filter(u => u > from && u < to), to]
const turnAt = (u: number) => Math.max(0, bend - u) / radius
const at = (u: number, y: number, d: number) => new Vector3(...wallPoint(u, y, d))

type Point = [u: number, y: number, d: number]
type Finishes<F> = Record<"panel" | "shadow" | "liner" | "wood" | "books", F>

/** The books stand this far behind the face of the grid, pulled toward the front of each cubby. */
export const BOOK_SETBACK = .05

export function library<F>(material: Finishes<F>) {
  const pieces: Piece<F>[] = []
  // The walnut's grain follows uv.x; `upright` turns it to run up the strip instead of along the wall.
  const ribbon = (finish: F, samples: number[], section: (s: number) => [Point, Point], upright = false) =>
    pieces.push({ finish, shape: strip(samples, section, ([u, y, d]) => upright ? [y! + d!, u!] : [u!, y! + d!], ([u, y, d]) => wallPoint(u!, y!, d!)) })
  const face = (surface: F, a: number, b: number, low: number, high: number, d = 0, upright = false) =>
    ribbon(surface, span(a, b), u => [[u, low, d], [u, high, d]], upright)

  const { from, to, cells, at: cell, boards, depth, thickness, divider } = LIBRARY
  const roof = boards.at(-1)!

  // The walnut from the start of the panelling to the glass, with the grid cut into it from the floor to the head.
  face(material.panel, start, from, 0, CEILING)
  face(material.panel, to, NICHE.left, 0, CEILING)
  face(material.panel, from, to, roof, CEILING)
  face(material.liner, from, to, 0, roof, depth, true)
  ribbon(material.wood, span(from, to), u => [[u, roof, depth], [u, roof, 0]])
  ribbon(material.wood, [0, roof], y => [[from, y, depth], [from, y, 0]], true)
  ribbon(material.wood, [0, roof], y => [[to, y, 0], [to, y, depth]], true)

  // A recessed toe kick under the lowest board, as under the record wall's counter.
  const plinth = boards[0]! - thickness
  face(material.shadow, from, to, 0, plinth, .048)

  // Boards, their fronts set back a little from the face of the walnut.
  for (const top of boards.slice(0, -1)) {
    ribbon(material.wood, span(from, to), u => [[u, top, .008], [u, top, depth]])
    ribbon(material.wood, span(from, to), u => [[u, top - thickness, depth], [u, top - thickness, .008]])
    face(material.wood, from, to, top - thickness, top, .008)
  }
  // Uprights between the cubbies, with the grain running up them.
  for (let i = 1; i < cells; i++) {
    const a = cell(i) - divider / 2, b = cell(i) + divider / 2
    ribbon(material.wood, [plinth, roof], y => [[a, y, 0], [a, y, depth]], true)
    ribbon(material.wood, [plinth, roof], y => [[b, y, depth], [b, y, 0]], true)
    face(material.wood, a, b, plinth, roof, .008, true)
  }

  const books: Matrix4[] = []
  const random = seeded(311)
  const up = new Vector3(0, 1, 0), forward = new Vector3(0, 0, 1)
  /** Books spine out from `a` to `b`, the last few leaning into the gap beside them. */
  function run(floor: number, a: number, b: number, height: number, lean = 0) {
    for (let u = a; u < b;) {
      const w = .022 + random() ** 1.5 * .03, h = Math.min(height - .03, .2 + random() * .11), d = .15 + random() * .08
      if (u + w > b) break
      const angle = lean * Math.max(0, 1 - (lean > 0 ? u - a : b - u) / .1)
      const x = u + w / 2 - Math.sin(angle) * h / 2
      const y = floor + (h * Math.cos(angle) + w * Math.abs(Math.sin(angle))) / 2
      const turn = new Quaternion().setFromAxisAngle(up, turnAt(x)).multiply(new Quaternion().setFromAxisAngle(forward, angle))
      books.push(new Matrix4().compose(at(x, y, BOOK_SETBACK + d / 2 + .01 * random()), turn, new Vector3(w, h, d)))
      u += w + .0008
    }
  }
  /** A few books lying flat, largest at the bottom, spines still toward the room. */
  function pile(floor: number, u: number) {
    let y = floor
    const count = 2 + Math.floor(random() * 4)
    const turn = new Quaternion().setFromAxisAngle(up, turnAt(u)).multiply(new Quaternion().setFromAxisAngle(forward, Math.PI / 2))
    for (let i = 0; i < count; i++) {
      const w = .26 - i * .018 - random() * .02, t = .025 + random() * .02, d = .19 - i * .01
      books.push(new Matrix4().compose(at(u + (random() - .5) * .015, y + t / 2, BOOK_SETBACK + .01 + d / 2), turn, new Vector3(t, w, d)))
      y += t
    }
  }
  // Fuller and emptier cubbies alternate, so no stretch reads as packed solid or as sparse. A partly filled cubby
  // leaves a gap at one side, its last books leaning into it, and sometimes a pile lying flat in the gap.
  // The lit cubbies stay half full, so their light falls on books and the board between them.
  for (let i = 0; i < cells; i++) {
    for (let r = 0; r + 1 < boards.length; r++) {
      const a = cell(i) + divider / 2 + .008, b = cell(i + 1) - divider / 2 - .008, floor = boards[r]!
      const height = boards[r + 1]! - thickness - floor
      const roll = random()
      const lit = LIBRARY.lit.some(([la, , low]) => Math.abs(la - cell(i)) < .01 && low === floor)
      const share = lit ? .55 : (i + r) % 2 ? .95 + .05 * roll : .45 + .35 * roll
      if (share > .9) {
        run(floor, a, b, height)
        continue
      }
      const width = (b - a) * share, fromLeft = random() < .5
      const [s, e] = fromLeft ? [a, a + width] : [b - width, b]
      run(floor, s, e, height, fromLeft ? -.32 : .32)
      if (b - a - width > .3 && random() < .6) pile(floor, fromLeft ? (e + b) / 2 + .02 : (a + s) / 2 - .02)
    }
  }
  pieces.push({ finish: material.books, shape: box(), places: books })
  return pieces
}
