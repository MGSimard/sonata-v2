import { VALLEY_TREES, groundHeight, treeRoom } from "./winter-place"

export const varieties = ["Classic", "Staggered", "Young", "Sapling", "High crown", "Windswept", "Snowbound", "Old growth"] as const
export type Stand = { x: number, y: number, z: number, height: number, yaw: number, layout: number, breadth?: number }

export type Point = { x: number, z: number }
export type Tree = Stand & { pinned?: boolean }
export type Brush = "plant" | "clear" | "height" | "pin"
export type Stroke = { brush: Brush, path: Point[], radius: number, strength: number, height: number, seed: number, layout?: number }
export type Plan = { version: 1, seed: number, strokes: Stroke[], trees: Tree[] }
export const limit = 1400
export const inner = 17, outer = 75
export const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.z-b.z)
const TAU = 2 * Math.PI
const clamp = (v: number, min: number, max: number) => Math.min(max,Math.max(min,v))

function random(seed: number) {
  let n = seed
  return () => {
    n = (Math.imul(1664525,n) + 1013904223) >>> 0
    return n / 4294967296
  }
}

// The original placement stream consumes exactly one draw for shape.
// Switching families must leave the entire rest of the grove in place.
function form(height: number, breadth: number, roll: number) {
  const choices = height < 8.5 ? [2,2,2,3,3,3,1,2] :
    height < 11 ? [2,2,3,3,0,1,5,6] :
    height > 16.5 ? (breadth < .79 ? [4,4,4,7,0,1,5,7] : [7,7,5,6,0,1,6,0]) :
    breadth < .74 ? [4,4,0,0,1,1,5,7] : [0,0,1,1,5,5,6,7]
  return choices[Math.floor(roll*choices.length)]!
}

export function diversify(plan: Plan): Plan {
  const trees = plan.trees.map(t => {
    if (t.pinned) return t
    const hash = Math.imul(Math.round(t.x*100),73856093) ^ Math.imul(Math.round(t.z*100),19349663)
    return { ...t, layout: form(t.height,t.breadth ?? 1,random(hash ^ plan.seed)()) }
  })
  return { ...plan, trees }
}

function specimen(p: Point, height: number, breadth: number, rand: () => number, layout?: number): Tree {
  const yaw = rand()*TAU
  const automatic = form(height,breadth,rand())
  return { ...p, y: groundHeight(p.x,p.z) - .2, height, breadth, yaw, layout: layout ?? automatic }
}

function allowed(p: Point) {
  const r = Math.hypot(p.x,p.z)
  return r >= inner && r <= outer
}

function plant(trees: Tree[], p: Point, size: number, rand: () => number, crowd: number, layout?: number) {
  if (trees.length >= limit || !allowed(p)) return
  const breadth = clamp(.96 - .25*crowd + (rand()-.5)*.2,.62,1.04)
  const height = clamp(size,4,23)
  for (const t of trees) {
    const space = (height*breadth + t.height*(t.breadth ?? 1)) * .114 + .55
    if (Math.abs(p.x-t.x) < space && distance(t,p) < space) return
  }
  trees.push(specimen(p, height, breadth, rand, layout))
}

// Families of related crowns. Each has an elliptical footprint, a mature core
// and a loose skirt of shorter trees. Keep a broken sightline behind the piano.
export function initial(seed = 281, pins: Tree[] = []): Plan {
  const rand = random(seed)
  const trees = [...pins]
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
  return { version:1, seed, trees:valley(trees,rand), strokes:[] }
}

// Lower the forest behind the piano and step the sides in.
function valley(trees: Tree[], rand: () => number) {
  const kept = trees.flatMap(t => {
    if (t.pinned) return [t]
    const height = Math.min(t.height,treeRoom(t.x,t.z))
    return height < 4 ? [] : [{ ...t, height, layout: height < 8.5 && height < t.height ? form(height,t.breadth ?? 1,rand()) : t.layout }]
  })
  const walls = VALLEY_TREES.map(([x,z,height]) => specimen({x,z},height,.92,rand))
  return [...kept.filter(t => t.pinned || walls.every(w => distance(w,t) > 2.6)), ...walls].slice(0,limit)
}

export function apply(plan: Plan, stroke: Stroke): Plan {
  const {brush, path, radius, strength, height} = stroke
  const rand = random(stroke.seed)
  let trees = [...plan.trees]
  if (brush === "pin") {
    const p = path[0]!
    let nearest = 3, index = -1
    trees.forEach((t,i) => {
      const d = distance(t,p)
      if (d < nearest) { nearest = d; index = i }
    })
    if (index >= 0) {
      const t = trees[index]!
      trees[index] = { ...t, pinned: !t.pinned }
    } else if (allowed(p) && trees.length < limit) {
      trees.push({ ...specimen(p,height,.9,rand,stroke.layout), pinned:true })
    }
  } else if (brush === "plant") {
    // Sample only inside this stroke. Existing trees never move or reroll.
    for (const [i,p] of path.entries()) {
      const attempts = Math.ceil((i ? .14 : .44)*strength*radius*radius)
      for (let j=0; j<attempts; j++) {
        const a = TAU*rand(), f = j ? Math.sqrt(rand()) : 0
        const q = { x:p.x+radius*f*Math.cos(a), z:p.z+radius*f*Math.sin(a) }
        plant(trees, q, height*(1.04-.42*f*f + .32*(rand()-.5)), rand, (1-f)*strength, stroke.layout)
      }
    }
  } else {
    trees = trees.flatMap(t => {
      if (t.pinned) return [t]
      let d = radius
      for (const p of path) d = Math.min(d,distance(t,p))
      if (d >= radius) return [t]
      if (brush === "clear") return rand() < strength ? [] : [t]
      const weight = strength * Math.min(1, (1-d/radius)*2)
      return [{ ...t, height: t.height + (height-t.height)*weight }]
    })
  }
  if (trees.length === plan.trees.length && trees.every((t,i) => t === plan.trees[i])) return plan
  return { ...plan, trees, strokes:[...plan.strokes,stroke] }
}

export function readPlan(source: string): Plan {
  const p: Plan = JSON.parse(source)
  const validPoint = (q: Point) => Number.isFinite(q.x) && Number.isFinite(q.z)
  if (p.version !== 1 || !Number.isSafeInteger(p.seed) || !Array.isArray(p.trees) ||
    p.trees.length > limit || !Array.isArray(p.strokes) ||
    !p.strokes.every(s => ["plant","height","clear","pin"].includes(s.brush) &&
      [s.seed,s.radius,s.strength,s.height].every(Number.isFinite) && Array.isArray(s.path) && s.path.every(validPoint)) ||
    !p.trees.every(t => validPoint(t) && Math.hypot(t.x,t.z) >= 14 && Math.hypot(t.x,t.z) <= 125 && [t.y,t.yaw,t.height,t.breadth].every(Number.isFinite) &&
      t.height >= 4 && t.height <= 23 && t.breadth! > 0 && t.breadth! <= 1.1 &&
      Number.isInteger(t.layout) && t.layout >= 0 && t.layout < varieties.length && (t.pinned === undefined || typeof t.pinned === "boolean"))) {
    throw new Error("Invalid spruce plan")
  }
  return p
}
