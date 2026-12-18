import { dress } from "../../src/graphics/spruce-material"
import * as T from "three"
import { models } from "./distance"
import { KEY, groundHeight } from "../../src/graphics/winter-place"

const canvas = document.querySelector("canvas")!
const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const scene = new T.Scene()
const camera = new T.OrthographicCamera(-7.5, 7.5, 5.625, -5.625, .1, 65)
const key = new T.DirectionalLight()
key.target.position.y = 4
key.castShadow = true
key.shadow.mapSize.set(3072, 3072)
Object.assign(key.shadow.camera, { left: -10, right: 10, bottom: -10, top: 10, near: .1, far: 36 })
key.shadow.normalBias = .012
key.shadow.bias = -.00012
key.shadow.radius = 3
const rim = new T.DirectionalLight(0xffc39d)
rim.position.set(-6, 4, -5)
scene.add(key, key.target, rim)

// Replace this neutral cubemap with the live environment on scene integration.
const sky = document.createElement("canvas")
sky.width = sky.height = 64
const ctx = sky.getContext("2d")!
ctx.fillStyle = "#18253e"
ctx.fillRect(0, 0, 64, 64)
const environment = new T.CubeTexture(Array(6).fill(sky))
environment.needsUpdate = true
const winter = { value: false }
const source = new URLSearchParams(location.search).has("source")
const trees = (await models(source)).slice(0,2).map((tree, i) => {
  const x = i ? 3.75 : -3.75
  tree.position.set(x, groundHeight(x, 0), 0)
  tree.scale.setScalar(10)
  tree.traverse(obj => {
    if (obj instanceof T.Mesh) {
      obj.castShadow = obj.receiveShadow = true
      dress(obj.material, environment, winter)
    }
  })
  scene.add(tree)
  return tree
})
const floor = new T.Mesh(new T.PlaneGeometry(90, 90), new T.MeshStandardMaterial({ color: 0x69728a, roughness: 1 }))
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
floor.material.onBeforeCompile = shader => {
  shader.uniforms.winter = winter
  shader.fragmentShader = "uniform bool winter;\n" + shader.fragmentShader.replace(
    "#include <opaque_fragment>", `
      vec3 world = (vec4(-vViewPosition, 1.) * viewMatrix).xyz + cameraPosition;
      vec2 d = vec2(abs(world.x)-3.75, world.z);
      float pool = exp(-dot(d,d)*.105);
      float contact = 1. - .82*exp(-dot(d,d)*3.);
      vec3 shadow = winter ? vec3(.006,.010,.021) : vec3(.009,.011,.019);
      outgoingLight = contact*(shadow + pool*(outgoingLight*vec3(.29,.47,.85) + shadow));
      #include <opaque_fragment>
    `
  )
}
scene.add(floor, new T.HemisphereLight(0x485372, 0x171b2b, .35))

let angle = 0
let focus: "pair" | "detail" | "base" = "pair"
function draw() {
  const dark = winter.value
  for (const tree of trees) tree.rotation.y = angle
  const close = focus !== "pair"
  const target = focus === "base" ? new T.Vector3(-3.75, .98, 0)
    : close ? new T.Vector3(-4.28, 3.62, .2) : new T.Vector3(0, 4.84, 0)
  camera.position.copy(target).add(new T.Vector3(0, close ? 1.1 : 3.15, 18))
  camera.lookAt(target)
  camera.zoom = focus === "base" ? 4.6 : close ? 2.95 : 1
  camera.updateProjectionMatrix()
  document.querySelector("footer")!.style.visibility = close ? "hidden" : "visible"
  key.position.set(...KEY).multiplyScalar(18).add(key.target.position)
  if (!dark) key.position.set(-9, 16, 7)
  key.color.set(dark ? 0xb4c8ff : 0xffe1db)
  key.intensity = dark ? .56 : 1.95
  rim.intensity = dark ? 0 : 1.25
  scene.background = new T.Color(dark ? 0x0c1423 : 0x111620)
  scene.fog = new T.Fog(scene.background, 19.8, 28)
  renderer.render(scene, camera)
}
function view(degrees: number, crop: typeof focus = "pair") {
  angle = degrees * Math.PI / 180
  focus = crop
  draw()
}
document.getElementById("front")!.onclick = () => view(0)
document.getElementById("turn")!.onclick = () => view(45)
document.getElementById("detail")!.onclick = () => view(0, "detail")
document.getElementById("base")!.onclick = () => view(0, "base")
const night = document.getElementById("night")!
night.onclick = () => {
  winter.value = !winter.value
  night.ariaPressed = String(winter.value)
  draw()
}
canvas.onpointerdown = event => canvas.setPointerCapture(event.pointerId)
canvas.onpointermove = event => {
  if (!canvas.hasPointerCapture(event.pointerId)) return
  angle += event.movementX * 5 / canvas.clientWidth
  draw()
}
draw()
document.body.dataset.ready = "true"
