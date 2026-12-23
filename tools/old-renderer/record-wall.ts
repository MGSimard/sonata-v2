import {
  BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, type Material, Matrix4, Mesh, PlaneGeometry, Quaternion, Vector3,
} from "three"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"
import { CEILING, CORNER, DISPLAY, NICHE, PRINT_AT, STACKS, WALLS } from "../../src/graphics/after-hours-place"
import { cabinetContents } from "./listening-cabinet"
import { seeded } from "../../src/graphics/winter-place"

const { left, crown, right, spring, top, counter, depth, boards, thickness } = NICHE
const { x: bend, z: centre, radius } = CORNER
const start = bend - radius * Math.PI / 2
const run = right - crown, rise = top - spring
const endAt = (y: number) => crown + run * Math.sqrt(1 - (Math.max(0, y - spring) / rise) ** 2)

// Unrolled coordinates. Positive depth is behind the face of the walnut.
type Point = [along: number, height: number, depth: number]
function position([u, y, d]: Point) {
  const a = Math.min(0, u - bend) / radius
  return new Vector3(Math.max(u, bend) + Math.sin(a) * (radius + d), y, centre - Math.cos(a) * (radius + d))
}

function steps(from: number, to: number, count: number) {
  return Array.from({ length: count + 1 }, (_, i) => from + (to - from) * i / count)
}

// Keep the seams of adjacent surfaces on the same stations round the bend.
const stations = steps(start, bend, 80)
function span(from: number, to: number) {
  return [from, ...stations.filter(u => u > from && u < to), to]
}

type Finishes = Record<"panel" | "shadow" | "shelf" | "liner" | "records" | "glass" | "display" | "pilot", Material>

export function recordWall(material: Finishes) {
  const wall = new Group()
  // Strips that share a finish are drawn as one mesh.
  const strips = new Map<Material, BufferGeometry[]>()
  // Each pair of vertices spans the face of a board, its return, or a section of wall.
  function ribbon(surface: Material, samples: number[], section: (s: number) => [Point, Point]) {
    const vertices: number[] = [], uv: number[] = [], index: number[] = []
    samples.forEach((s, i) => {
      for (const p of section(s)) {
        vertices.push(...position(p).toArray())
        uv.push(p[0], p[1] + p[2])
      }
      const j = i * 2
      if (i) index.push(j - 2, j, j + 1, j - 2, j + 1, j - 1)
    })
    const geometry = new BufferGeometry()
    geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3))
    geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    if (surface === material.glass) {
      // The reflection must follow the true curve, including at the ends of each door.
      samples.forEach((u, i) => {
        const a = Math.max(0, bend - u) / radius
        for (const j of [0, 1]) geometry.getAttribute("normal").setXYZ(i * 2 + j, Math.sin(a), 0, Math.cos(a))
      })
    }
    strips.set(surface, [...strips.get(surface) ?? [], geometry])
  }

  // The head and right jamb are a single continuous cut. The curve is sampled by angle
  // so it stays round all the way down to the vertical tangent.
  const profile: Point[] = span(left, crown).map(u => [u, top, 0])
  for (const a of steps(0, Math.PI / 2, 96).slice(1)) profile.push([crown + run * Math.sin(a), spring + rise * Math.cos(a), 0])
  const samples = profile.map((_, i) => i)
  // The library draws the walnut left of the glass, round its own grid.
  ribbon(material.panel, [right, WALLS.front], u => [[u, 0, 0], [u, CEILING, 0]])
  ribbon(material.panel, samples, i => [profile[i]!, [profile[i]![0], CEILING, 0]])
  ribbon(material.liner, samples, i => {
    const [u, y] = profile[i]!
    return [[u, counter, depth], [u, y, depth]]
  })
  ribbon(material.shelf, samples, i => {
    const [u, y] = profile[i]!
    return [[u, y, 0], [u, y, depth]]
  })
  for (const [u, high] of [[left, top], [right, spring]] as const) {
    ribbon(material.liner, [counter, high], y => [[u, y, 0], [u, y, depth]])
  }

  // Matched veneer doors with dark reveals and a recessed toe kick.
  const full = span(left, right)
  ribbon(material.shadow, full, u => [[u, 0, .048], [u, counter, .048]])
  ribbon(material.shadow, full, u => [[u, 0, 0], [u, 0, .048]])
  const doors = 10, width = (right - left) / doors
  for (let i = 0; i < doors; i++) {
    const a = left + width * i + .002, b = a + width - .004
    ribbon(material.panel, span(a, b), u => [[u, .065, .004], [u, counter - .046, .004]])
    for (const u of [a, b]) ribbon(material.liner, [.065, counter - .046], y => [[u, y, .004], [u, y, .05]])
  }
  ribbon(material.shadow, full, u => [[u, .065, .004], [u, .065, .05]])
  for (const u of [left, right]) ribbon(material.liner, [0, counter], y => [[u, y, 0], [u, y, .05]])

  // Trim each board to the ellipse at both heights. The chamfer catches light along the nose.
  for (const low of [counter - .038, ...boards]) {
    const sill = low < counter
    const high = sill ? counter : low + thickness
    const face = sill ? -.019 : .013
    const bevel = .004
    const edge = [[low, sill ? .05 : depth], [low, face + bevel], [low + bevel, face],
      [high - bevel, face], [high, face + bevel], [high, depth]] as const
    if (sill) {
      for (const u of [left, right]) ribbon(material.shelf, [1, 2, 3, 4], i => {
        const [y, d] = edge[i]!
        return [[u, y, d], [u, y, 0]]
      })
    }
    for (let i = 1; i < edge.length; i++) {
      const [y, d] = edge[i - 1]!, [h, back] = edge[i]!
      ribbon(material.shelf, span(left, right), u => [
        [Math.min(u, endAt(y)), y, d], [Math.min(u, endAt(h)), h, back],
      ])
    }
  }
  // Three glass doors on the straight wall, then a walnut pier before the open shelves.
  {
    const { end, pierEnd, doors } = DISPLAY
    ribbon(material.panel, span(end, pierEnd), u => [[u, counter, 0], [u, top, 0]])
    for (const side of [end, pierEnd]) ribbon(material.liner, [counter, top], y => [[side, y, 0], [side, y, depth]])
    const width = (end - left) / doors
    for (let i = 0; i < doors; i++) {
      const a = left + i * width, b = a + width
      ribbon(material.glass, span(a, b), u => [[u, counter, -.001], [u, top, -.001]])
    }
    const contents = cabinetContents(material.display, material.pilot)
    for (const { mesh, u, y, d } of contents) {
      mesh.position.copy(position([u, y, d]))
      mesh.rotation.y = Math.max(0, bend - u) / radius
      wall.add(mesh)
    }
  }
  for (const [surface, parts] of strips) wall.add(new Mesh(mergeGeometries(parts), surface))
  wall.add(collection(material.records))
  return wall
}

