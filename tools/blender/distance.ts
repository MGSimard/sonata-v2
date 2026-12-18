import * as T from "three"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { AIR, NIGHT } from "../../src/graphics/winter-place"
import { dress } from "./material"
import { winterLight } from "./light"
import { varieties } from "./varieties"

export type Stand = { x: number, y: number, z: number, height: number, yaw: number, layout: number, breadth?: number }
const views = 8
// Eight rows fit a 4096 px texture, with one angle per column.
const width = 320, height = 480
const span = 1.05
const scaleX = span * width / height

const base = "/assets/winter-clearing/trees/blender/"
export async function models(source = false, level: "runtime" | "lod" | "mid" = "runtime") {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.loadAsync(base + (source ? "Spruce.glb" : "Spruce-" + level + ".glb"))
  return varieties.map((_,i) => {
    const name = "Spruce_" + String.fromCharCode(65+i)
    const tree = gltf.scene.getObjectByName(name)
    if (!tree) throw new Error("Missing "+name+". Rebuild the family with surface.py.")
    // GLTFLoader bounds the empty corners of a box too. Measure each shared
    // mesh once so grazing views can skip entire bands outside the frame.
    if (!source) tree.traverse(obj => {
      if (obj instanceof T.Mesh) obj.geometry.computeBoundingSphere()
    })
    return tree
  })
}

export function prepare(tree: T.Object3D, sky: T.Texture, mode: "colour" | "normal" | "scene") {
  tree.traverse(obj => {
    if (obj instanceof T.Mesh) dress(obj.material, sky, { value: true }, mode)
  })
}

// Capture material data, with no aerial perspective or baked-in point lights.
// One row per layout. Spin the model so the stored normals face the camera.
function capture(renderer: T.WebGLRenderer, trees: T.Object3D[], sky: T.Texture, mode: "colour" | "normal") {
  const target = new T.WebGLRenderTarget(width * views, height * trees.length, {
    samples: 4,
  })
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-scaleX/2, scaleX/2, .5+span/2, .5-span/2, .1, 4)
  camera.zoom = .1
  camera.far = 40
  camera.updateProjectionMatrix()
  camera.position.set(0,4.5,20)
  const clear = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha()
  const previous = renderer.getRenderTarget()
  renderer.setClearColor(0, 0)
  target.scissorTest = true
  trees.forEach((tree, row) => {
    tree.position.set(0,0,0)
    // Match object-space relief derivatives to a ten metre tree.
    tree.scale.setScalar(10)
    prepare(tree, sky, mode)
    scene.add(tree)
    for (let i = 0; i < views; i++) {
      tree.rotation.y = i * Math.PI * 2 / views
      target.viewport.set(i * width, row * height, width, height)
      target.scissor.copy(target.viewport)
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    }
    tree.rotation.y = 0
    tree.removeFromParent()
  })
  renderer.setRenderTarget(previous)
  renderer.setClearColor(clear, alpha)
  return target
}

export async function createBake() {
  const renderer = new T.WebGLRenderer()
  const trees = await models(true)
  const sky = new T.CubeTexture()
  return (mode: "colour" | "normal") => {
    const target = capture(renderer, trees, sky, mode)
    const pixels = new Uint8Array(target.width * target.height * 4)
    renderer.readRenderTargetPixels(target,0,0,target.width,target.height,pixels)
    target.dispose()
    if (!pixels.some(value=>value)) throw Error("Empty spruce atlas")
    return pixels
  }
}

