import { Matrix4, Object3D } from "three"
import { playing } from "../graphics/playing"
import type { World } from "./world"

/** Seats the Pianist. Call the result every frame: it plays `presses` and says how far each joint has moved in the world since the export. */
export function seatPianist({ nodes, joints, root }: World["skeleton"], presses: Float32Array) {
  const bones = nodes.map(({ name = "", translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] }) => {
    const bone = new Object3D()
    bone.name = name.replace(".", "")
    bone.position.fromArray(translation)
    bone.quaternion.fromArray(rotation)
    bone.scale.fromArray(scale)
    return bone
  })
  nodes.forEach(({ children = [] }, i) => children.forEach(child => bones[i]!.add(bones[child]!)))
  const figure = bones[root]!
  figure.updateMatrixWorld()
  const jointed = joints.map(joint => ({ bone: bones[joint]!, back: bones[joint]!.matrixWorld.clone().invert() }))
  const animate = playing(figure, presses), moves = new Float32Array(joints.length * 16), move = new Matrix4()
  return (time: number, lively: number) => {
    animate(time, lively)
    figure.updateMatrixWorld()
    jointed.forEach(({ bone, back }, i) => move.multiplyMatrices(bone.matrixWorld, back).toArray(moves, i * 16))
    return moves
  }
}
