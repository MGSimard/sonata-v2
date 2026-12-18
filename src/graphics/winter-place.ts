// Where things stand in the winter clearing, and the night light they share. Follows the concept sheet,
// assets/winter-clearing/05-concept-sheet.png: a round clearing ringed by spruces, the piano at its heart,
// lanterns in a loose ring around it. The piano stands at the origin, its keys toward +z. The opening view looks in from +x.

/** The cold light of the night sky: from high up, beyond the piano as the opening view sees it. */
export const KEY = [-.548, .818, -.177] as const

// The shore is still undecided: a round sheet under the piano, or one that also runs out toward the opening view.
// On the development server, ?ice=channel shows the second.
const channel = import.meta.env.DEV && new URLSearchParams(globalThis.location?.search).get("ice") === "channel"

/** Metres from the ice's edge: negative on the ice, positive on the snow. */
export function shore(x: number, z: number) {
  const a = Math.atan2(z, x)
  const ring = Math.hypot(x, z) - 5.35 - .34 * Math.sin(3 * a + 1) - .2 * Math.sin(5 * a + 2) - .1 * Math.sin(9 * a)
  if (!channel) return ring
  const run = Math.max(Math.abs(z - .6 * Math.sin(x * .4)) - 1.3 - .17 * x, x - 19, -x)
  const h = Math.max(1.4 - Math.abs(ring - run), 0) / 1.4
  return Math.min(ring, run) - h * h * .35
}

