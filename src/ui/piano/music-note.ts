import { blend, type Tint } from "../../graphics/palette"
import { move, spring } from "./motion"
import type { SceneObject } from "./petal"

const MOONLIGHT: Tint = [0.47, 0.73, 1]
const WHITE: Tint = [1, 1, 1]
const css = (tint: Tint, alpha = 1) => `rgb(${tint.map((part) => Math.round(part * 255)).join(" ")} / ${alpha})`

/** The origin is the middle of the head, so the note sways on it. The flag trails to one side or the other. */
function shapeOf(trail: number) {
  const shape = new Path2D()
  shape.ellipse(0, 0, 4.9, 3.5, -0.4, 0, Math.PI * 2)
  shape.roundRect(3, -18, 1.6, 17, 0.6)
  const tip = 9.6 + trail * 4.5
  const rise = Math.abs(trail) * 2.2
  shape.moveTo(3.2, -18)
  shape.bezierCurveTo(4.2, -13.4, 11.4 + trail * 2.5, -11.8 - rise, tip, -4.4 - rise)
  shape.bezierCurveTo(9.4 + trail * 2, -8.4 - rise, 6.6, -10.4, 3.2, -11)
  shape.closePath()
  return shape
}

/** A music note in the colour of After Hours' Stems. It stands on its head, and its flag waves when it moves. */
export function musicNote(stemColour: () => Tint | null): SceneObject {
  const turn = spring(0, 60, 5)
  const trail = spring(0, 90, 6)
  let rocking = 0
  return {
    top: 1.6,
    stir(side, hard) {
      turn.speed -= (Math.sign(side) || 1) * 1.9 * hard
      trail.speed += (Math.sign(side) || 1) * 5 * hard
    },
    draw({ pen, unit, speed, up, lift, seconds, plain }) {
      const aloft = Math.max(0, Math.min(1, lift))
      rocking = aloft ? rocking + seconds * 5.5 : 0
      const swing = Math.min(1, aloft * 2.2)
      const rock = Math.sin(rocking) * swing
      const pulled = Math.max(-1, Math.min(1, speed * 0.0016))
      turn.to = pulled * 0.45 + rock * 0.2
      trail.to = -pulled * 1.5 + Math.sin(rocking - 1.2) * swing * 0.35
      let busy = move(turn, seconds, 0.0005)
      busy = move(trail, seconds, 0.0005) || busy
      const size = (unit * 1.5) / 24
      const tint = stemColour() ?? MOONLIGHT
      const shape = shapeOf(Math.max(-1.8, Math.min(1, trail.at)))
      const x = rock * unit * 0.3 - size * 2.6

      if (!plain) {
        // In the shine of the keys below.
        pen.save()
        pen.translate(x, unit * 0.16 + up * 0.5)
        pen.scale(size, size * -0.5)
        pen.rotate(turn.at)
        pen.fillStyle = css(tint, 0.3 * (1 - aloft) ** 2)
        pen.fill(shape)
        pen.restore()
      }

      pen.save()
      pen.translate(x, size * -3.7 - up)
      if (plain) {
        pen.rotate(turn.at)
        pen.scale(size, size)
        pen.lineJoin = "round"
        pen.lineWidth = 5
        pen.strokeStyle = plain.edge
        pen.stroke(shape)
        pen.fillStyle = plain.shape
        pen.fill(shape)
      } else {
        const reach = unit * 1.6
        const middle = unit * -0.45
        const glow = pen.createRadialGradient(size * 2.6, middle, 0, size * 2.6, middle, reach)
        glow.addColorStop(0, css(tint, 0.36))
        glow.addColorStop(1, css(tint, 0))
        pen.fillStyle = glow
        pen.fillRect(size * 2.6 - reach, middle - reach, reach * 2, reach * 2)
        pen.rotate(turn.at)
        pen.scale(size, size)
        const light = pen.createLinearGradient(-3, -18, 3, 4)
        light.addColorStop(0, css(blend(tint, WHITE, 0.8)))
        light.addColorStop(0.6, css(blend(tint, WHITE, 0.5)))
        light.addColorStop(1, css(tint))
        pen.fillStyle = light
        pen.fill(shape)
      }
      pen.restore()
      return busy || aloft > 0
    },
  }
}
