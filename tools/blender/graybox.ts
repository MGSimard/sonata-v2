// A storyboard of graybox layouts for the Winter Clearing. Nothing here ships: it exists to choose where things stand and how the aurora runs.
// Axes match the app: the piano at the origin, the opening view looking in from +x, the player's side (+z) on the left.
import {
  AddEquation, BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, CustomBlending, CylinderGeometry, DirectionalLight, DodecahedronGeometry, DoubleSide,
  ExtrudeGeometry, Float32BufferAttribute, Fog, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, OneFactor, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, PointLight, Scene, Shape, Vector3, WebGLRenderer,
} from "three"
import { followPointers, orbitView, startCamera } from "../../src/graphics/camera"
import { seeded, smoothstep } from "../../src/graphics/winter-place"

type Spot = readonly [x: number, z: number]
type Stop = readonly [x: number, y: number, z: number, tall: number, colour: string]
interface Layout {
  id: string
  name: string
  from: string
  idea: string
  risk: string
  ground: (x: number, z: number) => number
  /** Negative on the ice. */
  ice: (x: number, z: number) => number
  /** The height a tree would have here, or 0 for none. `lot` is a steady random number. */
  tree: (x: number, z: number, lot: number) => number
  spacing: number
  extra?: readonly (readonly [x: number, z: number, height: number])[]
  rocks: readonly (readonly [x: number, z: number, size: number])[]
  lanterns: readonly Spot[]
  aurora: readonly (readonly Stop[])[]
}

const TEAL = "#2fc6a0", GOLD = "#ff9d42", ROSE = "#f0567f", VIOLET = "#8256d8"
const wave = (x: number, z: number) => Math.sin(x * .31 + z * .17) * Math.sin(z * .27 - x * .11)
/** Degrees round the piano from straight behind it. Positive is the right of the opening view. */
const round = (x: number, z: number) => Math.atan2(-z, -x) * 180 / Math.PI
const ring = (count: number, reach: number, wide = 1, turn = 0): Spot[] =>
  Array.from({ length: count }, (_, i) => { const a = (i + .5) / count * Math.PI * 2 + turn; return [Math.cos(a) * reach, Math.sin(a) * reach * wide] })
/** Winds up from the strings. */
const coil = (turns: number, from: number, to: number, low: number, high: number, lead = 0): Stop[] =>
  Array.from({ length: Math.round(turns * 6) + 1 }, (_, i, all = Math.round(turns * 6)) => {
    const t = i / all, a = lead + t * turns * Math.PI * 2, reach = from + (to - from) * t ** 1.3
    return [-Math.sin(a) * reach, low + (high - low) * t ** 1.25, Math.cos(a) * reach - .5, .4 + t * 2.4, t > .8 ? ROSE : GOLD]
  })