/** A gatefold standing open a little at the foot, with the print tilted back. */
export function displayJacket(print: Material, card: Material) {
  const jacket = new Group()
  const side = .317, tilt = .165
  const front = new Mesh(new BoxGeometry(side, side, .004), card)
  const face = new Mesh(new PlaneGeometry(side - .002, side - .002), print)
  face.position.z = .0021
  front.add(face)
  const back = new Mesh(new BoxGeometry(side, side, .004), card)
  front.rotation.x = -tilt
  back.rotation.x = tilt
  back.position.z = -Math.sin(tilt) * side - .004
  jacket.add(front, back)
  jacket.rotation.y = .135 + Math.max(0, bend - PRINT_AT) / radius
  jacket.position.copy(position([PRINT_AT, boards[0] + thickness + Math.cos(tilt) * side / 2 + .00035, .09]))
  return jacket
}

function collection(material: Material) {
  const random = seeded(307)
  const sleeves: Matrix4[] = []
  const up = new Vector3(0, 1, 0), forward = new Vector3(0, 0, 1)
  // Lean the last few LPs together, widening the gap towards the top of each group.
  function stack(floor: number, from: number, to: number, lean: number) {
    const stop = Math.min(to, endAt(floor + .324) - .012)
    for (let u = from; u < stop;) {
      const w = .007 + random() ** 2 * .011, h = .31 + random() * .013
      if (u + w > stop) break
      const angle = lean * Math.max(0, 1 - (lean > 0 ? u - from : stop - u) / .12)
      const x = u + w / 2 - Math.sin(angle) * h / 2
      const y = floor + (h * Math.cos(angle) + w * Math.abs(Math.sin(angle))) / 2
      const turn = new Quaternion().setFromAxisAngle(up, Math.max(0, bend - x) / radius)
      turn.multiply(new Quaternion().setFromAxisAngle(forward, angle))
      sleeves.push(new Matrix4().compose(position([x, y, .226 + .012 * random()]), turn, new Vector3(w, h, .313)))
      u += w + .00065
    }
  }
  const floors = [counter, ...boards.map(y => y + thickness)]
  STACKS.forEach((row, i) => row.forEach(([a, b, lean]) => stack(floors[i]!, a, b, lean)))
  const records = new InstancedMesh(new BoxGeometry(), material, sleeves.length)
  sleeves.forEach((matrix, i) => records.setMatrixAt(i, matrix))
  return records
}
