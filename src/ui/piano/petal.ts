import { move, spring } from "./motion"

/** What an object needs to draw itself. The origin is where it rests on the edge of the glass. y points down. */
export interface Moment {
  pen: CanvasRenderingContext2D
  /** One rem, times the size the owner chose. */
  unit: number
  /** Pixels from the left of the piano, and pixels a second. */
  x: number
  speed: number
  /** How far off the edge, in pixels, and from 0 to 1. */
  up: number
  lift: number
  seconds: number
  /** In high contrast mode, the only two colours to use: the shape in one, with an edge in the other. */
  plain: { shape: string; edge: string } | null
}
export interface SceneObject {
  /** Where the number goes, in rem above the edge. */
  top: number
  /** Returns whether it still moves. */
  draw: (moment: Moment) => boolean
  /** A note close by. From -1 at the far left to 1 at the far right, and how hard, from 0 to 1. */
  stir: (side: number, hard: number) => void
}

const BLUSH = [241, 213, 212] as const
const BLOSSOM = [216, 101, 138] as const
const VIOLET = [111, 92, 168] as const
type Color = readonly [number, number, number]
const mix = (a: Color, b: Color, part: number) => a.map((value, i) => value + (b[i]! - value) * part) as unknown as Color
const css = (color: Color, alpha = 1) => `rgb(${color.map((value) => Math.round(value)).join(" ")} / ${alpha})`
const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value))

/** Both halves meet at the crease. The point is where it left the flower, and the notch is at the other end. */
const HALVES = [-1, 1].map((side) => {
  const half = new Path2D()
  half.moveTo(0, 10.5)
  half.bezierCurveTo(side * 3, 9.6, side * 8.2, 5.4, side * 8.2, -1.6)
  half.bezierCurveTo(side * 8.2, -6.8, side * 5, -10.6, side * 1.9, -10.6)
  half.bezierCurveTo(side * 1, -10.6, side * 0.5, -9.4, 0, -8)
  half.closePath()
  return half
}) as [Path2D, Path2D]

/** A petal that fell on the edge of the glass. Held, it floats. Let go, it rocks its way down. */
export function petal(): SceneObject {
  const REST = 1.24
  const turn = spring(0, 70, 6)
  let rocking = 0
  return {
    top: 1.375,
    stir: (side, hard) => void (turn.speed -= (Math.sign(side) || 1) * 2.3 * hard),
    draw({ pen, unit, speed, up, lift, seconds, plain }) {
      const aloft = Math.max(0, Math.min(1, lift))
      // Falling petals swing from side to side, and tilt into each swing.
      rocking += seconds * 6.5
      if (!aloft) rocking = 0
      const rock = Math.sin(rocking) * Math.min(1, aloft * 2.2)
      turn.to = clamp(speed * 0.0016, 1.2) + rock * 0.4
      const busy = move(turn, seconds, 0.0005)
      const size = (unit * 1.5) / 24
      // Lying down it is seen from the side. In the air it turns towards you.
      const open = Math.min(1, Math.abs(turn.at) / 0.7 + aloft * 0.5)
      const flat = 0.58 + 0.42 * open
      const x = rock * unit * 0.3

      if (plain) {
        pen.save()
        pen.translate(x, -unit * 0.22 - up)
        pen.rotate(REST + turn.at)
        pen.scale(size * flat, size)
        pen.lineJoin = "round"
        pen.lineWidth = 6
        pen.strokeStyle = plain.edge
        pen.fillStyle = plain.shape
        for (const half of HALVES) pen.stroke(half)
        for (const half of HALVES) pen.fill(half)
        pen.restore()
        return busy || aloft > 0
      }

      // In the shine of the keys below.
      pen.save()
      pen.translate(x, unit * 0.26 + up * 0.5)
      pen.scale(size, size * -0.5)
      pen.rotate(REST + turn.at)
      pen.scale(flat, 1)
      pen.fillStyle = css(BLOSSOM, 0.32 * (1 - aloft) ** 2)
      for (const half of HALVES) pen.fill(half)
      pen.restore()

      pen.save()
      pen.translate(x, -unit * 0.22 - up)
      const glow = pen.createRadialGradient(0, 0, 0, 0, 0, unit * 1.4)
      glow.addColorStop(0, css(BLOSSOM, 0.36))
      glow.addColorStop(1, css(BLOSSOM, 0))
      pen.fillStyle = glow
      pen.fillRect(-unit * 1.4, -unit * 1.4, unit * 2.8, unit * 2.8)
      pen.rotate(REST + turn.at)
      pen.scale(size * flat, size)
      // Deep where it left the flower, pale at the notch. The half turned away from the light is darker.
      HALVES.forEach((half, i) => {
        const shade = i ? 0.3 - open * 0.14 : 0
        const color = pen.createLinearGradient(0, 10.5, 0, -10.6)
        color.addColorStop(0, css(mix(BLOSSOM, VIOLET, shade)))
        color.addColorStop(0.45, css(mix(mix(BLOSSOM, BLUSH, 0.45), VIOLET, shade)))
        color.addColorStop(1, css(mix(mix(BLOSSOM, BLUSH, 0.86), VIOLET, shade)))
        pen.fillStyle = color
        pen.strokeStyle = color
        pen.lineWidth = 0.3
        pen.fill(half)
        pen.stroke(half)
      })
      pen.restore()
      return busy || aloft > 0
    },
  }
}
