import { Fingering, type Hand } from "./fingering"
import { dipAt, isSharp, middles, pedalDrop, sharpFront, tops } from "./grand.mjs"
import { mix, smooth } from "./palette"
import { type Bone, clamp, Quaternion, Vector3 } from "./space"

// The Pianist's body follows the notes. He sits with every fingertip on a natural, and everything here is a change from that.
// `fingering.ts` picks a finger for each note, the hand travels until that finger is over its key, and the fingertip rides the
// key down and back up.
// The arm is solved from the wrist, and his back leans to where the hands go. Lengths are metres in the Scene, where x runs to
// the treble and z towards him.

const FINGERS = ["thumb", "index", "middle", "ring", "little"] as const
const UP = new Vector3(0, 1, 0)
const SHARP_TOUCH = .088
/** The figure sits with curled fingers. To play, the hand moves back and down and each long finger reaches further in, so they slope
 * to the keys nearly straight, as measured in `docs/research/pianist-hand-shape.md`. */
const BACK = .016, DOWN = .008, REACH = [-BACK, .008, .01, .008, .002]
/** How far it comes back in at its roundest. It opens on sharps and wide chords, and rounds for repeated notes. */
const ROUND = .016
/** How far the hand turns as thumb and fingers cross, and how far the thumb goes under in a run before it is needed. */
const TURN = .24, TUCK = .022
/** How far aside a natural's middle lies between its sharps, where a finger that reaches in has to go. */
const between = middles.map((x, i) => {
  if (isSharp(i)) return 0
  const [low, high] = [i - 1, i + 1].map((k, side) => middles[k] !== undefined && isSharp(k) ? middles[k]! - x + (side ? -.005 : .005) : side ? .0118 : -.0118)
  return (low! + high!) / 2
})
/** How fast a joint of a finger can turn, in radians a second. */
const QUICKEST = 14

const undo = (q: Quaternion) => q.clone().invert()

/** A value that is pulled to its goal without overshooting. `pull` is how hard, per second. */
class Drawn {
  speed = 0
  constructor(public at: number) {}
  to(goal: number, pull: number, dt: number) {
    const off = this.at - goal, push = (this.speed + pull * off) * dt, fade = Math.exp(-pull * dt)
    this.speed = (this.speed - pull * push) * fade
    return this.at = goal + (off + push) * fade
  }
}

/** The turn whose first axis runs `along` and whose second is as near `across` as it can be. */
function facing(along: Vector3, across: Vector3, out = new Quaternion()) {
  const x = along.clone().normalize(), z = x.clone().cross(across).normalize()
  return out.setFromBasis(x, z.clone().cross(x), z)
}

