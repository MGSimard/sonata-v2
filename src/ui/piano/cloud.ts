import { move, spring } from "./motion"
import type { SceneObject } from "./petal"

const KEY = "#101c33"
/** Three lobes and a long tail, on a base that is never quite straight. */
const body = new Path2D("M-13.7 4.7C-10.2 4.5 -6 3.9 -6.8 1.1")
body.arc(-3.7, -0.2, 3.3, 2.75, 5.17)
body.arc(2.8, -3.9, 5.1, 3, 6.43)
body.arc(9.7, 0.3, 3.9, -2.07, 1.25)
body.bezierCurveTo(8.7, 4.7, 5.8, 3.7, 2.3, 4.1)
body.bezierCurveTo(-1.8, 4.6, -5.7, 5.5, -13.7, 4.7)

/** The line between two lobes runs on into the cloud, winds up and thins out, as the Scene's clouds are cut. */
function hook(x: number, y: number, angle: number, long: number) {
  const path = new Path2D(), back: [number, number][] = [], steps = 30
  for (let i = 0; i <= steps; i++) {
    const along = i / steps, half = 0.55 * (1 - along) ** 0.7 + 0.12
    path.lineTo(x + Math.sin(angle) * half, y - Math.cos(angle) * half)
    back.unshift([x - Math.sin(angle) * half, y + Math.cos(angle) * half])
    angle += (0.22 + 1.05 * along ** 1.6) * (long / steps)
    x += Math.cos(angle) * (long / steps)
    y += Math.sin(angle) * (long / steps)
  }
  for (const point of back) path.lineTo(...point)
  path.closePath()
  return path
}
const hooks = new Path2D()
hooks.addPath(hook(-2.25, -3.16, 0.46, 9))
hooks.addPath(hook(7.84, -3.13, 1.72, 7.5))

/** A scrap of Answering Hills' sea of clouds. It trails behind when it moves, and a note close by puffs it up. */
export function cloud(): SceneObject {
  const turn = spring(0, 60, 6)
  const trail = spring(0, 70, 9)
  const puff = spring(0, 130, 7)
  let rocking = 0
  return {
    top: 1.35,
    stir(side, hard) {
      turn.speed -= (Math.sign(side) || 1) * 0.9 * hard
      puff.speed += 2.2 * hard
    },
    draw({ pen, unit, speed, up, lift, seconds, plain }) {
      const aloft = Math.max(0, Math.min(1, lift))
      rocking = aloft ? rocking + seconds * 5 : 0
      const rock = Math.sin(rocking) * Math.min(1, aloft * 2.2)
      trail.to = Math.max(-0.55, Math.min(0.55, speed * 0.0011))
      turn.to = trail.to * 0.22 + rock * 0.12
      let busy = move(turn, seconds, 0.0005)
      busy = move(trail, seconds, 0.0005) || busy
      busy = move(puff, seconds, 0.0005) || busy
      const size = (unit * 1.5) / 24
      const x = rock * unit * 0.3
      const wide = 1 + Math.abs(trail.at) * 0.3 - puff.at * 0.4
      const tall = 1 - Math.abs(trail.at) * 0.16 + puff.at

      if (!plain) {
        // In the shine of the keys below.
        pen.save()
        pen.translate(x, unit * 0.25 + up * 0.5)
        pen.scale(size * wide, size * -0.5 * tall)
        pen.transform(1, 0, trail.at, 1, 0, 0)
        pen.fillStyle = `rgb(253 235 207 / ${0.3 * (1 - aloft) ** 2})`
        pen.fill(body)
        pen.restore()
      }

      pen.save()
      pen.translate(x, -unit * 0.42 - up)
      pen.rotate(turn.at)
      pen.scale(size * wide, size * tall)
      pen.transform(1, 0, trail.at, 1, 0, 0)
      pen.lineJoin = "round"
      if (plain) {
        pen.lineWidth = 6
        pen.strokeStyle = plain.edge
        pen.stroke(body)
        pen.fillStyle = plain.shape
        pen.fill(body)
      } else {
        // The line is heavier underneath.
        pen.fillStyle = pen.strokeStyle = KEY
        pen.lineWidth = 1.7
        pen.stroke(body)
        pen.translate(0.2, 0.55)
        pen.fill(body)
        pen.translate(-0.2, -0.55)
        // Wiped by hand from bare paper to blush, as the printer shades a block.
        const ink = pen.createLinearGradient(0, -4, 0, 5)
        ink.addColorStop(0, "#fff3dc")
        ink.addColorStop(0.45, "#fddfc0")
        ink.addColorStop(1, "#f2906b")
        pen.fillStyle = ink
        pen.fill(body)
        pen.fillStyle = KEY
        pen.fill(hooks)
      }
      pen.restore()
      return busy || aloft > 0
    },
  }
}
