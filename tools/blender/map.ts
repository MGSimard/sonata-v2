import { groundHeight, LANTERNS } from "../../src/graphics/winter-place"
import { inner, outer, type Tree, type Point } from "./groves"

const span = 162
const tau = Math.PI*2

// Opening camera looks up the page. Map right is world -Z, down is +X.
export function plantingMap(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!
  const size = canvas.width, unit = size/span
  const terrain = document.createElement("canvas")
  terrain.width = terrain.height = size
  const base = terrain.getContext("2d")!
  const pixels = base.createImageData(size,size)
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const u = (y-size/2)/unit, v = (size/2-x)/unit
    const h = groundHeight(u,v)
    const contour = Math.max(0, 1-Math.abs(h-Math.round(h))/.038)
    const tone = h*.69 + (h > .3 ? contour*15 : 0) + (Math.hypot(u,v)>outer ? -6 : 0)
    const i = 4*(y*size+x)
    pixels.data[i] = 17+tone
    pixels.data[i+1] = 32+tone
    pixels.data[i+2] = 39+tone
    pixels.data[i+3] = 255
  }
  base.putImageData(pixels,0,0)
  base.translate(size/2,size/2)
  base.scale(unit,unit)
  for (let i=-80; i<=80; i+=20) {
    base.beginPath()
    base.moveTo(i,-81); base.lineTo(i,81)
    base.moveTo(-81,i); base.lineTo(81,i)
    base.lineWidth = .15
    base.strokeStyle = "#b0d1cd21"
    base.stroke()
  }
  function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, line?: string) {
    c.beginPath(); c.arc(x,y,r,0,tau)
    c.fillStyle = fill; c.fill()
    if (line) { c.strokeStyle = line; c.stroke() }
  }
  base.lineWidth = .3
  circle(base,0,0,outer,"transparent","#90b6bc40")
  base.setLineDash([1,1.2])
  circle(base,0,0,inner,"#253239","#ffc99288")
  base.setLineDash([])
  for (const [x,,z] of LANTERNS) circle(base,-z,x,.49,"#ffca82")
  const plot = document.createElement("canvas")
  plot.width = plot.height = size
  const c = plot.getContext("2d")!
  c.translate(size/2,size/2)
  c.scale(unit,unit)
  function plant(trees: Tree[]) {
    c.drawImage(terrain,-span/2,-span/2,span,span)
    for (const t of [...trees].sort((a,b) => a.height-b.height)) {
      const r = Math.max(.95,t.height*(t.breadth ?? 1)*.22)
      c.save()
      c.translate(-t.z,t.x)
      circle(c,.4,.58,r,"#07151bcc")
      c.rotate(t.yaw)
      const g = c.createRadialGradient(-r*.21,-r*.23,0,0,0,r)
      g.addColorStop(0,t.height>14 ? "#b4e2ce" : "#76b19e")
      g.addColorStop(.42,t.layout ? "#458c83" : "#548882")
      g.addColorStop(1,"#214449")
      c.beginPath()
      for (let j=0;j<20;j++) {
        const l = j%2 ? .69*r : r*(.92+.085*Math.sin(j*4.2+t.yaw))
        c.lineTo(l*Math.cos(j*tau/20),l*Math.sin(j*tau/20))
      }
      c.closePath()
      c.fillStyle = g; c.fill()
      c.strokeStyle = "#a4dbcd66"; c.lineWidth = .16; c.stroke()
      c.restore()
    }
    c.lineWidth = .5
    for (const t of trees) if (t.pinned) {
      circle(c,-t.z,t.x,Math.max(2,t.height*(t.breadth ?? 1)*.24),"#ffc37933","#ffc379")
      circle(c,-t.z,t.x,.75,"#ffdc95")
    }
  }
  function draw(eye: readonly number[], target: readonly number[], fov: number, cursor?: Point, radius=0, erase=false) {
    ctx.drawImage(plot,0,0)
    ctx.save()
    ctx.translate(size/2,size/2)
    ctx.scale(unit,unit)
    const x = -eye[2]!, y = eye[0]!
    const a = Math.atan2(target[0]!-y,-target[2]!-x)
    const gradient = ctx.createRadialGradient(x,y,0,x,y,78)
    gradient.addColorStop(0,"#ffda9b42"); gradient.addColorStop(1,"#ffcc8000")
    ctx.beginPath(); ctx.moveTo(x,y); ctx.arc(x,y,78,a-fov,a+fov); ctx.closePath()
    ctx.fillStyle = gradient; ctx.fill()
    ctx.strokeStyle = "#eec58477"; ctx.lineWidth = .31
    for (const b of [a-fov,a+fov]) {
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+Math.cos(b)*78,y+Math.sin(b)*78); ctx.stroke()
    }
    circle(ctx,0,0,1.3,"#ffdea0")
    circle(ctx,x,y,1.62,"#f7c48c","#282a2a")
    if (cursor) {
      ctx.lineWidth = .5
      circle(ctx,-cursor.z,cursor.x,radius,erase ? "#ff927b33" : "#bae7d82a",erase ? "#ffab90" : "#d6fff1")
    }
    ctx.restore()
  }
  function point(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    return { x:((e.clientY-r.top)/r.height-.5)*span, z:(.5-(e.clientX-r.left)/r.width)*span }
  }
  return { draw, plant, point }
}
