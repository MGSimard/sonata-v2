import * as T from "three"
import { impostorBatch, impostors, models, place, prepare, updateImpostors, type Stand } from "./distance"
import { treeline } from "./treeline"

export { Group } from "three"

// The ice blurs away fine needle geometry. Render the inner grove as one
// extra batch from the same atlas. Leave the main camera's LOD state alone.
class InnerGrove extends T.LOD {
  override update(camera: T.Camera) {
    this.levels[0]!.object.visible = !camera.userData.iceReflection
    this.levels[1]!.object.visible = !!camera.userData.iceReflection
  }
}

export async function experimentalForest(renderer: T.WebGLRenderer, sky: T.Texture, trees: Stand[], strips = false, capacity = trees.length) {
  const [near, middle, cards] = await Promise.all([models(false,"lod"),models(false,"mid"),impostors(sky,capacity)])
  for (const tree of [...near,...middle]) prepare(tree,sky,"scene")
  const root = new T.Group()
  const meshes = new T.Group()
  const backdrop = strips ? treeline(renderer,sky,cards) : null
  const mirror = impostorBatch(cards.material,capacity)
  const inner = new InnerGrove()
  inner.addLevel(meshes,0)
  inner.addLevel(mirror,1)
  root.add(inner,cards)
  if (backdrop) root.add(backdrop.mesh)
  function update(plan: Stand[]) {
    meshes.clear()
    const front: Stand[] = [], single: Stand[] = [], behind: Stand[] = []
    for (const tree of plan) {
      const d = Math.hypot(tree.x,tree.z)
      if (d < 20) {
        front.push(tree)
        const model = new T.LOD()
        for (const [i,family] of [near,middle].entries()) {
          const treeMesh = family[tree.layout]!.clone()
          treeMesh.position.setScalar(0)
          model.addLevel(treeMesh,i * tree.height * 4, .12)
        }
        place(model,tree)
        meshes.add(model)
      } else if (backdrop && d >= 45) behind.push(tree)
      else single.push(tree)
    }
    updateImpostors(mirror,front)
    backdrop?.bake(behind)
    updateImpostors(cards,single)
  }
  update(trees)
  return {root,update}
}