/** Bends one finger from its knuckle until the middle of its pad reaches a point in the hand's own frame, as he sits. */
function finger(joints: Bone[], pad: Bone, wrist: Vector3, hand: Quaternion, up: Vector3, isThumb: boolean) {
  const [a, b, c] = joints.map(joint => joint.spot().sub(wrist)) as [Vector3, Vector3, Vector3], tip = pad.spot().sub(wrist)
  const [qa, qb, qc] = joints.map(joint => joint.turn()) as [Quaternion, Quaternion, Quaternion], home = undo(hand)
  const reach = tip.clone().sub(a), swing = new Quaternion(), bend = new Quaternion(), way = new Vector3(), out = new Vector3()
  if (isThumb) {
    // The thumb swings whole from its root. It keeps the height and the key it is asked for, and gives way along the key.
    const long = reach.length(), from = reach.clone().normalize(), side = new Vector3()
    return (target: Vector3, keyboard: Vector3, dt: number) => {
      way.subVectors(target, a)
      const high = clamp(way.dot(up), -long * .95, long * .95), level = Math.sqrt(long * long - high * high)
      side.copy(keyboard).addScaledVector(up, -keyboard.dot(up))
      const flat = side.length()
      side.multiplyScalar(1 / flat)
      const beside = clamp((way.dot(keyboard) - high * keyboard.dot(up)) / flat, -level * .98, level * .98)
      out.crossVectors(up, side)
      const deep = Math.sqrt(level * level - beside * beside) * (Math.sign(out.dot(way)) || 1)
      way.copy(up).multiplyScalar(high).addScaledVector(side, beside).addScaledVector(out, deep)
      swing.rotateTowards(bend.setFromUnitVectors(from, way.normalize()), dt * QUICKEST)
      joints[0]!.quaternion.copy(home).multiply(swing).multiply(qa)
    }
  }
  // The finger bends in one plane, which `ahead` and `up` span. In it each part is a pair of numbers.
  const hinge = b.clone().sub(a).cross(c.clone().sub(b)).normalize()
  const ahead = hinge.clone().cross(up).normalize()
  if (ahead.dot(reach) < 0) ahead.negate()
  hinge.crossVectors(ahead, up)
  const flat = (v: Vector3) => [v.dot(ahead), v.dot(up)] as const
  const [ax, ay] = flat(b.clone().sub(a)), [bx, by] = flat(c.clone().sub(b)), [cx, cy] = flat(tip.clone().sub(c))
  const FOLLOW = .9  // how much of the middle joint's bend the last one shares
  let curl = 0, bent = 0, lifted = 0, spread = 0
  /** Turns a joint towards an angle, as fast as a finger can. */
  const move = (from: number, to: number, dt: number) => from + clamp(to - from, -dt * QUICKEST, dt * QUICKEST)
  const chain = (t: number) => {
    const u = t * (1 + FOLLOW)
    return [ax + bx * Math.cos(t) - by * Math.sin(t) + cx * Math.cos(u) - cy * Math.sin(u),
      ay + bx * Math.sin(t) + by * Math.cos(t) + cx * Math.sin(u) + cy * Math.cos(u)] as const
  }
  // It bends one way only, from curled to as straight as it goes.
  const span = (t: number) => Math.hypot(...chain(t)), CURLED = -.6, side = new Vector3(), deep = new Vector3()
  const straight = Array.from({ length: 111 }, (_, i) => CURLED + i * .01).reduce((best, t) => span(t) > span(best) ? t : best), longest = span(straight) * .998, shortest = span(CURLED)
  return (target: Vector3, keyboard: Vector3, dt: number) => {
    way.subVectors(target, a)
    const high = Math.max(way.dot(up), -longest * .85)
    // It always points ahead. Too far or too near for it, it comes down somewhere else along the same key.
    side.copy(keyboard).addScaledVector(up, -keyboard.dot(up)).normalize()
    deep.crossVectors(up, side)
    if (deep.dot(ahead) < 0) deep.negate()
    const most = Math.sqrt(longest * longest - high * high), least = Math.sqrt(Math.max(0, shortest * shortest - high * high))
    const aside = clamp(way.dot(side), -most * .9, most * .9)
    const long = clamp(Math.hypot(aside, Math.max(0, way.dot(deep))), Math.max(least, Math.abs(aside) * 1.25), most), far = Math.hypot(long, high)
    out.copy(deep).multiplyScalar(Math.sqrt(long * long - aside * aside)).addScaledVector(side, aside)
    for (let i = 0; i < 5; i++) {
      const [x, y] = chain(curl), [x2, y2] = chain(curl + .001)
      const now = Math.hypot(x, y), slope = (Math.hypot(x2, y2) - now) / .001
      curl = clamp(curl + (far - now) / (Math.abs(slope) < .01 ? .01 : slope), CURLED, straight)
    }
    bent = move(bent, curl, dt)
    const [x, y] = chain(bent)
    lifted = move(lifted, Math.atan2(high, long) - Math.atan2(y, x), dt)
    spread = move(spread, clamp(Math.atan2(-out.dot(hinge), out.dot(ahead)), -.8, .8), dt)
    joints[0]!.quaternion.copy(home).multiply(swing.setFromAxisAngle(up, spread))
      .multiply(bend.setFromAxisAngle(hinge, lifted)).multiply(qa)
    joints[1]!.quaternion.copy(undo(qa)).multiply(bend.setFromAxisAngle(hinge, bent)).multiply(qb)
    joints[2]!.quaternion.copy(undo(qb)).multiply(bend.setFromAxisAngle(hinge, bent * FOLLOW)).multiply(qc)
  }
}

