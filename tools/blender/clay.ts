// Isolated Vite entry. The winter scene's other assets stay unloaded during review.
import * as T from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { KEY, LAMP, groundHeight } from "../../src/graphics/winter-place"

const canvas = document.querySelector("canvas")!
const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const scene = new T.Scene()
const camera = new T.OrthographicCamera(-7.68, 7.68, 5.76, -5.76, .1, 80)
camera.position.set(0, 8.2, 18)
camera.lookAt(0, 4.9, 0)
const key = new T.DirectionalLight(0xfff7ed, 2.5)
key.position.set(-9, 17, 7)
key.target.position.y = 4
key.castShadow = true
key.shadow.mapSize.set(2048, 2048)
Object.assign(key.shadow.camera, { left: -10, right: 10, bottom: -10, top: 10, near: .1, far: 38 })
key.shadow.normalBias = .017
key.shadow.radius = 3
const fill = new T.HemisphereLight(0xe5efff, 0x8b909a, .9)
const rim = new T.DirectionalLight(0xb8d8ff, 2)
rim.position.set(4, 4, -6)
scene.add(key, key.target, fill, rim)

// A rough night for judging the masses: the sky's glow, the lantern's warmth and the air in between.
const NIGHT = `
uniform highp samplerCube environment;
const vec3 SKYGLOW = vec3(.035,.050,.110), WARM = vec3(.9748,.4017,.1635);
const vec4 LANTERN = vec4(${LAMP.map(v => v.toFixed(3)).join(",")});
vec3 toLight(vec3 c) { return pow(max(c, vec3(0.)), vec3(2.2)); }
vec3 toDisplay(vec3 c) { return pow(max(c, vec3(0.)), vec3(1. / 2.2)); }
vec3 lanternLight(vec3 p, vec3 n) {
  vec3 d = LANTERN.xyz - p;
  float r2 = dot(d, d);
  return WARM * LANTERN.w * max(dot(n, d) * inversesqrt(r2), 0.) / (r2 + .9) * 1.4;
}
vec3 atmosphere(vec3 c, vec3 fromEye) {
  float air = 1. - exp(-length(fromEye) * .015);
  vec3 ray = normalize(vec3(fromEye.x, abs(fromEye.y) * .5 + .02, fromEye.z));
  return toDisplay(mix(toLight(c), toLight(textureLod(environment, ray, 5.).rgb), air));
}`
// A plain sky for the air to fade toward.
const sky = document.createElement("canvas")
sky.width = sky.height = 32
const ctx = sky.getContext("2d")!
ctx.fillStyle = "#17243a"
ctx.fillRect(0, 0, 32, 32)
const environment = new T.CubeTexture(Array(6).fill(sky))
environment.needsUpdate = true
const winter = { value: false }
function clay(colour: number) {
  const material = new T.MeshStandardMaterial({ color: colour, roughness: .93 })
  material.onBeforeCompile = shader => {
    shader.uniforms.environment = { value: environment }
    shader.uniforms.winter = winter
    shader.vertexShader = "varying vec3 point;\n" + shader.vertexShader.replace(
      "#include <project_vertex>",
      "#include <project_vertex>\npoint = (modelMatrix * vec4(transformed, 1.)).xyz;"
    )
    shader.fragmentShader = NIGHT + `
      uniform bool winter;
      varying vec3 point;
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
      if (winter) {
        vec3 n = inverseTransformDirection(normal, viewMatrix);
        outgoingLight += diffuseColor.rgb * (SKYGLOW * .28 + lanternLight(point, n));
        outgoingLight = toLight(atmosphere(toDisplay(outgoingLight), point - cameraPosition));
      }
      #include <opaque_fragment>
    `)
  }
  return material
}
const ground = new T.Mesh(new T.PlaneGeometry(100, 100), clay(0x484f5b))
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
scene.add(ground)

const { scene: models } = await new GLTFLoader().loadAsync(
  "/assets/winter-clearing/trees/blender/Spruce-clay.glb"
)
const grey = clay(0xbcbaba)
const masses: T.Mesh[] = []
const trees = ["Spruce_A", "Spruce_B"].map((name, i) => {
  const tree = models.getObjectByName(name)!
  const x = i ? 3.84 : -3.84
  tree.position.set(x, groundHeight(x, 0), 0)
  tree.scale.setScalar(10)
  tree.traverse(obj => {
    if (obj instanceof T.Mesh) {
      obj.castShadow = obj.receiveShadow = true
      obj.material = grey
      if (obj.name.endsWith("_Clay")) masses.push(obj)
    }
  })
  scene.add(tree)
  return tree
})

let angle = 0
function draw() {
  for (const tree of trees) tree.rotation.y = angle
  const dark = winter.value
  key.position.set(...KEY).multiplyScalar(18).add(key.target.position)
  if (!dark) key.position.set(-9, 17, 7)
  key.color.set(dark ? 0xb7caff : 0xfff7ed)
  key.intensity = dark ? .75 : 2.5
  fill.intensity = dark ? .055 : .9
  rim.intensity = dark ? 0 : 2
  scene.background = new T.Color(dark ? 0x111827 : 0x202833)
  scene.fog = new T.Fog(scene.background, 21, 40)
  renderer.render(scene, camera)
}
function toggle(id: string, change: (active: boolean) => void) {
  const button = document.getElementById(id)!
  button.onclick = () => {
    const active = button.ariaPressed !== "true"
    button.ariaPressed = String(active)
    change(active)
    draw()
  }
}
toggle("structure", active => masses.forEach(mesh => mesh.visible = !active))
toggle("night", active => winter.value = active)
document.getElementById("front")!.onclick = () => { angle = 0; draw() }
document.getElementById("turn")!.onclick = () => { angle = Math.PI / 4; draw() }
canvas.onpointerdown = event => canvas.setPointerCapture(event.pointerId)
canvas.onpointermove = event => {
  if (!canvas.hasPointerCapture(event.pointerId)) return
  angle += event.movementX * 5 / canvas.clientWidth
  draw()
}
draw()
document.body.dataset.ready = "true"