/** The same in GLSL. */
export const SHORE_GLSL = `
float shore(vec2 p) {
  float a = atan(p.y, p.x);
  float ring = length(p) - 5.35 - .34 * sin(3. * a + 1.) - .2 * sin(5. * a + 2.) - .1 * sin(9. * a);
  ${channel ? `float run = max(max(abs(p.y - .6 * sin(p.x * .4)) - 1.3 - .17 * p.x, p.x - 19.), -p.x);
  float h = max(1.4 - abs(ring - run), 0.) / 1.4;
  return min(ring, run) - h * h * .35;` : "return ring;"}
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

/** The snow before it drifts against the rocks. Level on the ice, banked along its shore, mounded toward the trees, rising to hills beyond them. */
function openGround(x: number, z: number) {
  const r = Math.hypot(x, z)
  const drifts = (valueNoise(x * .2, z * .2) * .5 + valueNoise(x * .7 + 7, z * .7) * .12) * smoothstep(5, 10, r)
  const mounds = valueNoise(x * .35 + 3, z * .35) ** 2 * 1.1 * smoothstep(8, 13, r)
  const bowl = 9 * smoothstep(22, 95, r) ** 2 + valueNoise(x * .035, z * .035) * 5 * smoothstep(24, 80, r)
  const off = shore(x, z)
  const bank = (.10 + .16 * valueNoise(x * .9 + 11, z * .9)) * smoothstep(-.05, .8, off)
  return (drifts + mounds + bowl) * smoothstep(0, 2.5, off) + bank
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

/** Eight lanterns in a loose ring: angle from +x in degrees, distance from the piano, and size. */
const LANTERN_RING = [[42, 7.1, 1.06], [80, 6.4, .92], [125, 7.6, 1], [165, 6.8, .95], [-155, 7.4, 1.03], [-115, 6.2, .92], [-92, 7.3, .97], [-38, 6.9, 1.1]] as const

export const ROCK_KINDS = "abcd"

/** Where each group of rocks gathers: its largest rock's place, width in metres and kind, then how many lie around it. */
const ROCK_GROUPS = [
  [1.6, 8.9, 2.5, "c", 2], [-.2, -9.3, 2.6, "d", 3], [-5.2, 8.6, 2.1, "a", 2], [-9.6, 3.6, 2.4, "b", 2],
  [-6.4, -8.6, 2.7, "c", 3], [8, -9.6, 2.3, "a", 2], [8.6, 9.4, 2.4, "d", 2], [-12.6, -5.6, 3, "b", 2],
] as const

/** Every rock, resting a little below the snow. `foot` is the height the snow reaches on it. */
export const ROCKS = (() => {
  const random = seeded(41)
  const rocks: { x: number; y: number; z: number; foot: number; size: number; turn: number; lean: number; kind: string }[] = []
  const stand = (x: number, z: number, size: number, kind: string) => {
    const level = openGround(x, z)
    rocks.push({ x, y: level - size * .05, z, foot: level + size * .085, size, turn: random() * Math.PI * 2, lean: (random() - .5) * .12, kind })
  }
  const lanterns = LANTERN_RING.map(([degrees, distance]) => [Math.cos(degrees * Math.PI / 180) * distance, Math.sin(degrees * Math.PI / 180) * distance] as const)
  for (const [x, z, size, kind, around] of ROCK_GROUPS) {
    stand(x, z, size, kind)
    for (let left = around, tries = 0; left > 0 && tries < 60; tries++) {
      // Smaller ones lie close in, mostly to either side along the shore.
      const small = size * (.18 + .55 * random() ** 1.7), a = random() * Math.PI * 2, reach = size * .42 + small * (.1 + 1.6 * random())
      const px = x + Math.cos(a) * reach, pz = z + Math.sin(a) * reach
      if (shore(px, pz) < .35 + small * .5 || lanterns.some(([lx, lz]) => Math.hypot(lx - px, lz - pz) < .55 + small * .5)) continue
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
    const away = Math.max(Math.hypot(x - rock.x, z - rock.z) - rock.size * .38, 0) / (rock.size * .62)
    if (away < 3) drift = Math.max(drift, rock.size * .085 * Math.exp(-away * away))
  }
  return openGround(x, z) + drift * smoothstep(0, .6, shore(x, z))
}

/** Where a lantern's flame burns, in metres above the ground at size 1 (see tools/blender/lantern.py). */
export const LANTERN_FLAME = .925

/** Where each lantern stands on the snow, the flame's height above it, and its size. */
export const LANTERNS = LANTERN_RING.map(([degrees, distance, size]) => {
  const a = degrees * Math.PI / 180, x = Math.cos(a) * distance, z = Math.sin(a) * distance
  return [x, groundHeight(x, z), z, LANTERN_FLAME * size, size] as const
})

/** The gold light inside the open piano, over the strings. */
export const PIANO_GLOW = [0, 1.02, -.95] as const

/** Every warm light, as x, y, z and strength. The piano's comes last. */
export const LIGHTS = [...LANTERNS.map(([x, y, z, flame]) => [x, y + flame, z, 1.15] as const), [...PIANO_GLOW, 5] as const]

const linear = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
const vec3 = (c: number[]) => `vec3(${c.map(v => v.toFixed(4)).join(",")})`

// Colours are linear light, from the sheet's palette. Objects store display-encoded colours, as the sky does.
export const NIGHT = `
const vec3 KEY = vec3(${KEY.join(",")});
// The piano's shading calls its key light SUN.
const vec3 SUN = KEY;
// Cold light from the sky, and the ambient night.
const vec3 SKYGLOW = vec3(.035,.050,.110);
const vec3 NIGHTSKY = vec3(.020,.030,.068);
// The sheet's orange, for the light the lanterns and the piano throw, and its cream for their hot hearts.
const vec3 EMBER = ${vec3(linear("#da8445").map((v, _, all) => v / all[0]!))};
const vec3 CREAM = ${vec3(linear("#f3ccab"))};
const int LIGHTS = ${LIGHTS.length};
const vec4 LANTERN[LIGHTS] = vec4[LIGHTS](${LIGHTS.map(l => `vec4(${l.map(v => v.toFixed(3)).join(",")})`).join(",")});
vec3 toLight(vec3 c) { return pow(max(c, vec3(0.)), vec3(2.2)); }
vec3 toDisplay(vec3 c) { return pow(max(c, vec3(0.)), vec3(1. / 2.2)); }
// Warm light from the lanterns and the piano, on a surface facing n.
vec3 lanternLight(vec3 p, vec3 n) {
  float sum = 0.;
  for (int i = 0; i < LIGHTS; i++) {
    vec3 d = LANTERN[i].xyz - p;
    float r2 = dot(d, d);
    sum += LANTERN[i].w * max(dot(n, d) * inversesqrt(r2), 0.) / (r2 + .25);
  }
  return mix(EMBER, CREAM, .25) * sum * 1.4;
}
// The same light where there is no surface, such as on a snowflake.
vec3 lanternGlow(vec3 p) {
  float sum = 0.;
  for (int i = 0; i < LIGHTS; i++) { vec3 d = LANTERN[i].xyz - p; sum += LANTERN[i].w / (dot(d, d) + .25); }
  return mix(EMBER, CREAM, .25) * sum;
}`

/** The air between the eye and an object, which fades it toward the night sky behind. Needs NIGHT first. */
export const AIR = `
uniform highp samplerCube environment;
vec3 atmosphere(vec3 c, vec3 fromEye) {
  float air = 1. - exp(-length(fromEye) * .015);
  vec3 ray = normalize(vec3(fromEye.x, abs(fromEye.y) * .5 + .02, fromEye.z));
  return toDisplay(mix(toLight(c), toLight(textureLod(environment, ray, 5.).rgb), air));
}`
