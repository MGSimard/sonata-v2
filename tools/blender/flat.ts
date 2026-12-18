import * as T from "three"
import { spruces } from "../../src/graphics/pines"
import { forest } from "./distance"

// The prop strip uses one model unit per 575 px. Keep both roots on the
// identical pixel even when the visible tips fall short of the guide.
const m = 10 / 575
const camera = new T.OrthographicCamera(-220*m, 200*m, 610*m, -30*m, .1, 60)
camera.position.z = 12
const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
renderer.setSize(420,640)
renderer.setClearColor(0,0)
renderer.outputColorSpace = T.LinearSRGBColorSpace
const bg = document.createElement("canvas")
bg.width = bg.height = 64
const ctx = bg.getContext("2d")!
ctx.fillStyle = "#0b0e14"
ctx.fillRect(0,0,64,64)
const environment = new T.CubeTexture(Array(6).fill(bg))
environment.needsUpdate = true

function save(tree: T.Object3D, name: string) {
  const scene = new T.Scene()
  scene.add(tree)
  renderer.render(scene,camera)
  const img = new Image()
  img.src = renderer.domElement.toDataURL()
  img.id = img.alt = name
  document.body.append(img)
}

const existing = spruces(new T.Texture(), [[0,0,0,10]], [[1,0]])
existing.material.uniforms.environment!.value = environment
save(existing, "code")
save(await forest(environment, [{ x:0, y:0, z:0, height:10, yaw:0, layout:0 }], []), "blender")
document.body.dataset.ready = "true"
