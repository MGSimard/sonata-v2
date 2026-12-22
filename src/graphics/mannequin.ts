import { Euler, Group, MathUtils, Object3D, Quaternion, Vector3 } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { BENCH } from "./bench"

const radians = MathUtils.degToRad
const rotation = (x: number, y = 0, z = 0) =>
  new Quaternion().setFromEuler(new Euler(radians(x), radians(y), radians(z), "YXZ"))

export async function seatedMannequin() {
  const { scene } = await new GLTFLoader().loadAsync("/mannequin/manniquin.gltf")
  const pelvis = scene.getObjectByName("Pelvis_00")!
  const figure = new Group()
  figure.add(pelvis)
  pelvis.quaternion.identity()

  // Orient each rigid segment relative to the seated figure, before turning it toward the keys.
  function orient(name: string, direction: Quaternion) {
    const joint = pelvis.getObjectByName(name)!
    const parent = joint.parent!.getWorldQuaternion(new Quaternion())
    joint.quaternion.copy(parent.invert().multiply(direction))
  }

  orient("Torso_04", rotation(7))
  orient("Chest_05", rotation(10))
  orient("Neck_06", rotation(14))
  orient("Head_07", rotation(23))

  const arms: [Object3D, Object3D, Object3D][] = []
  for (const side of [1, -1]) {
    const left = side === 1
    const thigh = left ? "ThighL_01" : "ThighR_014"
    const leg = left ? "LegL_02" : "LegR_015"
    const foot = left ? "FootL_03" : "FootR_016"
    const flat = pelvis.getObjectByName(foot)!.getWorldQuaternion(new Quaternion())
    orient(thigh, rotation(-81.5, side * 6, 180))
    orient(leg, rotation(left ? 8 : -8, side * 6, 180))
    orient(foot, rotation(0, side * 8).multiply(flat))

    const arm = left ? "ArmL_011" : "ArmR_08"
    const forearm = left ? "ForearmL_012" : "ForearmR_09"
    const hand = left ? "HandL_013" : "HandR_010"
    orient(arm, rotation(-23, side * 8, -side * 173).multiply(rotation(0, side * 52)))
    orient(forearm, rotation(76.5, -side * 6, 0))
    orient(hand, rotation(99, -side * 5))
    arms.push([pelvis.getObjectByName(arm)!, pelvis.getObjectByName(forearm)!, pelvis.getObjectByName(hand)!])
  }

  figure.rotation.y = Math.PI
  figure.scale.setScalar(0.45)
  figure.position.set(0, BENCH.height + 0.1464, 0.67)
  const hands = arms.map(([arm, elbow, wrist]) => guideHand(arm, elbow, wrist))
  const torso = pelvis.getObjectByName("Torso_04")!
  const head = pelvis.getObjectByName("Head_07")!
  const rest = head.quaternion.clone()
  const nod = new Quaternion()
  const angles = new Euler()
  function animate(time: number, playing: number) {
    const phase = time * Math.PI * 2
    const sway = (0.32 + 3.68 * playing) * Math.sin(phase / 6)
    const lean = (0.45 + 1.85 * playing) * Math.sin(phase / 4.5)
    torso.rotation.set(radians(7 + lean), 0, radians(sway), "ZXY")
    angles.set(radians((0.25 + playing) * Math.sin(phase / 4.5 - 0.35)), 0,
      radians(playing * Math.sin(phase / 6 - 0.4)))
    head.quaternion.copy(rest).multiply(nod.setFromEuler(angles))
    for (const follow of hands) follow(phase, playing)
  }
  return { figure, animate }
}

// Solve the arm triangle in world space, keeping the original elbow bend.
function guideHand(arm: Object3D, elbow: Object3D, wrist: Object3D) {
  const shoulder = arm.getWorldPosition(new Vector3())
  const bend = elbow.getWorldPosition(new Vector3())
  const target = wrist.getWorldPosition(new Vector3())
  // It was posed at a keyboard 48 mm higher and a twentieth wider, on a bench 38 mm lower.
  const home = new Vector3(target.x / 1.057, target.y - 0.086, target.z)
  const side = Math.sign(home.x)
  const flex = new Quaternion()
  const across = new Vector3(1, 0, 0)
  const handRotation = wrist.getWorldQuaternion(new Quaternion())
  const upper = bend.distanceTo(shoulder)
  const lower = bend.distanceTo(target)
  const axis = new Vector3()
  const offset = new Vector3()
  const joint = new Vector3()
  const parent = new Quaternion()

  function aim(bone: Object3D, child: Object3D) {
    const rest = bone.getWorldQuaternion(new Quaternion())
    const from = child.getWorldPosition(new Vector3()).sub(bone.getWorldPosition(new Vector3())).normalize()
    const direction = new Vector3()
    const turn = new Quaternion()
    return (start: Vector3, end: Vector3) => {
      turn.setFromUnitVectors(from, direction.subVectors(end, start).normalize())
      bone.quaternion.copy(bone.parent!.getWorldQuaternion(parent).invert()).multiply(turn).multiply(rest)
    }
  }
  const pointArm = aim(arm, elbow)
  const pointForearm = aim(elbow, wrist)
  return (phase: number, playing: number) => {
    // Stagger the hands and vary the height of each lift over the 18-second body loop.
    const beat = phase / (side < 0 ? 1.5 : 1.2) + side * 1.1
    const lift = (0.5 + 0.5 * Math.sin(beat)) * (0.8 + 0.2 * Math.sin(phase / 4.5 + side))
    target.copy(home)
    target.x += playing * (0.013 * Math.sin(phase / 6) + 0.007 * Math.cos(beat))
    target.y += 0.002 * (1 + Math.sin(phase / 4.5 + side)) + playing * 0.018 * lift
    target.z += playing * 0.008 * Math.sin(beat - 0.6)
    flex.setFromAxisAngle(across, radians(3.5 * playing * lift))

    arm.getWorldPosition(shoulder)
    const reach = axis.subVectors(target, shoulder).length()
    axis.normalize()
    const along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
    const height = Math.sqrt(Math.max(0, upper * upper - along * along))
    offset.subVectors(bend, shoulder)
    offset.addScaledVector(axis, -offset.dot(axis)).setLength(height)
    joint.copy(shoulder).addScaledVector(axis, along).add(offset)
    pointArm(shoulder, joint)
    pointForearm(joint, target)
    wrist.quaternion.copy(elbow.getWorldQuaternion(parent).invert()).multiply(flex).multiply(handRotation)
  }
}
