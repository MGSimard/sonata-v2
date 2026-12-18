import * as T from "three"
import { family, HEIGHT, impostors, place, prepare, scaleX, span, updateImpostors, VIEWS, WIDTH, type Stand } from "../../src/graphics/spruces"

const base = "/assets/winter-clearing/trees/blender/"
/** The close-up family, or the full export from Blender. Both stay out of the app. */
export const models = (source = false) => family(base + (source ? "Spruce.glb" : "Spruce-runtime.glb"), !source)

// Capture material data, with no aerial perspective or baked-in point lights.
// One row per layout. Spin the model so the stored normals face the camera.
function capture(renderer: T.WebGLRenderer, trees: T.Object3D[], sky: T.Texture, mode: "colour" | "normal") {
  const target = new T.WebGLRenderTarget(WIDTH * VIEWS, HEIGHT * trees.length, {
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
    for (let i = 0; i < VIEWS; i++) {
      tree.rotation.y = i * Math.PI * 2 / VIEWS
      target.viewport.set(i * WIDTH, row * HEIGHT, WIDTH, HEIGHT)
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
