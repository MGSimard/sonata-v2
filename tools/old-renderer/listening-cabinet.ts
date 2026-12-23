import {
  BoxGeometry, type BufferGeometry, Color, CylinderGeometry, InstancedMesh, LatheGeometry, type Material, Matrix4, Vector2,
} from "three"
import { DISPLAY, NICHE } from "../../src/graphics/after-hours-place"

const { left, counter, top, boards, thickness } = NICHE
const width = (DISPLAY.end - left) / DISPLAY.doors
const middle = boards[0] + thickness, upper = boards[1] + thickness
const brass = 0xb38a51, black = 0x241d19, cream = 0xe3cfaa, silver = 0xb0a699
const colours = [0x613021, 0x352725, 0x8c6941, 0x343b35, 0x713527, 0x463c32, 0xa89470]

/** Each group sits tangent to the curved wall at its own station. Dimensions in metres. */
export function cabinetContents(finish: Material, pilot: Material) {
  const parts: { mesh: InstancedMesh, u: number, y: number, d: number }[] = []
  const cube = new BoxGeometry(), cylinder = new CylinderGeometry(1, 1, 1, 48)
  function place(u: number, y: number, d: number) {
    const boxes: Matrix4[] = [], colours: number[] = [], knobs: Matrix4[] = [], metal: number[] = []
    function add(shape: BufferGeometry, matrices: Matrix4[], tints: number[], material = finish) {
      if (!matrices.length) return
      const mesh = new InstancedMesh(shape, material, matrices.length)
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, new Color(tints[i]!))
      })
      parts.push({ mesh, u, y, d })
    }
    function box(x: number, h: number, z: number, w: number, height: number, depth: number, tint: number, angle = 0) {
      const m = new Matrix4().makeRotationZ(angle)
      m.multiply(new Matrix4().makeScale(w, height, depth)).setPosition(x, h, z)
      boxes.push(m)
      colours.push(tint)
    }
    function disc(x: number, h: number, z: number, r: number, depth: number, tint: number) {
      knobs.push(new Matrix4().makeRotationX(Math.PI / 2).multiply(new Matrix4().makeScale(r, depth, r)).setPosition(x, h, z))
      metal.push(tint)
    }
    function done() {
      add(cube, boxes, colours)
      add(cylinder, knobs, metal)
    }
    return { box, disc, add, done }
  }

  // Fine dark stiles and a brass grip at the meeting edge of each curved pane.
  for (let i = 0; i <= DISPLAY.doors; i++) {
    const post = place(left + width * i, counter, 0)
    post.box(0, (top-counter)/2, .003, .018, top-counter, .012, black)
    post.box(.004, (top-counter)/2, .01, .003, top-counter, .003, brass)
    post.done()
    if (i === 0) continue
    const pull = place(left + width * i - .037, middle + .112, 0)
    for (const h of [-.057, .057]) pull.box(0, h, .015, .009, .011, .03, brass)
    pull.box(0, 0, .032, .009, .138, .009, brass)
    pull.done()
  }

  // Cloth-bound scores, with foil rules on the spines and pale page blocks.
  function scores(u: number, y: number, count: number, flat = false) {
    const { box, done } = place(u, y, .216)
    let offset = flat ? 0 : -count * .022
    for (let i = 0; i < count; i++) {
      const w = .036 + .004 * (i % 5), h = .273 + .014 * ((i * 7 + count) % 4)
      const tint = colours[(i + count) % colours.length]!
      const x = flat ? .009 * Math.cos(i * 3.1) : offset + w / 2, z = .005 * Math.sin(5*i)
      const centre = flat ? offset + w / 2 : h / 2
      box(x, centre, z, flat ? h : w, flat ? w : h, .211, tint)
      box(x, centre, z - .006, flat ? h+.002 : w-.006, flat ? w-.006 : h+.002, .204, cream)
      for (const t of [.07, .1, .78, .92]) {
        box(x + (flat ? h * (t-.5) : 0), flat ? centre : t*h, z + .106, flat ? .003 : w - .004, flat ? w-.005 : .003, .001, brass)
      }
      offset += w + .001
    }
    done()
    return y + offset - .001
  }

  // The walls of the pots return at the mouth so the lip catches the shelf light.
  function vessel(u: number, y: number, w: number, h: number, tint: number, bowl = false) {
    const profile = bowl
      ? [[0,0],[.43,0],[.45,.13],[.63,.24],[.84,.52],[.97,.83],[1,1],[.96,1],[.81,.63],[.52,.35],[0,.24]]
      : [[0,0],[.58,0],[.59,.04],[.71,.066],[.92,.19],[1,.32],[.99,.45],[.9,.55],[.68,.67],[.38,.76],
         [.31,.805],[.29,.96],[.32,.98],[.32,1],[.25,1],[.24,.80],[0,.7]]
    const shape = new LatheGeometry(profile.map(([r, v]) => new Vector2(r! * w/2, v! * h)), 56)
    place(u, y, .209).add(shape, [new Matrix4()], [tint])
  }

  const a = left + width/2, b = a + width, c = b + width
  scores(a-.115, upper, 8)
  scores(a+.174, upper, 3, true)
  vessel(b+.036, upper, .222, .353, cream)
  vessel(b+.214, upper, .114, .165, 0x835237)
  vessel(c+.063, upper, .322, .108, brass, true)
  vessel(a+.008, scores(a+.008, middle, 2, true), .193, .092, 0xba9464, true)
  scores(b-.127, middle, 9)
  scores(b+.106, middle, 2)
  vessel(c+.123, middle, .154, .289, 0xb4683c)
  vessel(c-.07, middle, .194, .146, cream)
  scores(a-.103, counter, 8)
  scores(c-.11, counter, 3, true)
  scores(c+.159, counter, 4)

  // A compact open-reel tape machine, with two three-spoke reels above the transport controls.
  const deck = place(b, counter, .228)
  for (const x of [-.164,.164]) deck.box(x,.009,0,.047,.018,.184,black)
  deck.box(0,.177,0,.43,.322,.214,0x71422d)
  deck.box(0,.177,.109,.403,.32,.01,silver)
  deck.box(0,.229,.115,.401,.211,.006,0x393430)
  for (const x of [-.099,.099]) {
    deck.disc(x,.232,.124,.09,.014,black)
    deck.disc(x,.232,.134,.088,.008,silver)
    deck.disc(x,.232,.139,.022,.006,black)
    deck.disc(x,.232,.148,.011,.016,brass)
    for (let j = 0; j < 3; j++) {
      const angle = 2*Math.PI*j/3 + x*5
      deck.disc(x+.052*Math.cos(angle), .232+.052*Math.sin(angle), .139, .024,.003,black)
    }
    deck.disc(x*1.58,.069,.126,.024,.022,black)
    deck.disc(x*1.58,.069,.139,.021,.006,silver)
    deck.box(x*.52,.09,.116,.079,.044,.008,black)
  }
  deck.add(cube, [-.051,.051].map(x => new Matrix4().makeScale(.068,.031,.003).setPosition(x,.09,.121)), [cream,cream], pilot)
  deck.box(0,.148,.132,.113,.046,.034,black)
  deck.box(0,.154,.151,.106,.022,.007,silver)
  for (let i = -3; i <= 3; i++) deck.box(i*.022,.046,.124,.018,.011,.022,black)
  deck.done()
  return parts
}