const layouts: Layout[] = [
  {
    id: "ring", name: "Ring", from: "The sheet’s top-down view, and close to what we have now",
    idea: "An even circle of forest. The aurora winds up from the piano into a crown around the clearing.",
    risk: "No direction. Every side looks alike, and the trees cut the light off from the piano.",
    ground: (x, z) => wave(x, z) * .5 * smoothstep(7, 12, Math.hypot(x, z)) + smoothstep(14, 60, Math.hypot(x, z)) * 4,
    ice: (x, z) => Math.hypot(x, z) - 5.6 - .5 * Math.sin(Math.atan2(z, x) * 5),
    tree: (x, z, lot) => Math.hypot(x, z) < 14.5 ? 0 : 10 + lot * 5, spacing: 3,
    rocks: ring(9, 9.8).map(([x, z], i) => [x, z, 1 + i % 3 * .5]), lanterns: ring(8, 7.2),
    aurora: [[...coil(1.4, .6, 6, 1.4, 13), ...ring(9, 30, 1, 2.2).map(([x, z], i): Stop => [x, 22 + Math.sin(i * 1.7) * 2.5, z, 9, i < 2 ? ROSE : TEAL])]],
  },
  {
    id: "valley", name: "Valley", from: "The keyframe, and all four music states",
    idea: "The forest opens in a V behind the piano. Two curtains pour down its sides and meet in the gap, right above the ribbon.",
    risk: "One view carries it. From behind, it is an ordinary forest edge.",
    ground: (x, z) => wave(x, z) * .4 * smoothstep(7, 12, Math.hypot(x, z)) + smoothstep(9, 45, Math.abs(z)) * 9,
    ice: (x, z) => Math.hypot(x * .95, z) - 5.6 - .5 * Math.sin(Math.atan2(z, x) * 3 + 1),
    tree: (x, z, lot) => {
      const r = Math.hypot(x, z), a = Math.abs(round(x, z))
      if (r < 13 || a < 13 && r < 48) return 0
      return 3.5 + 15 * smoothstep(8, 75, a) * (.8 + .4 * lot)
    }, spacing: 2.8,
    extra: [[4.8, 12.8, 19], [4.4, -13, 18], [0, 13, 14], [-.5, -12.6, 13], [-5, 12, 10], [-5.5, -11.8, 9.5]],
    rocks: [[-1, 9.6, 2.4], [3.2, 9.8, 1.4], [0, -9.6, 2.5], [3.8, -9.4, 1.3], [-7, 8, 1.6], [-7.6, -7.4, 1.7], [-9.5, 4.6, 1]],
    lanterns: [[5.4, 5.6], [5.2, -5.4], [-1, 7.6], [-1.4, -7.4], [-7.4, 4.4], [-7.6, -4.2]],
    aurora: [
      [...coil(1.25, .6, 4.6, 1.4, 12), [-6, 16, -11, 4, ROSE], [4, 23, -17, 6, ROSE], [22, 30, -14, 9, VIOLET]],
      [[10, 36, 42, 18, TEAL], [-12, 29, 38, 20, TEAL], [-34, 20, 30, 18, TEAL], [-56, 12, 17, 14, TEAL], [-76, 6.5, 3, 9, ROSE], [-56, 12, -17, 14, TEAL], [-34, 20, -30, 18, TEAL], [-12, 29, -38, 20, TEAL], [10, 36, -42, 18, VIOLET]],
    ],
  },
  {
    id: "funnel", name: "Funnel", from: "Your funnel idea, and the sequence’s meltwater foreground",
    idea: "A frozen stream leads from the viewer, past the piano, into a narrowing passage. The aurora runs along it overhead like a river.",
    risk: "Tall walls close in on the sky from the sides, so side views are tight.",
    ground: (x, z) => wave(x, z) * .4 * smoothstep(5, 9, Math.abs(z)) + smoothstep(5 + (x + 34) * .17, 20 + (x + 34) * .2, Math.abs(z)) * 7,
    ice: (x, z) => Math.max(Math.min(Math.abs(z - 1.6 * Math.sin(x * .16)) - 1.5 - .16 * (x + 20) * smoothstep(-40, -5, x), Math.hypot(x, z) - 4.4), x - 24),
    tree: (x, z, lot) => {
      const wall = 4 + .21 * Math.max(0, x + 36) + (x > 3 ? (x - 3) * .35 : 0)
      return Math.abs(z) < Math.max(wall, 3.2) ? 0 : 12 + 6 * lot + Math.min(4, (Math.abs(z) - wall) * .3)
    }, spacing: 2.7,
    rocks: [[4, 8, 1.9], [7.5, -8, 2], [-3, -8.2, 1.4], [-6, 8, 1.5], [-13, 6, 1.6], [-15, -6, 1.4]],
    lanterns: [[8, 6.2], [8, -5.6], [1, 7], [1, -6.8], [-7, 5.6], [-7, -5.2], [-15, 4], [-16, -3.6], [-24, 2.8]],
    aurora: [
      [...coil(1, .6, 3, 1.4, 8), [-14, 10, -3, 3, ROSE], [-32, 11, 3, 4, ROSE], [-60, 9, 0, 4, VIOLET]],
      [[34, 30, 14, 10, VIOLET], [14, 25, 9, 11, TEAL], [-6, 22, 11, 11, TEAL], [-26, 18, 4, 10, TEAL], [-48, 14, 7, 8, TEAL], [-80, 8, 0, 5, ROSE]],
      [[34, 32, -12, 10, VIOLET], [12, 27, -13, 11, TEAL], [-8, 23, -7, 11, TEAL], [-30, 18, -9, 10, TEAL], [-52, 14, -2, 8, TEAL], [-80, 8, 0, 5, ROSE]],
    ],
  },
  {
    id: "terraces", name: "Terraces", from: "The 3D blockout and the wide Layout / flow map",
    idea: "A broad oval stage. Flat rock shelves step up to the trees like theatre seats, and the aurora opens outward in one growing spiral.",
    risk: "The widest and emptiest. It needs the most rock work to read as natural.",
    ground: (x, z) => { const r = Math.hypot(x, z / 1.35) + wave(x * 2, z * 2) * .6; return [[9.5, .7], [13, 1.1], [17.5, 1.5], [23, 2], [30, 2.4]].reduce((sum, [at, up]) => sum + up! * smoothstep(at!, at! + .7, r), 0) },
    ice: (x, z) => Math.hypot(x, z / 1.4) - 6 - .35 * Math.sin(Math.atan2(z, x) * 7),
    tree: (x, z, lot) => { const r = Math.hypot(x, z / 1.35); return r < 18.6 ? 0 : 7 + 5 * lot + smoothstep(18, 40, r) * 4 }, spacing: 3.6,
    rocks: [...ring(11, 10.3, 1.35).map(([x, z], i): [number, number, number] => [x, z, 1.5 + i % 3 * .5]), ...ring(9, 14, 1.35, .3).map(([x, z], i): [number, number, number] => [x, z, 1.8 + i % 2 * .7])],
    lanterns: ring(10, 8, 1.35),
    aurora: [[...coil(1.5, .6, 8, 1.4, 12), [-14, 15, 8, 5, ROSE], [-18, 17, -10, 7, VIOLET], [0, 20, -26, 9, TEAL], [24, 23, -14, 11, TEAL], [24, 26, 20, 12, TEAL], [-6, 27, 36, 14, TEAL], [-40, 24, 18, 15, TEAL], [-44, 21, -20, 14, TEAL], [-14, 24, -46, 14, TEAL], [20, 30, -50, 10, VIOLET]]],
  },
  {
    id: "lee", name: "Sheltered edge", from: "The mannequin concept’s old tree, and the crescent concept’s open sky",
    idea: "Deep forest close on the player’s side, open snow on the other. One great arc rises from the open horizon and leans over the wood.",
    risk: "Less enclosed and intimate, and the right side needs something to look at far away.",
    ground: (x, z) => wave(x, z) * .5 * smoothstep(7, 12, Math.hypot(x, z)) + smoothstep(8, 40, z) * 8 - smoothstep(10, 60, -z) * 5,
    ice: (x, z) => Math.min(Math.hypot(x, z) - 5.2, Math.max(Math.abs(x + 2 + z * .25) - 2.4 + z * .12, z)) - .4 * Math.sin(x + z * .6),
    tree: (x, z, lot) => {
      const r = Math.hypot(x, z), edge = z + x * -.25
      if (r < 11.5) return 0
      if (edge > 6) return 13 + 8 * lot
      return edge > -34 - 10 * lot ? (edge > 1 && r > 24 ? 7 * lot + 3 : 0) : 3 + 3 * lot
    }, spacing: 2.8,
    extra: [[6, 10.8, 22], [1, 12, 19], [-12, -13, 6], [-9, -16, 4], [-20, -14, 7]],
    rocks: [[2.6, 8.6, 2.3], [-3, 8.8, 1.8], [-8, 5.4, 1.5], [-5, -9, 1.2], [6.6, -9.4, 1.8]],
    lanterns: [[5.4, 6], [0, 7.4], [-6, 5.8], [-8.4, .6], [-6.4, -6.4], [1.6, -8], [0, -15], [-2, -23]],
    aurora: [
      [...coil(.85, .6, 3, 1.4, 8), [-4, 10, -8, 3, ROSE], [-14, 13, -17, 5, ROSE], [-30, 15, -30, 7, VIOLET]],
      [[-50, 3, -78, 5, ROSE], [-48, 10, -56, 10, TEAL], [-42, 20, -34, 15, TEAL], [-32, 28, -12, 18, TEAL], [-18, 33, 10, 20, TEAL], [2, 36, 30, 20, TEAL], [26, 38, 44, 16, VIOLET]],
    ],
  },
]

