import * as T from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { models } from "./distance"
import { varieties } from "../../src/graphics/spruces"
import { dress } from "../../src/graphics/spruce-material"

const renderer = new T.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true })
renderer.setSize(640,960)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const camera = new T.OrthographicCamera(-3.8,3.8,5.7,-5.7,.1,60)
camera.position.set(0,6.35,22)
camera.lookAt(0,5,0)
const scene = new T.Scene()
scene.background = new T.Color(0x111923)
const moon = new T.DirectionalLight(0xc1d5ff,1.55)
moon.position.set(5,17,7)
moon.target.position.set(0,5,0)
moon.castShadow = true
moon.shadow.mapSize.set(2048,2048)
Object.assign(moon.shadow.camera,{left:-7,right:7,top:7,bottom:-7})
moon.shadow.normalBias = .015
const rim = new T.DirectionalLight(0xffc89f,2.5)
rim.position.set(-8,5,-3)
scene.add(moon,moon.target,rim,new T.HemisphereLight(0xa8cfff,0x635656,.44))
const options = new URLSearchParams(location.search)
const growth = options.has("growth")
async function study() {
  const { scene: pair } = await new GLTFLoader().loadAsync("/assets/winter-clearing/trees/blender/Spruce-growth.glb")
  document.querySelector("main")!.style.gridTemplateColumns = "repeat(2,1fr)"
  scene.background = new T.Color(0x667680)
  return ["Dry_A","Spruce_A"].map(name => pair.getObjectByName(name)!)
}
const trees = growth ? await study() : await models(options.has("source"))
const sky = new T.CubeTexture()
const renderers: Array<() => void> = []
if (growth) document.querySelector("footer")!.textContent = "Same spruce  ·  Drag either view to turn both"
for (const [i,tree] of trees.entries()) {
  tree.position.set(0,0,0)
  tree.scale.setScalar(10)
  tree.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return
    obj.castShadow = obj.receiveShadow = true
    dress(obj.material,sky,{value:false})
  })
  const box = document.createElement("figure")
  const img = new Image()
  img.alt = growth ? (i ? "Snow load" : "Resting growth") : varieties[i]!
  img.draggable = false
  const label = document.createElement("figcaption")
  const key = document.createElement("small")
  key.textContent = growth ? "" : String.fromCharCode(65+i)
  label.append(key,img.alt)
  box.append(img,label)
  document.querySelector("main")!.append(box)
  function draw() {
    scene.add(tree)
    renderer.render(scene,camera)
    img.src = renderer.domElement.toDataURL()
    tree.removeFromParent()
  }
  renderers.push(draw)
  let dirty = false
  img.onpointerdown = e => img.setPointerCapture(e.pointerId)
  img.onpointermove = e => {
    if (!img.hasPointerCapture(e.pointerId)) return
    const delta = e.movementX*5/img.clientWidth
    for (const obj of growth ? trees : [tree]) obj.rotation.y += delta
    if (!dirty) requestAnimationFrame(() => {
      dirty = false
      if (growth) renderers.forEach(render => render())
      else draw()
    })
    dirty = true
  }
  draw()
}
document.body.dataset.ready = "true"
