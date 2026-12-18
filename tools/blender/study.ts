import * as T from "three"
import { forest } from "./distance"

const renderer = new T.WebGLRenderer({ canvas: document.querySelector("canvas")!, antialias: true })
renderer.outputColorSpace = T.LinearSRGBColorSpace
const scene = new T.Scene()
scene.background = new T.Color().setRGB(.06, .09, .15)
const camera = new T.OrthographicCamera(-15, 15, 6, -6, .1, 120)
camera.position.set(0, 5, 0)
const bg = document.createElement("canvas")
bg.width = bg.height = 64
const ctx = bg.getContext("2d")!
ctx.fillStyle = "#101727"
ctx.fillRect(0, 0, 64, 64)
const environment = new T.CubeTexture(Array(6).fill(bg))
environment.needsUpdate = true
const stands = [-11.25,-3.75,3.75,11.25].map((x,i) => ({
  x, y: 0, z: -40, height: 10, yaw: 0, layout: i >> 1,
}))
scene.add(await forest(environment, [stands[0]!,stands[2]!], [stands[1]!,stands[3]!]))
renderer.render(scene,camera)
document.body.dataset.ready = "true"