const clay = (colour: string) => new MeshLambertMaterial({ color: colour })
const materials = { snow: clay("#b9bdc9"), ice: clay("#4a5163"), tree: clay("#8b93a6"), rock: clay("#8a8073"), piano: clay("#15171c"), post: clay("#23262e"), flame: new MeshBasicMaterial({ color: "#ffb866" }) }

function curtain(stops: readonly Stop[]) {
  const curve = new CatmullRomCurve3(stops.map(([x, y, z]) => new Vector3(x, y, z)), false, "centripetal")
  const count = stops.length * 24, position: number[] = [], colour: number[] = [], index: number[] = [], tint = new Color(), next = new Color()
  // Bright along the hem, gone at the top.
  const bands = [[0, 1], [.025, 1], [.05, .34], [.45, .12], [1, 0]] as const
  for (let i = 0; i <= count; i++) {
    const at = curve.getPoint(i / count), s = i / count * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(s)), f = s - k
    const tall = stops[k]![3] + (stops[k + 1]![3] - stops[k]![3]) * f
    tint.set(stops[k]![4]).lerp(next.set(stops[k + 1]![4]), f)
    for (const [up, strength] of bands) { position.push(at.x, at.y + tall * up, at.z); colour.push(tint.r * strength, tint.g * strength, tint.b * strength) }
    if (i < count) for (let b = 0; b < bands.length - 1; b++) { const p = i * bands.length + b, q = p + bands.length; index.push(p, p + 1, q, p + 1, q + 1, q) }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3))
  geometry.setAttribute("color", new Float32BufferAttribute(colour, 3))
  geometry.setIndex(index)
  const mesh = new Mesh(geometry, new MeshBasicMaterial({
    vertexColors: true, side: DoubleSide, transparent: true, depthWrite: false, fog: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
  }))
  const arrows = new Group()
  for (let t = .12; t < .98; t += 5 / stops.length / 4) {
    const at = curve.getPoint(t), arrow = new Mesh(new ConeGeometry(.4, 1.3, 6), new MeshBasicMaterial({ color: "#ffffff", fog: false }))
    arrow.position.copy(at)
    arrow.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), curve.getTangent(t))
    arrow.scale.setScalar(Math.min(1.7, .25 + at.length() * .035))
    arrows.add(arrow)
  }
  const group = new Group()
  group.add(mesh, arrows)
  return group
}

