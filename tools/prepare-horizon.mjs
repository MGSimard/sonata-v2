import { execFileSync } from "node:child_process"

// Four overlapping sky paintings in clockwise order starting with sunset,
// then a square painting looking straight up. Bake both hemispheres for
// the lacquered piano, which sees the mirrored sky below the horizon.
const size = 1536
const root = "assets/infinite-horizon/cube"
const run = (args, input) => execFileSync("ffmpeg", ["-loglevel", "error", ...args], { input, maxBuffer: 32 << 20 })
const art = Array.from({ length: 5 }, (_, i) =>
  run(["-i", root + "/" + i + ".png", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"]))
const faces = {
  px: (s,t) => [1,-t,-s], nx: (s,t) => [-1,-t,s],
  py: (s,t) => [s,1,t], ny: (s,t) => [s,-1,-t],
  pz: (s,t) => [s,-t,1], nz: (s,t) => [-s,-t,-1],
}
const mix = (a,b,t) => a + (b-a)*t
function smooth(t) {
  t = Math.max(0,Math.min(1,t))
  return t*t*(3-2*t)
}
function sample(panel,u,v,c) {
  const width = panel === 4 ? 1254 : 2172
  const height = panel === 4 ? 1254 : 724
  const x = Math.max(0,Math.min(width-2, u*(width-1)))
  const y = Math.max(0,Math.min(height-2, v*(height-1)))
  const i = 3*(Math.floor(y)*width+Math.floor(x))+c
  const j = i + width*3
  const pixels = art[panel]
  return mix(mix(pixels[i],pixels[i+3],x%1),mix(pixels[j],pixels[j+3],x%1),y%1)
}
// Sample the same sparse field on both sides of every cube edge.
function stars(x,y,z) {
  if (y < .16) return 0
  const u = x*56, v = y*56, w = z*56
  const key = Math.floor(u)*1103 + Math.floor(v)*503 + Math.floor(w)
  const seed = Math.sin(key*71.174)*14312.61
  const a = seed - Math.floor(seed)
  if (a < .81) return 0
  const dx = u-Math.floor(u)-.22-(a*41%1)*.56
  const dy = v-Math.floor(v)-.22-(a*83%1)*.56
  const dz = w-Math.floor(w)-.22-(a*13%1)*.56
  const r = dx*dx+dy*dy+dz*dz
  return smooth((y-.16)/.25)*(155*Math.exp(-r*185)+21*Math.exp(-r*42))
}

const warm = [1,.78,.58]
const haze = [245,222,243]
for (const [name, direction] of Object.entries(faces)) {
  const rgb = Buffer.alloc(size*size*3)
  for(let row=0;row<size;row++) for(let col=0;col<size;col++){
    const [x,y,z] = direction(2*(col+.5)/size-1,2*(row+.5)/size-1)
    const length = Math.sqrt(x*x+y*y+z*z)
    const h = Math.asin(Math.abs(y)/length)
    const angle = .78 - Math.atan2(-x,-z)
    const sector = angle*2/Math.PI + 4
    const left = Math.floor(sector)%4
    const f = sector%1
    const weight = smooth((f-.39)/.22)
    const top = smooth((h-.35)/.21)
    const glow = Math.exp(-32*(1-Math.cos(angle+.275))-45*(h-.05)**2)
    const mist = Math.exp(-h*48)
    const v = .992 - h/.51
    const star = stars(x/length,Math.abs(y)/length,z/length)
    let gray = 0
    const p = (row*size+col)*3
    for(let c=0;c<3;c++){
      let color = 0
      if(top<1) {
        if(weight<1) color += (1-weight)*sample(left,.5+f*.81,v,c)
        if(weight>0) color += weight*sample((left+1)%4,.5+(f-1)*.81,v,c)
      }
      if(top>0) color = mix(color,sample(4,.5+x/length*.49,.5+z/length*.49,c),top)
      color = mix(color,haze[c],mist*.47) + warm[c]*glow*49 + 18*Math.exp(-h*280) + star
      rgb[p+c] = Math.min(255,Math.round(color))
      gray += rgb[p+c]/3
    }
    for(let c=0;c<3;c++) rgb[p+c] = Math.round(mix(rgb[p+c],gray,.18))
  }
  run(["-f","rawvideo","-pix_fmt","rgb24","-s",size+"x"+size,"-i","-","-quality","97","-y","public/horizon/"+name+".webp"],rgb)
}
