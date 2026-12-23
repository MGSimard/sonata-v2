import { move, spring } from "./motion"
import type { SceneObject } from "./petal"

const crystal = new Path2D()
const branch = new Path2D("M0 0V-10 M-3 -8L0 -5L3 -8")
for (let i = 0; i < 6; i++) crystal.addPath(branch, new DOMMatrix().rotate(i * 60))

export function snowflake(): SceneObject {
  const turn = spring(0, 48, 6)
  return {
    top: 1.5,
    stir: (side, hard) => void (turn.speed -= (Math.sign(side) || 1) * 3 * hard),
    draw({ pen, unit, speed, up, lift, seconds, plain }) {
      const aloft = Math.max(0, Math.min(1, lift))
      turn.to = Math.atan(speed / 450) + aloft * Math.PI / 3
      const busy = move(turn, seconds, 0.0005)
      const size = unit / 16
      pen.save()
      pen.lineWidth = 2
      pen.lineCap = "round"
      pen.lineJoin = "round"

      if (plain) {
        pen.translate(0, -unit * 0.55 - up)
        pen.scale(size, size)
        pen.rotate(turn.at)
        pen.lineWidth = 7
        pen.strokeStyle = plain.edge
        pen.stroke(crystal)
        pen.lineWidth = 2.5
        pen.strokeStyle = plain.shape
        pen.stroke(crystal)
        pen.restore()
        return busy
      }

      pen.save()
      pen.translate(0, unit * 0.31 + up * 0.5)
      pen.scale(size, -size * 0.5)
      pen.rotate(turn.at)
      pen.strokeStyle = `rgb(157 212 255 / ${0.32 * (1 - aloft) ** 2})`
      pen.stroke(crystal)
      pen.restore()

      pen.translate(0, -unit * 0.55 - up)
      pen.scale(size, size)
      const ice = pen.createLinearGradient(0, -9, 0, 10)
      ice.addColorStop(0, "#ffffff")
      ice.addColorStop(1, "#91ceff")
      pen.strokeStyle = ice
      pen.shadowColor = "#78bcff"
      pen.shadowBlur = unit * 0.55
      pen.rotate(turn.at)
      pen.stroke(crystal)
      pen.restore()
      return busy
    },
  }
}