/** His whole upper body. Give it the figure as he sits, and call it every frame. */
export function playing(figure: Bone, presses: Float32Array) {
  const right = playingHand(figure, "R", presses), left = playingHand(figure, "L", presses)
  const who = new Fingering(left.places, right.places), foot = pedalling(figure, presses)
  // How much of the back's lean, nod and turn each part takes. The head stays nearly level and looks to the hand that plays.
  const parts = ([["waist", .5, .5, 0], ["chest", .5, .5, .25], ["neck", -.3, -.2, .3], ["head", -.4, -.2, .45]] as const).map(([name, lean, nod, look]) => {
    const bone = figure.find(name)!, above = bone.parent!.turn()
    return { bone, lean, nod, look, above, rest: above.clone().multiply(bone.quaternion), back: undo(above) }
  })
  const chest = figure.find("chest")!, turn = new Quaternion(), leaning = new Drawn(0), looking = new Drawn(0), turning = new Drawn(0)
  let before: number | undefined
  return (time: number, lively: number) => {
    const dt = clamp(time - (before ?? time), 0, .05), phase = time * Math.PI * 2
    before = time
    who.follow(time, presses)
    foot(time)
    const r = who.right.at - right.places[2]!, l = who.left.at - left.places[2]!, degree = Math.PI / 180
    // He leans after a hand that goes far out, and brings the shoulder round when it crosses his body.
    const across = smooth(.3, .75, l) - smooth(.3, .75, -r)
    const lean = leaning.to(7 * clamp(smooth(.05, .42, r) - smooth(.05, .42, -l) + across, -1, 1), 7, dt) + (.25 + lively) * Math.sin(phase / 6)
    const round = turning.to(16 * across, 8, dt)
    const nod = (.3 + .7 * lively) * Math.sin(phase / 4.5), look = looking.to(16 * clamp((who.right.struck > who.left.struck ? who.right.at : who.left.at) * (lively > .05 ? 1.2 : 0), -.6, .6), 4, dt)
    for (const part of parts) {
      turn.setFromAngles(-nod * part.nod * degree, -(look * part.look + round * part.nod) * degree, -lean * part.lean * degree)
      part.bone.quaternion.copy(part.back).multiply(turn).multiply(part.rest)
    }
    chest.reach()
    right.play(time, chest, who.right, who.over === "right" ? left.x() : undefined)
    left.play(time, chest, who.left, who.over === "left" ? right.x() : undefined)
  }
}

/** His right foot, which lies on the sustain pedal and rocks on its heel as the pedal goes down and up. The knee gives way. */
function pedalling(figure: Bone, presses: Float32Array) {
  figure.settle()
  const part = (name: string) => figure.find(name + "R")!
  const [hip, knee, cap, ankle] = ["hip", "knee", "kneecap", "ankle"].map(part) as [Bone, Bone, Bone, Bone]
  const root = hip.spot(), bent = knee.spot(), foot = ankle.spot(), heel = part("heel").spot(), sole = part("sole").spot()
  const upper = root.distanceTo(bent), lower = bent.distanceTo(foot), long = Math.hypot(sole.y - heel.y, sole.z - heel.z)
  const slope = Math.asin((sole.y - heel.y) / long), pelvis = undo(hip.parent!.turn()), rest = [hip, knee, cap, ankle].map(joint => joint.turn())
  const thigh = bent.clone().sub(root).normalize(), shin = foot.clone().sub(bent).normalize(), X = new Vector3(1, 0, 0)
  const at = new Vector3(), way = new Vector3(), out = new Vector3(), middle = new Vector3()
  const rock = new Quaternion(), first = new Quaternion(), second = new Quaternion(), between = new Quaternion(), turn = new Quaternion()
  let down = 0
  return (time: number) => {
    const drop = pedalDrop(sole.z, presses, time)
    if (drop === down) return
    down = drop
    rock.setFromAxisAngle(X, Math.asin((sole.y - heel.y - drop) / long) - slope)
    at.copy(foot).sub(heel).applyQuaternion(rock).add(heel)
    way.subVectors(at, root)
    const far = way.length(), along = (upper * upper - lower * lower + far * far) / (2 * far)
    way.multiplyScalar(1 / far)
    out.copy(bent).sub(root)
    out.addScaledVector(way, -out.dot(way)).normalize().multiplyScalar(Math.sqrt(Math.max(0, upper * upper - along * along)))
    middle.copy(root).addScaledVector(way, along).add(out)
    first.setFromUnitVectors(thigh, way.subVectors(middle, root).normalize())
    second.setFromUnitVectors(shin, way.subVectors(at, middle).normalize())
    // Each bone's turn from how he sits, undone by its parent's. The kneecap goes about half as far as the shin.
    hip.quaternion.copy(pelvis).multiply(first).multiply(rest[0]!)
    const home = turn.copy(first).multiply(rest[0]!).invert()
    knee.quaternion.copy(home).multiply(second).multiply(rest[1]!)
    cap.quaternion.copy(home).multiply(between.slerpQuaternions(first, second, .47)).multiply(rest[2]!)
    ankle.quaternion.copy(turn.copy(second).multiply(rest[1]!).invert()).multiply(rock).multiply(rest[3]!)
  }
}

