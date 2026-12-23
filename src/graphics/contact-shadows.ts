import { BANQUETTE, CASE, CONSOLE, CORNER, corner, type Plan, TABLE, TEA_TABLE, WALLS } from "./after-hours-place"
import seatPlan from "./banquette.json"
import { BENCH, benchCentre } from "./bench"
import tablePlan from "./lamp-table.json"

/** Where the contact shadows are mapped on the floor, in x and z, and how many map texels make a metre. */
export const CONTACT = { x: WALLS.back - .2, z: WALLS.shelves - .2, width: WALLS.front - WALLS.back + .4, depth: WALLS.curtains - WALLS.shelves + .4, perMetre: 64 }

/** Soft shadow where things stand on the floor, drawn once from their footprints. `hems` are points where the curtains touch it. Red is how much light still reaches the floor. */
export function contactShadows(hems: Iterable<Plan>) {
  const wide = Math.round(CONTACT.width * CONTACT.perMetre), deep = Math.round(CONTACT.depth * CONTACT.perMetre)
  const field = (draw: (fill: (path: readonly Plan[]) => void, disc: (x: number, z: number, r: number) => void) => void, blur: number) => {
    const canvas = new OffscreenCanvas(wide, deep), context = canvas.getContext("2d", { willReadFrequently: true })!
    const px = (x: number, z: number) => [(x - CONTACT.x) * CONTACT.perMetre, (z - CONTACT.z) * CONTACT.perMetre] as const
    context.fillStyle = "#fff"
    draw(path => {
      context.beginPath()
      path.forEach(([x, z], i) => (i ? context.lineTo(...px(x, z)) : context.moveTo(...px(x, z))))
      context.fill()
    }, (x, z, r) => {
      context.beginPath()
      context.arc(...px(x, z), r * CONTACT.perMetre, 0, Math.PI * 2)
      context.fill()
    })
    const data = context.getImageData(0, 0, wide, deep).data
    let values = new Float32Array(wide * deep)
    for (let i = 0; i < values.length; i++) values[i] = data[i * 4 + 3]! / 255
    // Three box blurs come close to a gaussian.
    const radius = Math.max(1, Math.round(blur * CONTACT.perMetre))
    for (let pass = 0; pass < 3; pass++) {
      for (const [step, count, lines, stride] of [[1, wide, deep, wide], [wide, deep, wide, 1]] as const) {
        const next = new Float32Array(values.length)
        for (let line = 0; line < lines; line++) {
          const start = line * stride
          let sum = 0
          for (let k = -radius; k <= radius; k++) sum += values[start + Math.min(count - 1, Math.max(0, k)) * step]!
          for (let k = 0; k < count; k++) {
            next[start + k * step] = sum / (radius * 2 + 1)
            sum += values[start + Math.min(count - 1, k + radius + 1) * step]! - values[start + Math.max(0, k - radius) * step]!
          }
        }
        values = next
      }
    }
    return values
  }
  const innerRadius = 1 - seatPlan.depth / seatPlan.radius
  const footprint = [...BANQUETTE, ...BANQUETTE.map(([x, z]) => [
    seatPlan.x + (x - seatPlan.x) * innerRadius, seatPlan.z + (z - seatPlan.z) * innerRadius,
  ] as const).reverse()]
  const under = field((fill, disc) => {
    // The lamp is behind the bench. Let the shadow fall towards the tail.
    fill(CASE.map(([x, z]) => [x + .17, z - .13]))
    const seat = { x: BENCH.width / 2, z: BENCH.depth / 2, middle: benchCentre() }
    fill([[-seat.x, seat.middle - seat.z], [seat.x + .06, seat.middle - seat.z], [seat.x + .06, seat.middle + seat.z], [-seat.x, seat.middle + seat.z]])
    disc(0, .32, .31)
    fill(footprint)
    disc(TABLE[0], TABLE[1], tablePlan.radius)
    disc(TEA_TABLE.x, TEA_TABLE.z, TEA_TABLE.radius)
    const { x, z, halfWidth: w, halfDepth: d } = CONSOLE
    fill([[x - d, z - w], [x + d, z - w], [x + d, z + w], [x - d, z + w]])
  }, .165)
  const feet = field((fill, disc) => {
    fill(footprint)
    for (const [x, z] of [[.665, -.173], [-.689, -.17], [-.337, -2.383]] as const) disc(x, z, .1)
    disc(.023, -.2, .08)
    for (const x of [-1, 1]) for (const z of [-1, 1]) disc(x * BENCH.legs[0], benchCentre() + z * BENCH.legs[1], .07)
    // His left foot is flat. His right one stands on its heel, with the sole on the pedal.
    for (const [x, z, r] of [[-.12, .22, .08], [-.135, .13, .08], [-.15, .05, .07], [.105, .15, .08]] as const) disc(x, z, r)
    disc(TABLE[0], TABLE[1], tablePlan.foot)
    disc(TEA_TABLE.x, TEA_TABLE.z, TEA_TABLE.foot)
    for (const side of [-1, 1]) disc(CONSOLE.x, CONSOLE.z + side * CONSOLE.legOffset, CONSOLE.foot)
    // Trace the actual scalloped hems. Only the velvet reaches the floor.
    for (const [x, z] of hems) disc(x, z, .036)
  }, .033)
  const near = field(fill => {
    // The floor darkens toward every wall and the shelving.
    const edge = .12
    fill([[WALLS.front + 1, WALLS.curtains - edge], [WALLS.back - 1, WALLS.curtains - edge], [WALLS.back - 1, WALLS.curtains + 1], [WALLS.front + 1, WALLS.curtains + 1]])
    fill([[WALLS.back + edge, WALLS.curtains + 1], [WALLS.back - 1, WALLS.curtains + 1], [WALLS.back - 1, WALLS.shelves - 1], [WALLS.back + edge, WALLS.shelves - 1]])
    fill([[WALLS.front + 1, WALLS.shelves + edge], [WALLS.back - 1, WALLS.shelves + edge], [WALLS.back - 1, WALLS.shelves - 1], [WALLS.front + 1, WALLS.shelves - 1]])
    fill([[WALLS.front - edge, WALLS.curtains + 1], [WALLS.front + 1, WALLS.curtains + 1], [WALLS.front + 1, WALLS.shelves - 1], [WALLS.front - edge, WALLS.shelves - 1]])
    const reach = .14
    fill([...corner().map(([x, z]) => [CORNER.x + (x - CORNER.x) * (CORNER.radius - reach) / CORNER.radius, CORNER.z + (z - CORNER.z) * (CORNER.radius - reach) / CORNER.radius] as const),
      [WALLS.front, WALLS.shelves + edge], [WALLS.front, WALLS.shelves - 1], [WALLS.back - 1, WALLS.shelves - 1], [WALLS.back - 1, CORNER.z]])
  }, .3)
  const bytes = new Uint8Array(wide * deep * 4)
  for (let i = 0; i < wide * deep; i++) {
    const open = (1 - .915 * under[i]!) * (1 - .97 * feet[i]!) * (1 - .7 * near[i]!)
    bytes[i * 4] = open * 255
    bytes[i * 4 + 3] = 255
  }
  return { bytes, wide, deep }
}
