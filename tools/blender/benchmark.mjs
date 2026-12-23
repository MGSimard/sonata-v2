// Run with Vite on port 5173. One fresh page and WebGL context per case.
import { chromium } from "playwright-core"
import { mkdir, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

const dir = fileURLToPath(new URL("../../assets/winter-clearing/trees/blender/benchmark/",import.meta.url))
await mkdir(dir,{recursive:true})
const cases = process.argv.slice(2)
const variants = cases.length ? cases : ["empty","current","candidate","individual"]
if (variants.some(name=>!["empty","current","candidate","individual"].includes(name))) throw Error("Unknown forest variant")
const browser = await chromium.launch({channel:"chrome",args:["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist"]})
const runs = []
async function measure(mode, round) {
  const page = await browser.newPage({viewport:{width:1920,height:1080}})
  const url = "http://localhost:5173/tools/blender/benchmark.html"
  await page.route(url,r=>r.fulfill({contentType:"text/html",body:'<!doctype html><body style="margin:0"><canvas></canvas>'}))
  const errors = []
  page.on("pageerror",e=>errors.push(e.message))
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text())})
  await page.goto(url)
  const app = await page.evaluateHandle(async mode=>{
    const { WinterView } = await import("/tools/old-renderer/winter.ts")
    const { buildScene } = await import("/tools/old-renderer/scene.ts")
    const { startCamera, orbitView, firstPersonView } = await import("/src/graphics/camera.ts")
    const { initial } = await import("/src/graphics/groves.ts")
    const { placedForest } = await import("./clearing.ts")
    const { spruceForest } = await import("/tools/old-renderer/spruces.ts")
    const { treeline } = await import("./treeline.ts")
    const { Group } = await import("three")
    const trees = initial(281).trees
    const canvas = document.querySelector("canvas")
    const view = new WinterView(canvas,buildScene("high","winter"),"high",async (sky,_,renderer)=>{
      if (mode==="empty") return new Group()
      if (mode==="current") return placedForest(sky,trees)
      return (await spruceForest(sky, trees, trees.length, mode==="candidate" ? cards => treeline(renderer, sky, cards) : undefined)).root
    })
    await view.ready
    view.resize(1920,1080)
    view.frame(0)
    const gl = view.gl
    const gpu = gl.getExtension("WEBGL_debug_renderer_info")
    const renderer = gpu ? gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    const camera = startCamera("winter")
    function draw(angle, time=8, distance=camera.distance, seat=false) {
      const {eye,target} = seat ? firstPersonView({...camera,lookPitch:.12}) :
        orbitView({...camera,yaw:camera.yaw-angle,distance})
      view.draw(time,0,eye,target,seat ? null : 0)
    }
    const pixel = new Uint8Array(4)
    const sync = () => gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    draw(0)
    sync()
    return { draw, sync, gl, renderer, canvas }
  }, mode)
  // Let independent character loads finish and shaders warm before the timed orbit.
  await page.waitForTimeout(500)
  if (!round) {
    for (const [name,angle,distance] of [["open",0],["reverse",3],["close",0,4],["seat",0]]) {
      const png = await app.evaluate(({draw,canvas},[name,angle,distance])=>{
        draw(angle,8,distance,name==="seat")
        return canvas.toDataURL().split(",")[1]
      },[name,angle,distance])
      await writeFile(dir+mode+"-"+name+".png",Buffer.from(png,"base64"))
    }
  }
  const result = await app.evaluate(({gl,draw,renderer,sync})=>{
    const frames = 144
    const render = i => draw(i/frames*2*Math.PI,8+i/60)
    for(let i=0;i<frames;i+=4) render(i)
    sync()
    const batches = []
    // No requestAnimationFrame cap. Synchronize once per 12 frames, outside the draw loop.
    for (let start=0;start<frames;start+=12) {
      const before = performance.now()
      for(let i=start;i<start+12;i++) render(i)
      sync()
      batches.push((performance.now()-before)/12)
    }
    // Instrument separately to keep draw wrappers out of the timings.
    let calls=0, triangles=0
    for (const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]) {
      const fn = gl[name]
      gl[name] = function(...args) {
        calls++
        if(args[0]===gl.TRIANGLES) triangles+=(name.includes("Elements")?args[1]:args[2])/3*(name.endsWith("Instanced")?args.at(-1):1)
        return fn.apply(gl,args)
      }
    }
    for(let i=0;i<frames;i+=4) render(i)
    sync()
    if(gl.isContextLost() || gl.getError()!==gl.NO_ERROR) throw Error("WebGL measurement failed")
    const bytes = performance.getEntriesByType("resource").filter(r=>r.name.includes("trees/blender/Spruce-")).reduce((sum,r)=>sum+r.encodedBodySize,0)
    return {renderer,bytes,batches, ms:batches.reduce((a,b)=>a+b)/batches.length,calls:calls/36,triangles:triangles/36}
  })
  if(errors.length) throw Error(errors.join("\n").slice(0,2000))
  console.log(mode,round,result.ms.toFixed(2),"ms",Math.round(result.calls),"calls",Math.round(result.triangles),"triangles",result.bytes,"bytes")
  await page.close()
  return {mode,round,...result}
}
try {
  for(let i=0;i<(cases.length?1:variants.length);i++) {
    for(let j=0;j<variants.length;j++) runs.push(await measure(variants[(j+i)%variants.length],i))
  }
  await writeFile(dir+(cases.length?"trial":"results")+".json",JSON.stringify(runs,null,2))
  console.log(runs[0].renderer)
} finally {await browser.close()}