/** One arm. */
function playingHand(figure: Bone, side: "L" | "R", presses: Float32Array) {
  figure.settle()
  const part = (name: string) => figure.find(name + side)!
  const [shoulder, elbow, twist, cap, hand] = ["shoulder", "elbow", "twist", "elbowcap", "hand"].map(part) as [Bone, Bone, Bone, Bone, Bone]
  const root = shoulder.spot(), bent = elbow.spot(), wrist = hand.spot(), handRest = hand.turn(), chestBack = new Quaternion()
  const upper = root.distanceTo(bent), lower = bent.distanceTo(wrist), outward = side === "R" ? 1 : -1
  /** Where the elbow falls: down and back, or up and out of the way when this arm passes over the other. */
  const low = new Vector3(.25 * outward, -1, 1), over = new Vector3(.7 * outward, .3, .7), hint = low.clone()

  // The back of the hand: whichever of its own axes points most nearly up.
  const up = [new Vector3(1, 0, 0), UP.clone(), new Vector3(0, 0, 1)].map(axis => axis.applyQuaternion(handRest))
    .sort((p, q) => Math.abs(q.y) - Math.abs(p.y))[0]!
  if (up.y < 0) up.negate()

  const tips = FINGERS.map(name => part(name + "pad").spot())
  const solve = FINGERS.map((name, f) => finger([1, 2, 3].map(k => part(name + k)), part(name + "pad"), wrist, handRest, up, f === 0))
  /** The key each fingertip rests on as he sits, and how thick the finger is under the middle of its pad. */
  const keyUnder = (x: number) => middles.reduce((best, m, i) => !isSharp(i) && Math.abs(m - x) < Math.abs(middles[best]! - x) ? i : best, 0)
  const thick = tips.map(tip => tip.y - tops[keyUnder(tip.x)]!)

  /** Where the arm goes for a wrist, and the three directions its bones turn to. */
  const way = new Vector3(), out = new Vector3(), middle = new Vector3(), across = new Vector3()
  function bendTo(target: Vector3) {
    way.subVectors(target, root)
    const far = Math.min(way.length(), upper + lower - 1e-4)
    way.normalize()
    out.copy(hint).addScaledVector(way, -hint.dot(way)).normalize()
    const along = (upper * upper - lower * lower + far * far) / (2 * far)
    middle.copy(root).addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(0, upper * upper - along * along)))
    across.crossVectors(way, out)
    const down = middle.clone().sub(root), on = target.clone().sub(middle)
    return [facing(down, across), facing(on, across), facing(on, UP)] as const
  }
  const rest = bendTo(wrist), kept = [shoulder, elbow, twist].map((bone, k) => undo(rest[k]!).multiply(bone.turn())) as [Quaternion, Quaternion, Quaternion]

  wrist.add(new Vector3(0, -DOWN, BACK))
  for (const [f, tip] of tips.entries()) tip.z -= REACH[f]!

  let struck = -Infinity, lifted = -Infinity, down = false, swift = 24, before: number | undefined
  const goal = { x: 0, z: 0 }, x = new Drawn(0), z = new Drawn(0), bob = new Drawn(0), roll = new Drawn(0), rise = new Drawn(0), raised = new Drawn(0), square = new Drawn(0)
  const turned = new Drawn(0), round = new Drawn(.5), pivotX = new Drawn(0), pivotZ = new Drawn(0), high = tips.map(tip => new Drawn(tip.y)), lively = new Drawn(0)
  /** How far each fingertip reaches aside from its place in the hand, how far it has closed in on its key, and which one that was. */
  const aside = tips.map(() => new Drawn(0)), closes = tips.map(() => new Drawn(0)), was = FINGERS.map(() => 0)
  /** Which fingertips have arrived on the key they hold. They stay on it while the hand moves on. */
  const landed = FINGERS.map(() => false)
  const mid = tips[2]!

  /** How far a finger has to reach aside. One without a key goes along with the fingers next to it, but not with a thumb they cross. */
  function reachOf(f: number, { holds, turn, around, tuck }: Hand) {
    const keyOf = (g: number) => g === turn ? around : holds[g]!, own = (g: number) => middles[keyOf(g)]! - tips[g]!.x - goal.x
    if (f === 0 && tuck && turn < 0 && holds[0]! < 0) return TUCK * outward
    let a = f, b = f
    while (a >= 0 && keyOf(a) < 0) a--
    while (b < 5 && keyOf(b) < 0) b++
    if (a === f) return own(f)
    if (a === 0 && turn >= 0) a = -1
    if (a >= 0 && b < 5) return mix(own(a), own(b), (f - a) / (b - a))
    return a >= 0 ? own(a) * .5 ** (f - a) : b < 5 ? own(b) * .5 ** (b - f) : 0
  }

  /** How high the keys stand under a fingertip. */
  function topUnder(px: number, pz: number) {
    let top = tops[keyUnder(px)]!
    if (pz < sharpFront + .004) for (let i = 0; i < middles.length; i++)
      if (isSharp(i) && Math.abs(middles[i]! - px) < .0095) top = tops[i]!
    return top
  }

  const place = new Quaternion(), pitch = new Quaternion(), back = new Quaternion(), at = new Vector3(), pivot = new Vector3(), touch = new Vector3()
  const s = new Quaternion(), e = new Quaternion(), t = new Quaternion(), tilt = new Quaternion(), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1), keyboard = new Vector3()
  const bearing = (p: Vector3) => Math.atan2(p.x - root.x, root.z - p.z)

  pivotX.at = tips[2]!.x - wrist.x
  pivotZ.at = tips[2]!.z - wrist.z

  /** Moves the arm to what `hand` plays. `under` is where the other hand is, if this one passes over it. */
  function play(time: number, chest: Bone, played: Hand, under: number | undefined) {
    const dt = clamp(time - (before ?? time), 0, .05), { holds, last } = played
    before = time
    root.copy(shoulder.position).applyMatrix4(chest.matrixWorld)
    chest.turn(chestBack).invert()

    const pressing = holds.some(key => key >= 0)
    if (down && !pressing) lifted = time
    down = pressing
    if (goal.x !== played.at - mid.x) {
      goal.x = played.at - mid.x
      swift = mix(24, 16, smooth(.1, .7, Math.abs(goal.x - x.at)))
    }
    const sharp = holds.findIndex(key => key >= 0 && isSharp(key))
    const inward = ROUND * round.to((sharp >= 0 ? .1 : played.repeat ? .85 : .55) * (1 - square.at) * (1 - .9 * turned.at), 9, dt)
    if (pressing) {
      goal.z = sharp < 0 ? 0 : SHARP_TOUCH - tips[sharp]!.z
    }
    if (played.struck !== struck) {
      // Quick notes barely move it, so a run or a repeated note doesn't shake the arm.
      bob.speed -= .1 * smooth(.1, .5, played.struck - struck)
      struck = played.struck
    }
    x.to(goal.x, swift, dt)
    z.to(goal.z, 24, dt)
    const far = Math.hypot(goal.x - x.at, goal.z - z.at), crossing = turned.to(played.turn < 0 ? 0 : 1, 16, dt), hop = Math.min(.028, far * .35) * (1 - .8 * crossing)
    // The wrist gives a little as the note lands and eases back after it. It never bounces.
    bob.to(pressing ? -.002 : 0, pressing ? 18 : 6, dt)
    lively.to(pressing || time - lifted < 1.2 ? 1 : 0, 6, dt)
    // The forearm rolls towards the fingers that play, by up to 7 degrees.
    let side = 0, count = 0
    for (const [f, key] of holds.entries()) if (key >= 0) {
      side += (tips[f]!.x - mid.x) / .047
      count++
    }
    roll.to(count ? side / count * .13 : 0, count ? 18 : 4, dt)
    // Over the other hand it goes high to get past, and stays a little raised on the far side.
    const wrong = under === undefined ? -1 : (under - mid.x - x.at) * outward
    const past = under === undefined ? 0 : 1 - smooth(.06, .19, Math.abs(wrong)), crossed = smooth(0, .12, wrong)
    rise.to(Math.max(past * .09 * (pressing ? .35 + .65 * smooth(.01, .08, far) : 1), crossed * .028), 30, dt)
    hint.lerpVectors(low, over, raised.to(Math.max(crossed, past * .7), 12, dt))

    // Move the hand, then turn it some of the way with the arm about the fingertip that plays.
    pivot.set(pivotX.to(tips[last]!.x - wrist.x, 20, dt) + aside[last]!.at * crossing, mid.y - wrist.y, pivotZ.to(tips[last]!.z - wrist.z, 20, dt) + inward)
    at.copy(wrist)
    at.x += x.at
    at.z += z.at - inward
    // A chord squares the hand to the keys, the more the wider it is.
    const outer = holds.findLastIndex(key => key >= 0), wide = outer < 0 ? 0 : (outer - holds.findIndex(key => key >= 0)) / 4
    place.setFromAxisAngle(UP, clamp(-.5 * (bearing(at) - bearing(wrist)), -.5, .5) * (1 - .85 * square.to(wide, 22, dt)) + TURN * outward * crossing)
      .multiply(pitch.setFromAxisAngle(X, -(bob.at + rise.at) / .17)).multiply(tilt.setFromAxisAngle(Z, -roll.at))
    at.add(pivot).sub(touch.copy(pivot).applyQuaternion(place))
    at.y = wrist.y + bob.at + rise.at + hop * .8 + (tips[last]!.x - mid.x) * Math.sin(roll.at) * .7
      + (goal.z < -.005 ? .01 : 0) * clamp(z.at / Math.min(goal.z, -.005), 0, 1)
    back.copy(place).invert()
    keyboard.copy(X).applyQuaternion(back)

    for (const [f, tip] of tips.entries()) {
      const key = holds[f]!
      if (key < 0 || key !== was[f]) landed[f] = false
      if (key >= 0) was[f] = key
      touch.copy(tip)
      touch.x += aside[f]!.to(reachOf(f, played), 26, dt)
      touch.z += inward
      touch.sub(wrist).applyQuaternion(place).add(at)
      const off = middles[was[f]!]! - touch.x
      const near = closes[f]!.to(key >= 0 ? landed[f] ? 1 : 1 - smooth(.004, .03, far) : 0, key >= 0 ? 60 : 14, dt) * (1 - smooth(.02, .05, Math.abs(off)))
      if (key >= 0 && near > .97) landed[f] = true
      if (near > 0) {
        touch.x += off * near
        // Anywhere along the key will do, short of its ends.
        const [deep, front] = isSharp(was[f]!) ? [.05, .095] : [sharpFront - .008, .157]
        touch.z += (clamp(touch.z, deep, front) - touch.z) * near
        touch.x += between[was[f]!]! * smooth(sharpFront + .009, sharpFront, touch.z) * near
      }
      if (key >= 0) {
        const top = tops[key]! - dipAt(key, touch.z, presses, time) + thick[f]!
        touch.y = Math.max(high[f]!.to(top + hop * (landed[f] ? smooth(.02, .05, Math.abs(off)) : 1), 95, dt), top)
      } else {
        // A finger without a key hovers. It dips with the wrist and lifts as the forearm rolls away from it.
        const beside = Math.abs(f - last) === 1 ? .6 : 1, returning = f === last ? .004 * Math.exp(-Math.max(0, time - lifted) * 5) : 0
        const lift = Math.max(0, (tips[last]!.x - tip.x) * Math.sin(roll.at)) * .7 + rise.at * .5
        const over = Math.max(.001, .0015 + .006 * lively.at * beside + returning + lift + bob.at * .5)
        touch.y = high[f]!.to(topUnder(touch.x, touch.z) + thick[f]! + over + hop, 26, dt)
        // The key it just played may still be coming up under it.
        if (f === last) touch.y = Math.max(touch.y, tops[was[f]!]! - dipAt(was[f]!, touch.z, presses, time) + thick[f]!)
      }
      solve[f]!(touch.sub(at).applyQuaternion(back), keyboard, dt)
    }

    const [first, second, turn] = bendTo(at)
    // The forearm turns with the hand, so the wrist only bends.
    turn.premultiply(tilt.setFromAxisAngle(way.copy(at).sub(middle).normalize(), roll.at))
    shoulder.quaternion.copy(chestBack).multiply(s.copy(first).multiply(kept[0]))
    elbow.quaternion.copy(undo(s)).multiply(e.copy(second).multiply(kept[1]))
    twist.quaternion.copy(undo(e)).multiply(t.copy(turn).multiply(kept[2]))
    cap.quaternion.copy(undo(s)).multiply(place.clone().slerpQuaternions(s, e, .5))
    hand.quaternion.copy(undo(t)).multiply(place).multiply(handRest)
  }
  /** `places` is where the fingertips rest along the keyboard, and `x` where the middle one is now. */
  return { play, places: tips.map(tip => tip.x), x: () => mid.x + x.at }
}
