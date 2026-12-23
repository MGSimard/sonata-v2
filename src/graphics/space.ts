// Places, turns and the matrices between them.

/** A place or direction as plain numbers. */
export type Point = [number, number, number]

/** If the limits cross, `least` wins. The Pianist's fingers rely on it. */
export const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value))

export class Vector3 {
  x: number; y: number; z: number
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z }

  set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; return this }
  copy(v: Vector3) { return this.set(v.x, v.y, v.z) }
  clone() { return new Vector3(this.x, this.y, this.z) }
  add(v: Vector3) { return this.addScaledVector(v, 1) }
  addScaledVector(v: Vector3, by: number) { return this.set(this.x + v.x * by, this.y + v.y * by, this.z + v.z * by) }
  sub(v: Vector3) { return this.subVectors(this, v) }
  subVectors(a: Vector3, b: Vector3) { return this.set(a.x - b.x, a.y - b.y, a.z - b.z) }
  multiplyScalar(by: number) { return this.set(this.x * by, this.y * by, this.z * by) }
  negate() { return this.set(-this.x, -this.y, -this.z) }
  dot(v: Vector3) { return this.x * v.x + this.y * v.y + this.z * v.z }
  cross(v: Vector3) { return this.crossVectors(this, v) }
  crossVectors(a: Vector3, b: Vector3) { return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x) }
  lengthSq() { return this.dot(this) }
  length() { return Math.sqrt(this.lengthSq()) }
  normalize() { return this.multiplyScalar(1 / (this.length() || 1)) }
  distanceToSquared(v: Vector3) { return (this.x - v.x) ** 2 + (this.y - v.y) ** 2 + (this.z - v.z) ** 2 }
  distanceTo(v: Vector3) { return Math.sqrt(this.distanceToSquared(v)) }
  lerp(to: Vector3, t: number) { return this.lerpVectors(this, to, t) }
  lerpVectors(a: Vector3, b: Vector3, t: number) { return this.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t) }
  applyQuaternion({ x: a, y: b, z: c, w }: Quaternion) {
    const { x, y, z } = this, p = 2 * (b * z - c * y), q = 2 * (c * x - a * z), r = 2 * (a * y - b * x)
    return this.set(x + w * p + b * r - c * q, y + w * q + c * p - a * r, z + w * r + a * q - b * p)
  }
  /** Moves a place. The matrix may not have perspective. */
  applyMatrix4({ elements: m }: Matrix4) {
    const { x, y, z } = this
    return this.set(m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, m[2]! * x + m[6]! * y + m[10]! * z + m[14]!)
  }
  /** Turns a direction and makes it one long. */
  transformDirection({ elements: m }: Matrix4) {
    const { x, y, z } = this
    return this.set(m[0]! * x + m[4]! * y + m[8]! * z, m[1]! * x + m[5]! * y + m[9]! * z, m[2]! * x + m[6]! * y + m[10]! * z).normalize()
  }
  toArray(): Point { return [this.x, this.y, this.z] }
}

export class Quaternion {
  x: number; y: number; z: number; w: number
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w }

  set(x: number, y: number, z: number, w: number) { this.x = x; this.y = y; this.z = z; this.w = w; return this }
  copy(q: Quaternion) { return this.set(q.x, q.y, q.z, q.w) }
  clone() { return new Quaternion(this.x, this.y, this.z, this.w) }
  invert() { return this.set(-this.x, -this.y, -this.z, this.w) }
  multiply(q: Quaternion) { return this.#product(this, q) }
  premultiply(q: Quaternion) { return this.#product(q, this) }
  #product(a: Quaternion, b: Quaternion) {
    return this.set(
      a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y, a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
      a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z)
  }
  normalize() {
    const long = Math.hypot(this.x, this.y, this.z, this.w)
    return long ? this.set(this.x / long, this.y / long, this.z / long, this.w / long) : this.set(0, 0, 0, 1)
  }
  setFromAxisAngle({ x, y, z }: Vector3, angle: number) {
    const s = Math.sin(angle / 2)
    return this.set(x * s, y * s, z * s, Math.cos(angle / 2))
  }
  /** Turns about x, then y, then z, each time about the axes of the world. */
  setFromAngles(x: number, y: number, z: number) {
    const a = Math.cos(x / 2), b = Math.cos(y / 2), c = Math.cos(z / 2), p = Math.sin(x / 2), q = Math.sin(y / 2), r = Math.sin(z / 2)
    return this.set(p * b * c - a * q * r, a * q * c + p * b * r, a * b * r - p * q * c, a * b * c + p * q * r)
  }
  /** The shortest turn from one direction to another, both one long. */
  setFromUnitVectors(from: Vector3, to: Vector3) {
    const w = from.dot(to) + 1
    if (w < 1e-8) return (Math.abs(from.x) > Math.abs(from.z) ? this.set(-from.y, from.x, 0, 0) : this.set(0, -from.z, from.y, 0)).normalize()
    return this.set(from.y * to.z - from.z * to.y, from.z * to.x - from.x * to.z, from.x * to.y - from.y * to.x, w).normalize()
  }
  /** The turn whose axes are these, each one long and square to the others. */
  setFromBasis(a: Vector3, b: Vector3, c: Vector3) {
    const trace = a.x + b.y + c.z
    if (trace > 0) {
      const s = .5 / Math.sqrt(trace + 1)
      return this.set((b.z - c.y) * s, (c.x - a.z) * s, (a.y - b.x) * s, .25 / s)
    }
    if (a.x > b.y && a.x > c.z) {
      const s = 2 * Math.sqrt(1 + a.x - b.y - c.z)
      return this.set(.25 * s, (b.x + a.y) / s, (c.x + a.z) / s, (b.z - c.y) / s)
    }
    if (b.y > c.z) {
      const s = 2 * Math.sqrt(1 + b.y - a.x - c.z)
      return this.set((b.x + a.y) / s, .25 * s, (c.y + b.z) / s, (c.x - a.z) / s)
    }
    const s = 2 * Math.sqrt(1 + c.z - a.x - b.y)
    return this.set((c.x + a.z) / s, (c.y + b.z) / s, .25 * s, (a.y - b.x) / s)
  }
  slerp(to: Quaternion, t: number) {
    const dot = this.x * to.x + this.y * to.y + this.z * to.z + this.w * to.w, near = Math.abs(dot)
    let a = 1 - t, b = t
    if (near < .9995) {
      const angle = Math.acos(near), sine = Math.sin(angle)
      a = Math.sin(a * angle) / sine
      b = Math.sin(b * angle) / sine
    }
    if (dot < 0) b = -b
    this.set(this.x * a + to.x * b, this.y * a + to.y * b, this.z * a + to.z * b, this.w * a + to.w * b)
    return near < .9995 ? this : this.normalize()
  }
  slerpQuaternions(from: Quaternion, to: Quaternion, t: number) { return this.copy(from).slerp(to, t) }
  /** Turns towards another by `most` radians. */
  rotateTowards(to: Quaternion, most: number) {
    const angle = 2 * Math.acos(Math.min(1, Math.abs(this.x * to.x + this.y * to.y + this.z * to.z + this.w * to.w)))
    return angle ? this.slerp(to, Math.min(1, most / angle)) : this
  }
}