function pianoAndPlayer() {
  const group = new Group()
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => { const m = new Mesh(new BoxGeometry(w, h, d), materials.piano); m.position.set(x, y, z); group.add(m); return m }
  const outline = new Shape()
  outline.moveTo(-.75, 0); outline.lineTo(.75, 0); outline.lineTo(.72, -.7); outline.quadraticCurveTo(.2, -1, .1, -1.6); outline.quadraticCurveTo(-.2, -2.2, -.7, -1.9); outline.lineTo(-.75, 0)
  const body = new Mesh(new ExtrudeGeometry(outline, { depth: .3, bevelEnabled: false }), materials.piano)
  body.rotation.x = -Math.PI / 2; body.scale.y = -1; body.position.set(0, .68, .2); body.rotation.x = Math.PI / 2; body.scale.set(1, 1, -1)
  const lid = new Mesh(new ExtrudeGeometry(outline, { depth: .03, bevelEnabled: false }), materials.piano)
  lid.rotation.set(Math.PI / 2, -.62, 0, "ZYX"); lid.scale.set(1, 1, -1); lid.position.set(.1, 1.45, .2)
  group.add(body, lid)
  box(1.5, .12, .3, 0, .72, .32)
  for (const [x, z] of [[-.62, .1], [.62, .1], [-.3, -1.5]] as const) box(.1, .7, .1, x, .35, z)
  box(.75, .08, .36, 0, .5, 1); box(.08, .5, .3, -.3, .25, 1); box(.08, .5, .3, .3, .25, 1)
  box(.36, .56, .22, 0, .84, 1); box(.2, .26, .2, 0, 1.27, .96); box(.34, .12, .45, 0, .6, .75); box(.3, .5, .12, 0, .28, .58)
  return group
}

