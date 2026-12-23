// Where things stand in the winter clearing, and the night light they share. Follows the concept sheet,
// assets/winter-clearing/05-concept-sheet.png: a round clearing ringed by spruces, the piano at its heart,
// lanterns in a loose ring around it. The piano stands at the origin, its keys toward +z. The opening view looks in from +x.

/** Toward the moon, which hangs low in the valley's gap as the opening view sees it. */
export const KEY: readonly [number, number, number] = [-.9245, .3746, .0702]

/** The valley runs this way from the piano, in x and z: straight away from the opening view. */
export const VALLEY = [-.99104, -.13357] as const
/** Metres down the valley, and metres to the right of its line. */
export const inValley = (x: number, z: number) => [x * VALLEY[0] + z * VALLEY[1], z * VALLEY[0] - x * VALLEY[1]] as const

const clamped = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
/** How far right of the valley's line the frozen stream runs, at each distance down it. */
export const streamAt = (down: number) => -4.2 * Math.sin(down * .11) * clamped(3, 14, down)

/** Metres from the ice's edge: negative on the ice, positive on the snow. A round sheet under the piano, fed by a stream from the valley. */
export function shore(x: number, z: number) {
  const a = Math.atan2(z, x)
  const ring = Math.hypot(x, z) - 5.35 - .34 * Math.sin(3 * a + 1) - .2 * Math.sin(5 * a + 2) - .1 * Math.sin(9 * a)
  const [down, right] = inValley(x, z)
  const run = Math.max(Math.abs(right - streamAt(down)) - 1.25 - .03 * down - .3 * Math.sin(down * .37), down - 88, 2 - down)
  const h = Math.max(1.8 - Math.abs(ring - run), 0) / 1.8
  return Math.min(ring, run) - h * h * .45
}

/** The same in GLSL. */
export const SHORE_GLSL = `
float shore(vec2 p) {
  float a = atan(p.y, p.x);
  float ring = length(p) - 5.35 - .34 * sin(3. * a + 1.) - .2 * sin(5. * a + 2.) - .1 * sin(9. * a);
  const vec2 V = vec2(${VALLEY.join(",")});
  float down = dot(p, V), right = p.y * V.x - p.x * V.y;
  float run = abs(right + 4.2 * sin(down * .11) * smoothstep(3., 14., down)) - 1.25 - .03 * down - .3 * sin(down * .37);
  run = max(max(run, down - 88.), 2. - down);
  float h = max(1.8 - abs(ring - run), 0.) / 1.8;
  return min(ring, run) - h * h * .45;
}`

const hash = (x: number, y: number) => {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}
const smooth = (t: number) => t * t * (3 - 2 * t)
export const smoothstep = (from: number, to: number, x: number) => smooth(Math.min(1, Math.max(0, (x - from) / (to - from))))
function valueNoise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y)
  const p = smooth(x - i), q = smooth(y - j)
  const near = hash(i, j) * (1 - p) + hash(i + 1, j) * p
  const far = hash(i, j + 1) * (1 - p) + hash(i + 1, j + 1) * p
  return near * (1 - q) + far * q
}

/** The snow before it drifts against the rocks. Level on the ice, banked along its shore, mounded toward the trees, rising to hills beyond them. The valley's floor stays open and climbs gently, so a low eye can follow the stream up it. */
function openGround(x: number, z: number) {
  const r = Math.hypot(x, z), [down, right] = inValley(x, z)
  const flank = 1 - (1 - smoothstep(5, 22, Math.abs(right - streamAt(down)))) * smoothstep(6, 14, down)
  const floor = 4.6 * smoothstep(7, 58, down)
  const drifts = (valueNoise(x * .2, z * .2) * .5 + valueNoise(x * .7 + 7, z * .7) * .12) * smoothstep(5, 10, r)
  const mounds = valueNoise(x * .35 + 3, z * .35) ** 2 * 1.1 * smoothstep(8, 13, r)
  const bowl = 9 * smoothstep(22, 95, r) ** 2 + valueNoise(x * .035, z * .035) * 5 * smoothstep(24, 80, r)
  const off = shore(x, z)
  const bank = (.10 + .16 * valueNoise(x * .9 + 11, z * .9)) * smoothstep(-.05, .8, off)
  return ((drifts + mounds) * (.2 + .8 * flank) + bowl * (.3 + .7 * flank)) * smoothstep(0, 2.5, off) + floor + bank
}

/** A repeatable sequence between 0 and 1, so the clearing is the same every visit. */
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Gaps the small rocks leave open around the ice: angle from +x in degrees, and distance from the piano. */
const GAPS = [[42, 7.1], [80, 6.4], [125, 7.6], [165, 6.8], [-155, 7.4], [-115, 6.2], [-92, 7.3], [-38, 6.9]] as const