/** Column by column, as the graphics card reads it. */
export class Matrix4 {
  elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

  clone() { return new Matrix4().copy(this) }
  copy({ elements }: Matrix4) { this.elements = elements.slice(); return this }
  compose({ x: px, y: py, z: pz }: Vector3, { x, y, z, w }: Quaternion, { x: a, y: b, z: c }: Vector3) {
    this.elements = [
      (1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0,
      2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0,
      2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, px, py, pz, 1]
    return this
  }
  makeScale(x: number, y: number, z: number) {
    this.elements = [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]
    return this
  }
  makeRotationX(angle: number) {
    const c = Math.cos(angle), s = Math.sin(angle)
    this.elements = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]
    return this
  }
  makeRotationZ(angle: number) {
    const c = Math.cos(angle), s = Math.sin(angle)
    this.elements = [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    return this
  }
  setPosition(x: number, y: number, z: number) {
    this.elements[12] = x; this.elements[13] = y; this.elements[14] = z
    return this
  }
  multiply(m: Matrix4) { return this.multiplyMatrices(this, m) }
  premultiply(m: Matrix4) { return this.multiplyMatrices(m, this) }
  multiplyMatrices({ elements: a }: Matrix4, { elements: b }: Matrix4) {
    const out = this.elements === a || this.elements === b ? new Array<number>(16) : this.elements
    for (let c = 0; c < 16; c += 4) {
      const x = b[c]!, y = b[c + 1]!, z = b[c + 2]!, w = b[c + 3]!
      for (let r = 0; r < 4; r++) out[c + r] = a[r]! * x + a[4 + r]! * y + a[8 + r]! * z + a[12 + r]! * w
    }
    this.elements = out
    return this
  }
  /** Undoes it. It may not have perspective. */
  invert() {
    const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = this.elements as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number]
    const p = e * i - f * h, q = c * h - b * i, r = b * f - c * e, one = 1 / (a * p + d * q + g * r)
    const m = [p, q, r, 0, f * g - d * i, a * i - c * g, c * d - a * f, 0, d * h - e * g, b * g - a * h, a * e - b * d, 0].map(v => v * one)
    this.elements = [...m, -(m[0]! * x + m[4]! * y + m[8]! * z), -(m[1]! * x + m[5]! * y + m[9]! * z), -(m[2]! * x + m[6]! * y + m[10]! * z), 1]
    return this
  }
  toArray(out: Float32Array, at = 0) { out.set(this.elements, at) }
}

/** One part of a skeleton, placed in the space of its parent. */
export class Bone {
  readonly name: string
  readonly position: Vector3
  readonly quaternion: Quaternion
  readonly scale: Vector3
  parent?: Bone
  readonly children: Bone[] = []
  readonly matrixWorld = new Matrix4()
  readonly #own = new Matrix4()

  constructor(name = "", position = new Vector3(), quaternion = new Quaternion(), scale = new Vector3(1, 1, 1)) {
    this.name = name
    this.position = position
    this.quaternion = quaternion
    this.scale = scale
  }

  add(child: Bone) { this.children.push(child); child.parent = this }
  find(name: string): Bone | undefined {
    if (this.name === name) return this
    for (const child of this.children) { const found = child.find(name); if (found) return found }
    return undefined
  }

  /** Works out where it is in the world, taking the parent's place as it stands. */
  #settle() {
    this.#own.compose(this.position, this.quaternion, this.scale)
    if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.#own)
    else this.matrixWorld.copy(this.#own)
  }
  /** Works out the places of this and everything it carries. */
  settle() {
    this.#settle()
    for (const child of this.children) child.settle()
  }
  /** Works out its own place, from the root down. */
  reach() {
    this.parent?.reach()
    this.#settle()
  }

  spot() {
    this.reach()
    const { elements } = this.matrixWorld
    return new Vector3(elements[12], elements[13], elements[14])
  }
  turn(out = new Quaternion()) {
    this.reach()
    const { elements: m } = this.matrixWorld, axis = (k: number) => new Vector3(m[k], m[k + 1], m[k + 2]).normalize()
    return out.setFromBasis(axis(0), axis(4), axis(8))
  }
}
