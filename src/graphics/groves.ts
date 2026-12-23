import { VALLEY_TREES, groundHeight, treeRoom } from "./winter-place"

/** `layout` is the tree's variety: 0 to 7 for Spruce_A to Spruce_H, which tools/blender/spruce.py names. */
export type Tree = { x: number, y: number, z: number, height: number, yaw: number, layout: number, breadth: number }

type Point = { x: number, z: number }
const limit = 1400
const inner = 17, outer = 75
const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.z-b.z)
const TAU = 2 * Math.PI
const clamp = (v: number, min: number, max: number) => Math.min(max,Math.max(min,v))

function random(seed: number) {
  let n = seed
  return () => {
    n = (Math.imul(1664525,n) + 1013904223) >>> 0
    return n / 4294967296
  }
}

// Takes one draw for the shape, whatever it picks, so changing the choices leaves the rest of the grove in place.
function form(height: number, breadth: number, roll: number) {
  const choices = height < 8.5 ? [2,2,2,3,3,3,1,2] :
    height < 11 ? [2,2,3,3,0,1,5,6] :
    height > 16.5 ? (breadth < .79 ? [4,4,4,7,0,1,5,7] : [7,7,5,6,0,1,6,0]) :
    breadth < .74 ? [4,4,0,0,1,1,5,7] : [0,0,1,1,5,5,6,7]
  return choices[Math.floor(roll*choices.length)]!
}

function specimen(p: Point, height: number, breadth: number, rand: () => number): Tree {
  const yaw = rand()*TAU
  return { ...p, y: groundHeight(p.x,p.z) - .2, height, breadth, yaw, layout: form(height,breadth,rand()) }
}

function allowed(p: Point) {
  const r = Math.hypot(p.x,p.z)
  return r >= inner && r <= outer
}

function plant(trees: Tree[], p: Point, size: number, rand: () => number, crowd: number) {
  if (trees.length >= limit || !allowed(p)) return
  const breadth = clamp(.96 - .25*crowd + (rand()-.5)*.2,.62,1.04)
  const height = clamp(size,4,23)
  for (const t of trees) {
    const space = (height*breadth + t.height*t.breadth) * .114 + .55
    if (Math.abs(p.x-t.x) < space && distance(t,p) < space) return
  }
  trees.push(specimen(p, height, breadth, rand))
}

// Families of related crowns. Each has an elliptical footprint, a mature core
// and a loose skirt of shorter trees. Keep a broken sightline behind the piano.
export function spruces() {
  const rand = random(281), trees: Tree[] = []
  function grove(x: number, z: number, size: number, radius: number, count: number) {
    const axis = TAU*rand(), a = Math.cos(axis), b = Math.sin(axis)
    for (let i=0; i<count; i++) {
      const theta = rand()*TAU
      const f = i ? Math.sqrt(rand()) : 0
      const u = f*radius*Math.cos(theta), v = f*radius*.63*Math.sin(theta)
      const p = { x:x + a*u - b*v, z:z + b*u + a*v }
      if (p.x < -12 && p.x > -43 && Math.abs(p.z - 1) < 4 + (-p.x-17)*.15) continue
      const height = size * (1.04 - .48*f*f + .32*(rand()-.5))
      plant(trees, p, height, rand, 1-f)
    }
  }
  grove(-19, 13, 19, 9, 20)
  grove(-20,-16, 17, 8, 17)
  grove(18, 16, 16, 10, 20)
  grove(19,-12, 18, 9, 19)
  for (let i=0; i<47; i++) {
    const r = 23 + 49*rand(), angle = rand()*TAU
    grove(r*Math.cos(angle), r*Math.sin(angle), 13+9*rand(), 8+rand()*10, 16+rand()*19)
  }
  // Scattered recruits connect the groups without filling every opening.
  for (let i=0; i<155; i++) {
    const angle = rand()*TAU, r = 24+50*rand()
    const x = r*Math.cos(angle), z = r*Math.sin(angle)
    if (x < 0 && Math.abs(z) < 9 && r < 42) continue
    plant(trees, {x,z}, 5+rand()*10, rand, .2)
  }
  // A distant stand breaks the ridge behind the piano. Low recruits stagger
  // the two edges where the tall trees turn into open snow.
  grove(-53,-7,19,15,38)
  grove(-44,9,15,10,20)
  grove(-23,7,8,5,9)
  grove(-15,-12,7,5,9)
  // Lift one edge of the opening above the ridge. Tuck smaller trees
  // into the gap so the near crowns overlap the distant stand.
  grove(-27,-9,21,8,18)
  grove(-9,-20,20,6,10)
  return valley(trees,rand)
}

// Lower the forest behind the piano and step the sides in.
function valley(trees: Tree[], rand: () => number) {
  const kept = trees.flatMap(t => {
    const height = Math.min(t.height,treeRoom(t.x,t.z))
    return height < 4 ? [] : [{ ...t, height, layout: height < 8.5 && height < t.height ? form(height,t.breadth,rand()) : t.layout }]
  })
  const walls = VALLEY_TREES.map(([x,z,height]) => specimen({x,z},height,.92,rand))
  return [...kept.filter(t => walls.every(w => distance(w,t) > 2.6)), ...walls].slice(0,limit)
}