export const ROCK_KINDS = "abcd"

/** Where each group of rocks gathers: its largest rock's place, width in metres and kind, then how many lie around it. */
const ROCK_GROUPS = [
  [1.6, 8.9, 2.5, "c", 2], [-.2, -9.3, 2.6, "d", 3], [-5.2, 8.6, 2.1, "a", 2], [-9.6, 3.6, 2.4, "b", 2],
  [-6.4, -8.6, 2.7, "c", 3], [10.6, -12.6, 2.3, "a", 2], [13.2, 11.6, 2.4, "d", 2], [-12.6, -5.6, 3, "b", 2],
] as const

/** Every rock, resting a little below the snow. `foot` is the height the snow reaches on it. */
export const ROCKS = (() => {
  const random = seeded(41)
  const rocks: { x: number; y: number; z: number; foot: number; size: number; turn: number; lean: number; kind: string }[] = []
  const stand = (x: number, z: number, size: number, kind: string) => {
    const level = openGround(x, z)
    rocks.push({ x, y: level - size * .05, z, foot: level + size * .085, size, turn: random() * Math.PI * 2, lean: (random() - .5) * .12, kind })
  }
  const gaps = GAPS.map(([degrees, distance]) => [Math.cos(degrees * Math.PI / 180) * distance, Math.sin(degrees * Math.PI / 180) * distance] as const)
  for (const [x, z, size, kind, around] of ROCK_GROUPS) {
    stand(x, z, size, kind)
    for (let left = around, tries = 0; left > 0 && tries < 60; tries++) {
      // Smaller ones lie close in, mostly to either side along the shore.
      const small = size * (.18 + .55 * random() ** 1.7), a = random() * Math.PI * 2, reach = size * .42 + small * (.1 + 1.6 * random())
      const px = x + Math.cos(a) * reach, pz = z + Math.sin(a) * reach
      if (shore(px, pz) < .35 + small * .5 || gaps.some(([lx, lz]) => Math.hypot(lx - px, lz - pz) < .55 + small * .5)) continue
      if (rocks.some(rock => Math.hypot(rock.x - px, rock.z - pz) < (rock.size + small) * .33)) continue
      stand(px, pz, small, ROCK_KINDS[Math.floor(random() * 4)]!)
      left--
    }
  }
  return rocks
})()

/** Height of the snow, drifted up against the rocks. */
export function groundHeight(x: number, z: number) {
  let drift = 0
  for (const rock of ROCKS) {
    if ((x - rock.x) ** 2 + (z - rock.z) ** 2 > (rock.size * 2.25) ** 2) continue
    const away = Math.max(Math.hypot(x - rock.x, z - rock.z) - rock.size * .38, 0) / (rock.size * .62)
    if (away < 3) drift = Math.max(drift, rock.size * .085 * Math.exp(-away * away))
  }
  return openGround(x, z) + drift * smoothstep(0, .6, shore(x, z))
}

/** The tallest a treetop may stand, in degrees above the opening view's horizon, at each angle from the valley's line: low behind the piano, climbing to the sides. */
const SKYLINE = [[0, 5], [5, 6], [10, 8.5], [15, 12.5], [20, 17], [26, 23], [34, 33], [60, 50]] as const
/** Where the opening view stands, down at the snow. */
const OPENING = [12.47, .76, .88] as const

/** How tall a tree may grow here, in metres. Nothing grows on the ice. */
export function treeRoom(x: number, z: number) {
  if (shore(x, z) < 2) return 0
  const [down, right] = inValley(x - OPENING[0], z - OPENING[2])
  const a = Math.abs(Math.atan2(right, down)) * 180 / Math.PI
  const i = SKYLINE.findIndex(([at]) => a <= at)
  if (i < 0) return Infinity
  const [x1, y1] = SKYLINE[i]!, [x0, y0] = SKYLINE[Math.max(0, i - 1)]!
  const up = y0 + (y1 - y0) * (a - x0) / (x1 - x0 || 1)
  // No two tops line up.
  const uneven = .86 + .24 * Math.abs(Math.sin(x * 5.1 + z * 3.7))
  return OPENING[1] + Math.hypot(down, right) * Math.tan(up * Math.PI / 180) * uneven - groundHeight(x, z)
}