async function atlas(mode: "colour" | "normal") {
  const response = await fetch(base + "Spruce-" + mode + ".bin")
  if (!response.ok || !response.body) throw Error("Missing spruce atlas: " + mode)
  const data = await new Response(response.body.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()
  const w = width * views, h = height * varieties.length
  if (data.byteLength !== w*h*4) throw Error("Wrong spruce atlas dimensions")
  // Raw, bottom-up RGBA. Preserve the resolved alpha coverage of the original MSAA samples.
  const texture = new T.DataTexture(new Uint8Array(data), w, h)
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export async function impostors(sky: T.Texture, capacity: number) {
  const [colour, normals] = await Promise.all([atlas("colour"),atlas("normal")])
  const mat = new T.ShaderMaterial({
    uniforms: { colour: { value: colour }, normals: { value: normals }, environment: { value: sky } },
    alphaToCoverage: true,
    vertexShader: `
      attribute float row;
      varying vec2 tile;
      varying vec3 right, point;
      void main() {
        vec3 foot = instanceMatrix[3].xyz;
        vec3 view = isOrthographic ? vec3(0.,0.,1.) : normalize(vec3(cameraPosition.x-foot.x, 0., cameraPosition.z-foot.z));
        right = vec3(view.z, 0., -view.x);
        float spin = atan(instanceMatrix[2].x, instanceMatrix[2].z) - atan(view.x, view.z);
        float frame = mod(floor(spin * ${views}. / 6.2831853 + .5), ${views}.);
        tile = (vec2(frame,row) + uv) / vec2(${views}., ${varieties.length}.);
        point = foot + length(instanceMatrix[0].xyz) * right * position.x + instanceMatrix[1].xyz * position.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
      }`,
    fragmentShader: NIGHT + AIR + winterLight + `
      uniform sampler2D colour, normals;
      varying vec2 tile;
      varying vec3 right, point;
      void main() {
        vec4 c = texture2D(colour,tile);
        if (c.a < .35) discard;
        vec3 base = c.rgb / c.a;
        vec3 v = texture2D(normals,tile).rgb / c.a * 2. - 1.;
        vec3 up = vec3(0.,1.,0.);
        vec3 n = normalize(right*v.x + up*v.y + cross(right,up)*v.z);
        gl_FragColor = vec4(forestLight(point,n,base*base,.8),smoothstep(.35,.72,c.a));
      }`,
  })
  const mesh = impostorBatch(mat, capacity)
  mesh.addEventListener("dispose", () => { colour.dispose(); normals.dispose() })
  return mesh
}

export function impostorBatch(material: T.ShaderMaterial, capacity: number) {
  const geo = new T.PlaneGeometry(scaleX, span).translate(0, .5, 0)
  geo.setAttribute("row", new T.InstancedBufferAttribute(new Float32Array(capacity), 1))
  return new T.InstancedMesh(geo, material, capacity)
}

export function updateImpostors(mesh: T.InstancedMesh, stands: Stand[]) {
  const rows = mesh.geometry.getAttribute("row")
  mesh.count = stands.length
  stands.forEach((s, i) => {
    rows.setX(i, s.layout)
    const matrix = new T.Matrix4().makeRotationY(s.yaw)
    const w = s.height * (s.breadth ?? 1)
    matrix.scale(new T.Vector3(w, s.height, w)).setPosition(s.x, s.y, s.z)
    mesh.setMatrixAt(i, matrix)
  })
  rows.needsUpdate = mesh.instanceMatrix.needsUpdate = true
  mesh.boundingSphere = null
}

export function place(tree: T.Object3D, s: Stand) {
  tree.position.set(s.x, s.y, s.z)
  tree.rotation.y = s.yaw
  const w = s.height * (s.breadth ?? 1)
  tree.scale.set(w, s.height, w)
}

// A stroke changes transforms only. Keep all layouts and their captured views resident.
export async function planting(sky: T.Texture, capacity: number) {
  const [trees, cards] = await Promise.all([models(), capacity ? impostors(sky, capacity) : null])
  const root = new T.Group()
  const meshes = new T.Group()
  if (cards) root.add(cards)
  root.add(meshes)
  for (const tree of trees) prepare(tree, sky, "scene")
  const pool = new Map<string, T.Object3D>()
  function update(near: Stand[], far: Stand[]) {
    if (far.length > capacity) throw new Error("Too many trees for this stand")
    if (cards) updateImpostors(cards, far)
    const used = new Set<string>()
    for (const s of near) {
      const key = [s.layout, s.x, s.z].join("/")
      const tree = pool.get(key) ?? trees[s.layout]!.clone()
      if (!tree.parent) meshes.add(tree)
      place(tree, s)
      pool.set(key, tree)
      used.add(key)
    }
    for (const [key, tree] of pool) {
      if (used.has(key)) continue
      tree.removeFromParent()
      pool.delete(key)
    }
  }
  return { root, update }
}

export async function forest(sky: T.Texture, near: Stand[], far: Stand[]) {
  const stand = await planting(sky, far.length)
  stand.update(near, far)
  return stand.root
}