function build(layout: Layout) {
  const scene = new Scene(), dummy = new Object3D()
  scene.background = new Color("#2b3449")
  scene.fog = new Fog("#3a455e", 14, 105)
  const key = new DirectionalLight("#b9c8ec", 2.2)
  key.position.set(-30, 46, -12)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, far: 130 })
  key.shadow.bias = -.002
  const glow = new PointLight("#ffa55c", 38, 22)
  glow.position.set(-.3, 1.8, -.8)
  scene.add(key, new HemisphereLight("#a9b6d6", "#6d7180", 1.7), glow)

  const land = new PlaneGeometry(190, 190, 260, 260)
  land.rotateX(-Math.PI / 2)
  const at = land.getAttribute("position")
  // Finer toward the middle, where the steps and banks are.
  const spread = (v: number) => Math.sign(v) * (Math.abs(v) / 95) ** 1.7 * 95
  for (let i = 0; i < at.count; i++) { const x = spread(at.getX(i)), z = spread(at.getZ(i)); at.setXYZ(i, x, layout.ice(x, z) < 0 ? -.06 : layout.ground(x, z), z) }
  land.computeVertexNormals()
  const snow = new Mesh(land, materials.snow)
  snow.receiveShadow = true
  scene.add(snow)
  const tiles: Matrix4[] = []
  for (let x = -40; x < 26; x += .3) for (let z = -30; z < 12; z += .3) if (layout.ice(x, z) < 0) tiles.push(new Matrix4().makeTranslation(x, .0, z))
  const ice = new InstancedMesh(new BoxGeometry(.31, .06, .31), materials.ice, tiles.length)
  tiles.forEach((tile, i) => ice.setMatrixAt(i, tile))
  ice.receiveShadow = true
  scene.add(ice)

  const random = seeded(7), trees: [number, number, number][] = (layout.extra ?? []).map(([x, z, h]) => [x, z, h])
  const { eye } = orbitView(startCamera("winter"))
  for (let i = 0; i < 9000 && trees.length < 900; i++) {
    const r = 9 + 78 * random() ** .8, a = random() * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, lot = random()
    const height = layout.tree(x, z, lot)
    // Leave the opening camera its ground.
    if (!height || layout.ice(x, z) < 1 || Math.hypot(x - eye[0], z - eye[2]) < 5.5 || x > 12 && Math.abs(z) < 5) continue
    if (trees.some(([u, v]) => Math.hypot(u - x, v - z) < layout.spacing * (.7 + r * .012))) continue
    trees.push([x, z, height])
  }
  for (const [low, wide, tall] of [[.1, .21, .55], [.34, .16, .42], [.58, .105, .42]] as const) {
    const cones = new InstancedMesh(new ConeGeometry(1, 1, 8), materials.tree, trees.length)
    trees.forEach(([x, z, height], i) => {
      dummy.position.set(x, layout.ground(x, z) + height * (low + tall / 2), z); dummy.rotation.set(0, x * 3 + z, 0); dummy.scale.set(height * wide, height * tall, height * wide); dummy.updateMatrix()
      cones.setMatrixAt(i, dummy.matrix)
    })
    cones.castShadow = cones.receiveShadow = true
    scene.add(cones)
  }
  const put = (mesh: Mesh, x: number, y: number, z: number) => { mesh.position.set(x, y, z); mesh.castShadow = true; scene.add(mesh) }
  for (const [x, z, size] of layout.rocks) {
    const rock = new Mesh(new DodecahedronGeometry(1), materials.rock)
    rock.scale.set(size * .62, size * .2, size * .48); rock.rotation.y = x * 2 + z; rock.receiveShadow = true
    put(rock, x, layout.ground(x, z) + size * .08, z)
  }
  for (const [x, z] of layout.lanterns) {
    const y = layout.ground(x, z)
    put(new Mesh(new CylinderGeometry(.03, .04, .8, 6), materials.post), x, y + .4, z)
    put(new Mesh(new CylinderGeometry(.16, .12, .3, 6), materials.flame), x, y + .95, z)
    put(new Mesh(new ConeGeometry(.2, .2, 6), materials.post), x, y + 1.2, z)
    const light = new Mesh(new CylinderGeometry(1.3, 1.3, .01, 24), new MeshBasicMaterial({ color: "#ff9d4d", transparent: true, opacity: .16, depthWrite: false }))
    light.position.set(x, y + .06, z); scene.add(light)
  }
  const player = pianoAndPlayer()
  player.traverse(part => { part.castShadow = true })
  scene.add(player)
  const flow = new Group()
  for (const stops of layout.aurora) flow.add(curtain(stops))
  scene.add(flow)
  return { scene, flow }
}

