import { playing } from "../graphics/playing"
import { Bone, Matrix4, Quaternion, Vector3 } from "../graphics/space"
import type { World } from "./world"

/** Seats the Pianist. Call the result every frame: it plays `presses` and says how far each joint has moved in the world since the export. */
export function seatPianist({ nodes, joints, root }: World["skeleton"], presses: Float32Array) {
  const bones = nodes.map(({ name = "", translation, rotation, scale = [1, 1, 1] }) =>
    new Bone(name.replace(".", ""), new Vector3(...translation ?? []), new Quaternion(...rotation ?? []), new Vector3(...scale)))
  nodes.forEach(({ children = [] }, i) => children.forEach(child => bones[i]!.add(bones[child]!)))
  const figure = bones[root]!
  figure.settle()
  const jointed = joints.map(joint => ({ bone: bones[joint]!, back: bones[joint]!.matrixWorld.clone().invert() }))
  const animate = playing(figure, presses), moves = new Float32Array(joints.length * 16), move = new Matrix4()
  return (time: number, lively: number) => {
    animate(time, lively)
    figure.settle()
    jointed.forEach(({ bone, back }, i) => move.multiplyMatrices(bone.matrixWorld, back).toArray(moves, i * 16))
    return moves
  }
}
