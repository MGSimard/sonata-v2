// With Vite running, capture the same motion in a fresh Chrome context per run.
import { chromium } from "playwright-core"
import { mkdir, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

const label = process.argv[2] ?? "runtime"
if (!/^[a-z0-9-]+$/i.test(label)) throw new Error("Expected a plain capture name")
const dir = fileURLToPath(new URL(`../../assets/winter-clearing/trees/blender/${label}/`,import.meta.url))
await mkdir(dir,{recursive:true})
const browser = await chromium.launch({channel:"chrome",args:["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist"]})
try {
  const page = await browser.newPage({viewport:{width:1600,height:900}})
  page.on("pageerror",e=>console.error(e))
  page.on("console",m=>{if(m.type()==="error")console.error(m.text().slice(0,500))})
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const stats = window.sceneStats = {calls:0, triangles:0}
    for (const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]) {
      const draw = gl[name]
      gl[name] = function(...args) {
        stats.calls++
        if (args[0] === this.TRIANGLES) stats.triangles += (name.includes("Elements")?args[1]:args[2]) / 3 * (name.endsWith("Instanced") ? args.at(-1) : 1)
        return draw.apply(this,args)
      }
    }
  })
  const open = async name => {
    await page.goto("http://localhost:5173/tools/blender/"+name+".html",{timeout:90000})
    await page.waitForSelector("body[data-ready]",{timeout:90000})
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  }
  await open("forest")
  const setup = await page.evaluate(()=>({
    ...window.sceneStats, readyMs:Math.round(performance.now()),
    trees:document.querySelector("#count").textContent,
    bytes:performance.getEntriesByType("resource").filter(r=>r.name.includes("trees/blender/")).reduce((n,r)=>n+r.encodedBodySize,0),
  }))
  console.log(setup)
  const shots = async name => page.locator("canvas").first().screenshot({path:dir+name+".png"})
  await shots("open")
  const motion = await page.evaluate(async () => {
    const canvas = document.querySelector("#winter")
    const gl = canvas.getContext("webgl2")
    const stats = window.sceneStats
    const frames = []
    // Synchronize the GPU before stopping the clock. The editor draws on demand.
    for(let i=0;i<30;i++){
      await new Promise(resolve=>requestAnimationFrame(resolve))
      stats.calls=stats.triangles=0
      const start = performance.now()
      document.querySelector(i%2 ? "[data-view=open]" : "[data-view=right]").click()
      await new Promise(resolve=>requestAnimationFrame(()=>{
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
        resolve()
      }))
      frames.push({...stats,ms:performance.now()-start})
    }
    return {width:canvas.width,height:canvas.height,frames}
  })
  const measured = motion.frames.slice(4)
  for (const field of ["calls","triangles","ms"]) console.log(field,measured.reduce((a,b)=>a+b[field],0)/measured.length)
  await writeFile(dir+"frames.json",JSON.stringify({setup,...motion},null,2))
  await page.click("[data-view=right]")
  await page.waitForTimeout(450)
  await shots("reverse")
  await open("surface")
  for(const id of ["front","turn","detail","base"]) {
    await page.click("#"+id)
    await shots(id)
  }
  await open("family")
  await page.screenshot({path:dir+"lineup.png", fullPage:true})
} finally { await browser.close() }