interface Shot { name: string; near?: number; eye: Vector3; target: Vector3; fov: number }
const opening = orbitView(startCamera("winter"))
const shots: Shot[] = [
  { name: "Opening", eye: new Vector3(...opening.eye), target: new Vector3(...opening.target), fov: 50 },
  { name: "Low angle", eye: new Vector3(6.2, .55, 3.2), target: new Vector3(-2, 3.3, -1.4), fov: 62 },
  { name: "Overview", eye: new Vector3(44, 44, 13), target: new Vector3(-9, 3, -2), fov: 46, near: 47 },
  { name: "Reverse", eye: new Vector3(-10.5, 1.5, -4.2), target: new Vector3(0, 4.1, 0), fov: 58 },
  { name: "Top down", eye: new Vector3(-4, 96, 0), target: new Vector3(-4.01, 0, 0), fov: 42 },
]

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = PCFShadowMap
const eye = new PerspectiveCamera(50, 16 / 9, .1, 260)
function aim(camera: PerspectiveCamera, shot: Shot) {
  camera.position.copy(shot.eye); camera.up.set(0, 1, 0)
  if (shot.name === "Top down") camera.up.set(-1, 0, 0)
  camera.updateProjectionMatrix(); camera.lookAt(shot.target)
}

const main = document.querySelector("main")!, dialog = document.querySelector("dialog")!, nav = dialog.querySelector("nav")!
const only = new URLSearchParams(location.search).get("only")
const size = [960, 540] as const
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", name = "") => { const e = document.createElement(tag); e.textContent = text; e.className = name; return e }

for (const layout of layouts.filter(layout => !only || layout.id === only)) {
  const row = el("section", "", "row"), words = el("div"), stage = build(layout)
  words.append(el("h2", layout.name), el("p", layout.idea), el("p", "Watch for: " + layout.risk), el("p", "From: " + layout.from))
  row.append(words)
  row.id = layout.id
  for (const shot of shots) {
    const button = el("button", "", "shot"), paper = document.createElement("canvas")
    paper.width = size[0]; paper.height = size[1]
    renderer.setSize(...size, false)
    aim(eye, shot)
    // From above, haze only hides the plan.
    const fog = stage.scene.fog
    if (shot.name === "Top down" || shot.name === "Overview") stage.scene.fog = null
    renderer.render(stage.scene, eye)
    stage.scene.fog = fog
    paper.getContext("2d")!.drawImage(renderer.domElement, 0, 0)
    button.append(paper, el("span", shot.name))
    button.setAttribute("aria-label", `${layout.name}, ${shot.name.toLowerCase()}`)
    button.onclick = () => look(stage, shot)
    row.append(button)
  }
  main.append(row)
}

let live: WebGLRenderer | undefined, loop = 0
function look({ scene, flow }: ReturnType<typeof build>, first: Shot) {
  const canvas = dialog.querySelector("canvas")!
  live ??= new WebGLRenderer({ canvas, antialias: true })
  live.shadowMap.enabled = true
  const camera = new PerspectiveCamera(50, innerWidth / innerHeight, .1, 260)
  // Any shot is a starting point: dragging turns around the piano from there.
  let place: ReturnType<typeof startCamera> | undefined, shot = first
  const listening = followPointers(canvas, update => {
    if (!place) {
      const d = shot.eye.clone().sub(new Vector3(0, .7, -.8)), distance = d.length()
      place = { ...startCamera("winter"), yaw: Math.atan2(d.x, d.z), pitch: Math.asin(d.y / distance), distance: Math.min(distance, 18) }
    }
    const next = update(place)
    place = next.firstPerson ? place : next
  })
  nav.replaceChildren()
  const close = el("button", "Back to storyboard")
  close.onclick = () => dialog.close()
  nav.append(close)
  for (const option of shots) { const b = el("button", option.name); b.onclick = () => { shot = option; place = undefined }; nav.append(b) }
  const lines = el("button", "Aurora")
  lines.setAttribute("aria-pressed", String(flow.visible))
  lines.onclick = () => { flow.visible = !flow.visible; lines.setAttribute("aria-pressed", String(flow.visible)) }
  nav.append(lines)
  dialog.onclose = () => { cancelAnimationFrame(loop); listening(); flow.visible = true }
  dialog.showModal()
  const draw = () => {
    live!.setPixelRatio(devicePixelRatio); live!.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    if (place) { const { eye, target } = orbitView(place); camera.up.set(0, 1, 0); camera.fov = 50; camera.near = .1; camera.position.set(...eye); camera.updateProjectionMatrix(); camera.lookAt(...target) } else aim(camera, shot)
    live!.render(scene, camera)
    loop = requestAnimationFrame(draw)
  }
  draw()
}
document.body.dataset.ready = "true"