/** Trees that make the valley, as x, z and height: tall ones stepping down each side of the clearing, then a far wood that closes its end around the stream. */
export const VALLEY_TREES = (() => {
  const trees: [number, number, number][] = [
    [4.5, 15.2, 21], [-.5, 14.2, 17], [-5.5, 14.6, 14], [-10.5, 13, 10.5], [-14.5, 10.2, 8], [8.6, 14.8, 12],
    [4.2, -15.4, 20], [-1.2, -14.6, 16], [-6.2, -14.4, 13], [-11.2, -12.4, 9.5], [-15, -9.4, 7], [8.8, -14.4, 14],
  ]
  const random = seeded(19)
  for (let tries = 0; trees.length < 120 && tries < 900; tries++) {
    const down = 58 + 48 * random(), right = (random() - .5) * 84
    const height = 4.5 + 4.5 * random() + Math.abs(right) * .06
    if (Math.abs(right - streamAt(down)) < 3.2 + .05 * down) continue
    const x = VALLEY[0] * down - VALLEY[1] * right, z = VALLEY[1] * down + VALLEY[0] * right
    if (trees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 1.3 + height * .12)) continue
    trees.push([x, z, height])
  }
  return trees
})()

/**
 * The player's hand lantern on the ice: where it stands, then its flame's height above its foot (see tools/blender/hand_lantern.py).
 * Once seated, they leaned to the right and set it down at arm's length, by the piano's front caster and clear of their feet.
 */
export const HAND_LANTERN = [.78, 0, .28, .104] as const

/** The only warm light: its flame, as x, y and z, and its strength. */
export const LAMP = [HAND_LANTERN[0], HAND_LANTERN[1] + HAND_LANTERN[3], HAND_LANTERN[2], 7.5] as const

const linear = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
const vec3 = (c: number[]) => `vec3(${c.map(v => v.toFixed(4)).join(",")})`

// Colours are linear light, from the sheet's palette. Objects store display-encoded colours, as the sky does.
export const NIGHT = `
const vec3 KEY = vec3(${KEY.join(",")});
// The piano's shading calls its key light SUN.
const vec3 SUN = KEY;
// Cold light from the sky, and the ambient night.
// Both shift as the moon gives way to the aurora. Left alone, they stand at zero.
uniform vec3 uMoonShift, uSkyShift;
#define SKYGLOW (vec3(.035,.050,.110) + uMoonShift)
#define NIGHTSKY (vec3(.020,.030,.068) + uSkyShift)
// The sheet's orange, for the light the lantern throws, and its cream for the flame's hot heart.
const vec3 EMBER = ${vec3(linear("#da8445").map((v, _, all) => v / all[0]!))};
const vec3 CREAM = ${vec3(linear("#f3ccab"))};
const vec4 LANTERN = vec4(${LAMP.map(v => v.toFixed(3)).join(",")});
vec3 toLight(vec3 c) { return pow(max(c, vec3(0.)), vec3(2.2)); }
vec3 toDisplay(vec3 c) { return pow(max(c, vec3(0.)), vec3(1. / 2.2)); }
// Warm light from the lantern, on a surface facing n.
vec3 lanternLight(vec3 p, vec3 n) {
  vec3 d = LANTERN.xyz - p;
  float r2 = dot(d, d);
  return mix(EMBER, CREAM, .25) * LANTERN.w * max(dot(n, d) * inversesqrt(r2), 0.) / (r2 + .9) * 1.4;
}
// How much of the lantern shows from a point, past the piano's case. The case is two boxes: the keybed, and the taller part behind it.
float pastBox(vec3 from, vec3 low, vec3 high) {
  vec3 to = LANTERN.xyz - from, a = (low - from) / to, b = (high - from) / to;
  vec3 near = min(a, b), far = max(a, b);
  return step(min(min(far.x, far.y), min(far.z, 1.)), max(max(near.x, near.y), max(near.z, 0.)));
}
float pastCase(vec3 from) {
  if (from.y < .57) return 1.;
  return pastBox(from, vec3(-.77, .58, -2.4), vec3(.77, .94, .01)) * pastBox(from, vec3(-.77, .58, 0.), vec3(.77, .70, .19));
}
// The same light where there is no surface, such as on a snowflake.
vec3 lanternGlow(vec3 p) {
  vec3 d = LANTERN.xyz - p;
  return mix(EMBER, CREAM, .25) * LANTERN.w / (dot(d, d) + .9);
}`

/** The air between the eye and an object, which fades it toward the night sky behind. Needs NIGHT first. */
export const AIR = `
uniform highp samplerCube environment;
vec3 atmosphere(vec3 c, vec3 fromEye) {
  float air = 1. - exp(-length(fromEye) * .015);
  vec3 ray = normalize(vec3(fromEye.x, abs(fromEye.y) * .5 + .02, fromEye.z));
  return toDisplay(mix(toLight(c), toLight(textureLod(environment, ray, 5.).rgb), air));
}`
