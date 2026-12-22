import {
  BufferGeometry, CubeCamera, type CubeTexture, DataTexture, DoubleSide, Float32BufferAttribute, FrontSide,
  Group, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshStandardMaterial, OrthographicCamera, PerspectiveCamera, Scene,
  ShaderMaterial, type Side, SRGBColorSpace, Texture, Vector3, WebGLCubeRenderTarget, WebGLRenderer, WebGLRenderTarget,
} from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import type { Moment } from "../audio/ambience"
import { addAtmosphere, type FigureLook } from "./atmosphere"
import { pianoLighting, bouncedLight, castInSunlight, roomShadows, sunDust } from "./after-hours-light"
import { AfterHoursMusic } from "./after-hours-music"
import {
  BANQUETTE, CASE, CEILING, CONSOLE, CORNER, corner, COVE, DAYLIGHT, DECK, DISPLAY, GLOW, NICHE, NOOK, PANEL_FROM,
  type Plan, PIANO_BOX, ROOM, RUG, SLATS, SUN, TABLE, TEA_TABLE, WALLS, WINDOW,
} from "./after-hours-place"
import { type Finish, PHOTO, SURFACES, SURROUNDINGS } from "./after-hours-surfaces"
import seatPlan from "./banquette.json"
import doorPlan from "./door.json"
import tablePlan from "./lamp-table.json"
import { Glare, type GlareLook } from "./glare"
import { seatedPianist } from "./pianist"
import { smooth } from "./palette"
import { BENCH, benchCentre } from "./bench"
import { loadPiano, type PianoLook } from "./piano"
import type { Quality } from "./protocol"
import { displayJacket, recordWall } from "./record-wall"
import { library } from "./library"
import type { SceneSpec } from "./scene"
import { fitLens, type Point, type SceneView } from "./view"

// The listening room, lit only by the lamp, the cove, the shelf strips and the window: a little night, or the sun
// during awakening. The piano and the player are Sonata's own.

/** Where the contact shadows are mapped on the floor, in x and z, and how many map texels make a metre. */
const CONTACT = { x: WALLS.back - .2, z: WALLS.shelves - .2, width: WALLS.front - WALLS.back + .4, depth: WALLS.curtains - WALLS.shelves + .4, perMetre: 64 }

const VERTEX = `
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vUv;
#if defined(FINISH_DISPLAY) || defined(FINISH_LEATHER) || defined(TIMBER)
varying vec3 vTint;
#endif
#ifdef HIDE_MAPS
attribute vec4 tangent;
varying vec4 vTangent;
#endif
#ifdef FINISH_RECORDS
// Location across the fold, a stable print number, and the cover on each side of an LP.
varying vec3 vSleeve;
#endif
#ifdef FINISH_BOOKS
// Where on its box, a stable number for each book, and which side of the box.
varying vec4 vBook;
varying vec3 vFace;
#endif
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.);
  vWorld = w.xyz;
  vNormal = mat3(m) * normal;
  vUv = uv;
  #ifdef FINISH_DISPLAY
  vTint = instanceColor;
  #endif
  #if defined(FINISH_LEATHER) || defined(TIMBER)
  vTint = color.rgb;
  #endif
  #ifdef HIDE_MAPS
  vTangent = vec4(mat3(m) * tangent.xyz, tangent.w);
  #endif
  #ifdef FINISH_RECORDS
  vSleeve = vec3(position.x, fract(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))), abs(normal.x));
  #endif
  #ifdef FINISH_BOOKS
  vBook = vec4(position, fract(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))));
  vFace = normal;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const FRAGMENT = `
uniform vec3 uColor, uGlow;
uniform float uShade;
uniform bool survey;
uniform sampler2D uContact;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vUv;
#if defined(FINISH_DISPLAY) || defined(FINISH_LEATHER) || defined(TIMBER)
varying vec3 vTint;
#endif
#ifdef FINISH_RECORDS
varying vec3 vSleeve;
#endif
#ifdef FINISH_BOOKS
varying vec4 vBook;
varying vec3 vFace;
#endif
${ROOM}
${SURROUNDINGS}
${SURFACES}
void main() {
  vec3 eye = normalize(vWorld - cameraPosition);
  #ifdef FINISH_NIGHT
  if (survey) discard;
  gl_FragColor = vec4(toDisplay(throughWindow(eye) + sunShaft(cameraPosition, vWorld - cameraPosition)), 1.);
  return;
  #endif
  #ifdef FINISH_GLASS
  if (survey) discard;
  // Smoked, curved glass. The room reflection moves across the panes as the eye travels.
  vec3 normal = normalize(vNormal);
  vec3 reflected = reflect(eye, normal);
  float grazing = pow(1. - clamp(dot(-eye, normal), 0., 1.), 4.);
  vec3 seen = surroundings(vWorld, reflected, .068);
  // The window slit and its curtains are finer than the room capture at this angle.
  vec3 windowRay = normalize(WINDOW - vWorld);
  float slit = length(normalize(windowRay.xz) - normalize(reflected.xz));
  seen += mix(vec3(.087, .122, .165), vec3(1.7, .92, .43), uDawn) * exp(-slit * slit * 920.) * (1. - smoothstep(.12, .46, abs(reflected.y)));
  float slot = exp(-pow(abs(reflected.y - .315) * 66., 2.));
  seen += uElectric * vec3(.17, .074, .026) * slot * smoothstep(-.21, .28, reflected.x);
  float lamp = length(normalize(LAMP - vWorld) - reflected);
  seen += uElectric * vec3(1., .66, .34) * (.56 * exp(-lamp * lamp * 62.) + .054 * exp(-lamp * lamp * 4.));
  // A diffuse reflection of the bright plaster next to the lamp. Its edge follows the bend.
  float light = reflected.x + .21 * reflected.y;
  float band = smoothstep(.21, .50, light) * (1. - smoothstep(.5, .54, light));
  seen += uElectric * vec3(.128, .102, .077) * band * max(0., reflected.z);
  float door = fract((vUv.x - ${NICHE.left.toFixed(3)}) * ${(DISPLAY.doors / (DISPLAY.end - NICHE.left)).toFixed(5)});
  float bevel = exp(-abs(door - .017) * 152.) + .45 * exp(-abs(door - .981) * 172.);
  seen += vec3(.2, .133, .082) * bevel;
  gl_FragColor = vec4(toDisplay(seen * vec3(.92, 1., 1.04) + vec3(.004, .006, .007)), .325 + .47 * grazing);
  return;
  #endif
  Surface s = Surface(toLight(uColor), normalize(vNormal) * (gl_FrontFacing ? 1. : -1.), vec3(0.), .5, 0., 1.);
  dress(s);
  #ifdef FINISH_DISPLAY
  s.albedo *= vTint;
  #endif
  vec2 at = (vWorld.xz - vec2(${CONTACT.x.toFixed(3)}, ${CONTACT.z.toFixed(3)})) / vec2(${CONTACT.width.toFixed(3)}, ${CONTACT.depth.toFixed(3)});
  float open = mix(1., texture(uContact, at).r, uShade), facing = clamp(dot(s.n, -eye), 0., 1.);
  float lampOpen = lampVisibility(vWorld, s.n);
  vec3 direct = directLight(vWorld, s.n, lampOpen);
  if (survey) {
    // Record linear diffuse return and distance, before the view-dependent reflections and glare.
    gl_FragColor = vec4(s.albedo * direct * open, length(vWorld - cameraPosition));
    return;
  }
  vec3 c = s.albedo * (direct + fillLight(vWorld, s.n) * cornerShade(vWorld, s.n)) * (1. + s.sheen * pow(1. - facing, 3.));
  #ifdef FINISH_VELVET
  c += velvetSheen(s, eye, facing);
  #endif
  #ifdef GLOSSY
  // Fresnel, held back at a glancing angle on soft finishes.
  vec3 mirrored = s.gloss + (max(vec3(1. - s.blur), s.gloss) - s.gloss) * pow(1. - facing, 5.);
  vec3 reflectionNormal = s.n;
  #ifdef FINISH_FLOOR
  reflectionNormal = vec3(0., 1., 0.);
  #elif defined(HIDE_MAPS)
  // The reflection follows the cushion. The pores break up the smaller highlights
  // without making neighbouring pixels choose different levels of blur in the room capture.
  reflectionNormal = normalize(vNormal);
  #endif
  c += mirrored * (surroundings(vWorld, reflect(eye, reflectionNormal), s.blur) + lampOpen * glint(vWorld, s.n, eye, s.blur));
  #elif defined(FINISH_DARK)
  if (uMetallic || uGlazed) {
    c += s.gloss * (surroundings(vWorld, reflect(eye, s.n), s.blur) + lampOpen * glint(vWorld, s.n, eye, s.blur));
  }
  #endif
  #ifdef FINISH_LEATHER
  c *= vTint;
  #endif
  #ifdef FINISH_BRASS
  c = turnedMetal(s, eye, lampOpen);
  #endif
  #ifdef FINISH_JACKET
  c *= headphonesShadow(vWorld.xz);
  #endif
  #ifdef FINISH_HEADPHONES
  // Warm reflection across the upper rim, with less fill down against the paper.
  float strip = pow(max(0., reflect(eye, s.n).y), 9.);
  c += vec3(.87, .59, .38) * s.gloss * strip;
  c *= .29 + .71 * smoothstep(${tablePlan.height}, ${tablePlan.height + .04}, vWorld.y);
  #endif
  #ifdef FINISH_DISPLAY
  float base = vWorld.y < ${NICHE.boards[0]} ? ${NICHE.counter}
             : vWorld.y < ${NICHE.boards[1]} ? ${(NICHE.boards[0]+NICHE.thickness).toFixed(3)}
             : ${(NICHE.boards[1]+NICHE.thickness).toFixed(3)};
  c *= .4 + .6 * smoothstep(base, base + .058, vWorld.y);
  vec3 bounce = reflect(eye, s.n);
  float slot = exp(-pow(abs(bounce.y - .57) * 8., 2.));
  c += uElectric * vec3(1., .62, .28) * s.gloss * (slot + .31 * pow(max(bounce.y, 0.), 5.));
  if (panelPosition(vWorld).y < 0.) c += uElectric * vec3(.36,.21,.084) * vTint * (.55 + 1.3 * slot);
  #endif
  #ifdef SHELF_WOOD
  c = shelfFinish(c, s.n, eye);
  #endif
  #ifdef LIBRARY_WOOD
  c = libraryFinish(c, s.n);
  #endif
  #ifdef FINISH_RECORDS
  float crest = smoothstep(.928, 1., vUv.y);
  float spine = (1. - vSleeve.z) * (1. - abs(s.n.y));
  c += uElectric * vec3(1., .57, .31) * spine * (s.albedo * .305 + vec3(.007 + .055 * crest));
  c *= vec3(.91, .84, .77) / (1. + .26 * c);
  #endif
  #ifdef FINISH_DECK
  // The light behind the shelf lip reflects along polished rims and the tonearm.
  vec3 ray = reflect(eye, s.n);
  float bar = exp(-pow(abs(ray.z - .44) * 6., 2.)) * smoothstep(.03, .4, ray.y);
  float line = exp(-pow(abs(ray.y - .45) * 4.8, 2.));
  float shine = .38 * pow(max(ray.y, 0.), 6.) + 2.6 * bar + (.16 + 1.65 * line) * uMetal;
  // The bevel under the record catches the short end of the light bar at a grazing angle.
  float height = vWorld.y - ${NICHE.counter};
  vec2 radial = vWorld.xz - vec2(${(DECK[0] - .047).toFixed(3)}, ${DECK[1].toFixed(3)});
  float rim = within(height, .1, .108) * within(length(radial), .15, .156);
  shine += rim * (.49 + 6. * pow(max(0., dot(normalize(radial), vec2(.55, .835))), 32.));
  c += uElectric * s.gloss * vec3(1., .69, .41) * shine;
  c *= .21 + .79 * smoothstep(0., .026, height);
  #endif
  #ifdef FINISH_SHADE
  vec3 linen = texture(uFlax, vUv).rgb;
  c = uElectric * uGlow * linen + uDawn * (.25 + .17 * linen) * (windowLight(vWorld, s.n) + fillLight(vWorld, s.n));
  #else
  c = c * open + uElectric * uGlow * s.glow;
  #endif
  float wrap = dot(uGlow, vec3(1.)) > 0. ? 1. : .2;
  #ifdef FINISH_BRASS
  // The fine brass inlay needs the same subpixel smoothing as the piano's hardware.
  if (!uBronze && vWorld.y < ${tablePlan.height} + .001) wrap = -wrap;
  #endif
  gl_FragColor = vec4(toDisplay(c + sunShaft(cameraPosition, vWorld - cameraPosition)), wrap);
}`

const display = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]

/** Base colours of the finishes, display-encoded. The finishes vary them. */
const CLAY = {
  plaster: "#a18168", panel: "#453026", dark: "#211919", ceiling: "#4c3225", floor: "#604130",
  velvet: "#52232a", wood: "#60412d", records: "#6b5b4c", metal: "#26221f",
} as const

const contactShadow = { value: null as Texture | null }
/** The room's photograph, for what glossy surfaces mirror. Empty while it is taken. */
const photograph = { value: null as CubeTexture | null }

type Options = { tone?: keyof typeof CLAY, glow?: number[], contact?: boolean, side?: Side, grain?: string }

/** A finish for a surface: its colour from CLAY (its own unless `tone` names another), any glow, contact shadow, and for wood a GLSL grain direction. */
function finish(kind: Finish, { tone, glow = [0, 0, 0], contact = false, side = DoubleSide, grain }: Options = {}) {
  const color = tone ?? (kind in CLAY ? kind as keyof typeof CLAY : undefined)
  return new ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, side,
    // Share the lighting program between finishes that differ only in their parameters.
    defines: { [`FINISH_${kind === "bronze" ? "BRASS" : kind.toUpperCase()}`]: "", ...(grain ? { GRAIN: grain } : {}) },
    uniforms: {
      uColor: { value: new Vector3(...(color ? display(CLAY[color]) : [0, 0, 0])) }, uGlow: { value: new Vector3(...glow) },
      uShade: { value: contact ? 1 : 0 }, uContact: contactShadow, room: photograph,
      uBronze: { value: kind === "bronze" }, uMetallic: { value: false }, uGlazed: { value: false },
    },
  })
}

/** A strip of wall along a path, from `bottom` to `top`, facing into the room, which lies to the left of the way the path runs. */
function wall(path: readonly Plan[], bottom: number, top: number, inset = 0, start = 0) {
  const position: number[] = [], normal: number[] = [], uv: number[] = []
  const lengths = lengthsAlong(path)
  const inward = path.map((_, i) => {
    const a = path[Math.max(0, i - 1)]!, b = path[Math.min(path.length - 1, i + 1)]!
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz)
    return [-dz / l, dx / l] as const
  })
  const at = (i: number, y: number) => [path[i]![0] + inward[i]![0] * inset, y, path[i]![1] + inward[i]![1] * inset]
  const facing = (i: number) => [inward[i]![0], 0, inward[i]![1]]
  for (let i = 0; i < path.length - 1; i++) {
    const [a, b, c, d] = [at(i, bottom), at(i + 1, bottom), at(i + 1, top), at(i, top)]
    position.push(...a!, ...b!, ...c!, ...a!, ...c!, ...d!)
    normal.push(...facing(i), ...facing(i + 1), ...facing(i + 1), ...facing(i), ...facing(i + 1), ...facing(i))
    const [u, v] = [start + lengths[i]!, start + lengths[i + 1]!]
    uv.push(u, bottom, v, bottom, v, top, u, bottom, v, top, u, top)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3))
  geometry.setAttribute("normal", new Float32BufferAttribute(normal, 3))
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2))
  return geometry
}

/** How far along a path each of its points lies, in metres. */
function lengthsAlong(path: readonly Plan[]) {
  const lengths = [0]
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]))
  return lengths
}

/** Keep the Blender materials' maps and apply the same lights and reflections as the piano. */
async function furniture(file: string, at: Plan, material: (source: MeshStandardMaterial) => ShaderMaterial) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/after-hours/${file}.glb`)
  const finishes = new Map<MeshStandardMaterial, ShaderMaterial>()
  scene.traverse(part => {
    if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return
    const source = part.material
    let surface = finishes.get(source)
    if (!surface) {
      surface = material(source)
      surface.uniforms.uRoughness = { value: source.roughness }
      finishes.set(source, surface)
    }
    part.material = surface
  })
  scene.position.set(at[0], 0, at[1])
  return scene
}

function timberFinish(source: MeshStandardMaterial) {
  if (!source.map) throw new Error("Missing walnut grain")
  const floor = source.userData.finish === "floor"
  const surface = finish(floor ? "floor" : "ceiling", { contact: floor, side: FrontSide })
  surface.vertexColors = true
  surface.defines.TIMBER = ""
  source.map.anisotropy = 8
  surface.uniforms.uTimber = { value: source.map }
  return surface
}

function nookFinish(source: MeshStandardMaterial) {
  const wood = source.userData.finish === "walnut"
  const surface = wood ? finish("wood", { side: FrontSide, grain: "vec2(vWorld.y, vUv.x)" })
    : finish("dark", { side: FrontSide })
  surface.defines[wood ? "SLAT" : "FELT"] = ""
  surface.uniforms.uColor!.value = source.color.clone().convertLinearToSRGB()
  return surface
}

function wool(source: MeshStandardMaterial) {
  if (!source.map) throw new Error("Missing woven rug pattern")
  const surface = finish("rug", { contact: true, side: FrontSide })
  source.map.anisotropy = 8
  surface.uniforms.uWool = { value: source.map }
  return surface
}

function upholstery(source: MeshStandardMaterial) {
  const surface = finish("leather", { side: FrontSide })
  surface.vertexColors = true
  surface.uniforms.uColor!.value = source.color.clone().convertLinearToSRGB()
  if (source.map && source.normalMap) {
    surface.defines.HIDE_MAPS = ""
    surface.uniforms.uHide = { value: source.map }
    surface.uniforms.uGrain = { value: source.normalMap }
  }
  return surface
}

function lampFinish(source: MeshStandardMaterial) {
  // The generator tags each material so repeated Blender passes can safely rename the parts.
  const kind = source.userData.finish
  const glow = source.emissive.clone().multiplyScalar(source.emissiveIntensity).toArray()
  if (kind === "bulb" || kind === "liner" || kind === "tape") return finish("glow", { glow, side: FrontSide })
  if (kind === "shade" && source.emissiveMap) {
    const surface = finish("shade", { glow, side: FrontSide })
    surface.uniforms.uFlax = { value: source.emissiveMap }
    return surface
  }
  if (kind === "walnut" || kind === "brass" || kind === "bronze" || kind === "dark") {
    const surface = finish(kind, { side: FrontSide })
    surface.uniforms.uColor!.value = source.color.clone().convertLinearToSRGB()
    if (kind === "walnut") surface.uniforms.uWood = { value: source.map }
    return surface
  }
  throw new Error(`Unknown lamp or table material: ${source.name}`)
}

function decorFinish(source: MeshStandardMaterial) {
  const kind = source.userData.finish
  if (kind === "print") {
    if (!source.map) throw new Error("Missing Nocturne print")
    const print = finish("print", { side: FrontSide })
    print.uniforms.uPrint = { value: source.map }
    return print
  }
  const wood = ["walnut", "edge", "reed", "ebony"].includes(kind)
  const surface = wood
    ? finish("wood", { grain: "vec2(vWorld.z + vWorld.x, vWorld.y + abs(vNormal.y) * vWorld.x)" })
    : finish("dark")
  surface.uniforms.uColor!.value = source.color.clone().convertLinearToSRGB()
  if (wood) surface.defines.DECOR_WOOD = ""
  else if (kind === "brass" || kind === "bronze") surface.uniforms.uMetallic!.value = true
  else if (["celadon", "ivory", "coffee", "black"].includes(kind)) surface.uniforms.uGlazed!.value = true
  return surface
}

function listeningFinish(source: MeshStandardMaterial) {
  const kind = source.userData.finish
  const paper = kind === "paper" || kind === "cover"
  const surface = finish(paper ? "jacket" : "headphones", { side: FrontSide })
  surface.uniforms.uColor!.value = source.color.clone().convertLinearToSRGB()
  if (!paper) surface.uniforms.uMetal = { value: source.metalness }
  surface.uniforms.uPadGrain = { value: kind === "leather" }
  surface.uniforms.uPrinted = { value: !!source.map }
  surface.uniforms.uPrint = { value: source.map }
  return surface
}

function deckFinish(source: MeshStandardMaterial) {
  const surface = finish("deck", { side: FrontSide })
  surface.uniforms.uColor!.value = source.color.clone().convertLinearToSRGB()
  surface.uniforms.uMetal = { value: source.metalness }
  surface.uniforms.uVeneer = { value: source.userData.finish === "Veneer" }
  surface.uniforms.uVinyl = { value: source.userData.finish === "Vinyl" }
  return surface
}

function doorFinish(source: MeshStandardMaterial) {
  const kind = source.userData.finish
  const across = kind === "rail" || kind === "cross" || kind === "threshold" || kind === "ebony"
  const grain = "uAcross ? vWorld.zy : vWorld.yz"
  const surface = kind === "brass" ? finish("brass", { side: FrontSide })
    : finish("wood", { side: FrontSide, grain })
  surface.uniforms.uAcross = { value: across }
  surface.uniforms.uPanel = { value: kind === "veneer" }
  surface.uniforms.uStile = { value: kind === "stile" }
  if (kind !== "brass") surface.defines.DOOR = ""
  surface.uniforms.uColor!.value = source.color.clone().convertLinearToSRGB()
  return surface
}

async function picture(path: string) {
  const response = await fetch(path)
  if (!response.ok) throw Error(`Missing ${path}`)
  const texture = new Texture(await createImageBitmap(await response.blob(), { imageOrientation: "flipY" }))
  texture.needsUpdate = true
  return texture
}

async function pines() {
  const texture = await picture("/after-hours/pines.webp")
  texture.colorSpace = SRGBColorSpace
  const print = finish("print", { side: FrontSide })
  print.uniforms.uPrint = { value: texture }
  return displayJacket(print, finish("dark", { side: FrontSide }))
}

async function curtainedWindow(time: { value: number }) {
  const trees = picture("/winter/spruce-far-colour.webp")
  const pane = finish("night", { side: FrontSide, glow: GLOW.night })
  const frame = furniture("window", [0, WALLS.curtains], source => {
    switch (source.userData.finish) {
      case "pane": return pane
      case "velvet": return finish("velvet", { side: FrontSide })
      case "walnut": return finish("wood", { tone: "panel", grain: "vec2(vWorld.y, vWorld.x + vWorld.z)" })
      default: return finish("dark")
    }
  })
  const [unit, atlas] = await Promise.all([frame, trees])
  pane.uniforms.uTrees = { value: atlas }
  pane.uniforms.uTime = time
  return unit
}

function listeningRoom() {
  const room = new Group()
  const put = (geometry: BufferGeometry, material: ShaderMaterial) => {
    const mesh = new Mesh(geometry, material)
    room.add(mesh)
    return mesh
  }

  // The plaster follows the curve of the banquette up to the ceiling.
  const inside = { side: FrontSide as Side }
  const { front, back, curtains, shelves } = WALLS
  const backing = finish("dark", inside)
  const { left, right, sill, head: lintel } = WINDOW
  put(wall([[front, curtains], [right, curtains]], 0, CEILING), backing)
  put(wall([[left, curtains], [SLATS.start, curtains]], 0, CEILING), backing)
  put(wall([[right, curtains], [left, curtains]], 0, sill), backing)
  put(wall([[right, curtains], [left, curtains]], lintel, CEILING), backing)
  put(wall(NOOK, 0, CEILING), finish("plaster", inside))
  const panelled: Plan[] = [[back, PANEL_FROM], [back, CORNER.z], ...corner().slice(1), [front, shelves], [front, curtains]]
  const panel = finish("panel", inside)
  put(wall(panelled.slice(0, 2), 0, CEILING), panel)
  // Cut the opening through the front wall. Keep the grain registered across the lintel.
  const { z, width, height, gap, jamb, undercut } = doorPlan
  const half = width / 2 + jamb + gap, head = height + undercut + gap + jamb
  for (const [a, b, bottom] of [[shelves, z - half, 0], [z - half, z + half, head], [z + half, curtains, 0]] as const) {
    put(wall([[front, a], [front, b]], bottom, CEILING, 0, a - shelves), panel)
  }
  const shelf = finish("wood"), liner = finish("wood", { grain: "vUv.yx", tone: "panel" })
  shelf.defines.SHELF_WOOD = liner.defines.SHELF_WOOD = ""
  const glass = finish("glass", inside)
  glass.transparent = true
  glass.depthWrite = false
  const shadow = finish("dark")
  room.add(recordWall({
    panel, shadow, shelf, liner, glass, display: finish("display", inside),
    pilot: finish("glow", { glow: [.97, .417, .116], side: FrontSide }),
    records: finish("records", inside),
  }))
  // Books round the corner, in walnut that darkens toward the back of each cubby.
  const wood = finish("wood"), lining = finish("wood", { tone: "panel" })
  wood.defines.LIBRARY_WOOD = lining.defines.LIBRARY_WOOD = ""
  room.add(library({ panel, shadow, liner: lining, wood, books: finish("books", inside) }))
  // The cove's glowing slot along the top of the panelling, all the way round to the curtains.
  put(wall(panelled, CEILING - .012, CEILING, .004), finish("glow", { glow: GLOW.cove, side: FrontSide }))

  return room
}

/** Soft shadow where things stand on the floor, drawn once from their footprints. Red is how much light still reaches the floor. */
function contactShadows(windowUnit: Group) {
  const wide = Math.round(CONTACT.width * CONTACT.perMetre), deep = Math.round(CONTACT.depth * CONTACT.perMetre)
  const field = (draw: (fill: (path: readonly Plan[]) => void, disc: (x: number, z: number, r: number) => void) => void, blur: number) => {
    const canvas = new OffscreenCanvas(wide, deep), context = canvas.getContext("2d")!
    const px = (x: number, z: number) => [(x - CONTACT.x) * CONTACT.perMetre, (z - CONTACT.z) * CONTACT.perMetre] as const
    context.fillStyle = "#fff"
    draw(path => {
      context.beginPath()
      path.forEach(([x, z], i) => (i ? context.lineTo(...px(x, z)) : context.moveTo(...px(x, z))))
      context.fill()
    }, (x, z, r) => {
      context.beginPath()
      context.arc(...px(x, z), r * CONTACT.perMetre, 0, Math.PI * 2)
      context.fill()
    })
    const data = context.getImageData(0, 0, wide, deep).data
    let values = Float32Array.from({ length: wide * deep }, (_, i) => data[i * 4 + 3]! / 255)
    // Three box blurs come close to a gaussian.
    const radius = Math.max(1, Math.round(blur * CONTACT.perMetre))
    for (let pass = 0; pass < 3; pass++) {
      for (const [step, count, lines, stride] of [[1, wide, deep, wide], [wide, deep, wide, 1]] as const) {
        const next = new Float32Array(values.length)
        for (let line = 0; line < lines; line++) {
          const start = line * stride
          let sum = 0
          for (let k = -radius; k <= radius; k++) sum += values[start + Math.min(count - 1, Math.max(0, k)) * step]!
          for (let k = 0; k < count; k++) {
            next[start + k * step] = sum / (radius * 2 + 1)
            sum += values[start + Math.min(count - 1, k + radius + 1) * step]! - values[start + Math.max(0, k - radius) * step]!
          }
        }
        values = next
      }
    }
    return values
  }
  const innerRadius = 1 - seatPlan.depth / seatPlan.radius
  const footprint = [...BANQUETTE, ...BANQUETTE.map(([x, z]) => [
    seatPlan.x + (x - seatPlan.x) * innerRadius, seatPlan.z + (z - seatPlan.z) * innerRadius,
  ] as const).reverse()]
  const under = field((fill, disc) => {
    // The lamp is behind the bench. Let the shadow fall towards the tail.
    fill(CASE.map(([x, z]) => [x + .17, z - .13]))
    const seat = { x: BENCH.width / 2, z: BENCH.depth / 2, middle: benchCentre() }
    fill([[-seat.x, seat.middle - seat.z], [seat.x + .06, seat.middle - seat.z], [seat.x + .06, seat.middle + seat.z], [-seat.x, seat.middle + seat.z]])
    disc(0, .32, .31)
    fill(footprint)
    disc(TABLE[0], TABLE[1], tablePlan.radius)
    disc(TEA_TABLE.x, TEA_TABLE.z, TEA_TABLE.radius)
    const { x, z, halfWidth: w, halfDepth: d } = CONSOLE
    fill([[x - d, z - w], [x + d, z - w], [x + d, z + w], [x - d, z + w]])
  }, .165)
  const feet = field((fill, disc) => {
    fill(footprint)
    for (const [x, z] of [[.665, -.173], [-.689, -.17], [-.337, -2.383]] as const) disc(x, z, .1)
    disc(.023, -.2, .08)
    for (const x of [-1, 1]) for (const z of [-1, 1]) disc(x * BENCH.legs[0], benchCentre() + z * BENCH.legs[1], .07)
    // His left foot is flat. His right one stands on its heel, with the sole on the pedal.
    for (const [x, z, r] of [[-.12, .22, .08], [-.135, .13, .08], [-.15, .05, .07], [.105, .15, .08]] as const) disc(x, z, r)
    disc(TABLE[0], TABLE[1], tablePlan.foot)
    disc(TEA_TABLE.x, TEA_TABLE.z, TEA_TABLE.foot)
    for (const side of [-1, 1]) disc(CONSOLE.x, CONSOLE.z + side * CONSOLE.legOffset, CONSOLE.foot)
    // Trace the actual scalloped hems. Only the velvet reaches the floor.
    windowUnit.updateMatrixWorld()
    const point = new Vector3()
    windowUnit.traverse(part => {
      if (!(part instanceof Mesh)) return
      const positions = part.geometry.getAttribute("position")
      for (let i = 0; i < positions.count; i++) {
        if (positions.getY(i) > .01) continue
        point.fromBufferAttribute(positions, i).applyMatrix4(part.matrixWorld)
        disc(point.x, point.z, .036)
      }
    })
  }, .033)
  const near = field(fill => {
    // The floor darkens toward every wall and the shelving.
    const edge = .12
    fill([[WALLS.front + 1, WALLS.curtains - edge], [WALLS.back - 1, WALLS.curtains - edge], [WALLS.back - 1, WALLS.curtains + 1], [WALLS.front + 1, WALLS.curtains + 1]])
    fill([[WALLS.back + edge, WALLS.curtains + 1], [WALLS.back - 1, WALLS.curtains + 1], [WALLS.back - 1, WALLS.shelves - 1], [WALLS.back + edge, WALLS.shelves - 1]])
    fill([[WALLS.front + 1, WALLS.shelves + edge], [WALLS.back - 1, WALLS.shelves + edge], [WALLS.back - 1, WALLS.shelves - 1], [WALLS.front + 1, WALLS.shelves - 1]])
    fill([[WALLS.front - edge, WALLS.curtains + 1], [WALLS.front + 1, WALLS.curtains + 1], [WALLS.front + 1, WALLS.shelves - 1], [WALLS.front - edge, WALLS.shelves - 1]])
    const reach = .14
    fill([...corner().map(([x, z]) => [CORNER.x + (x - CORNER.x) * (CORNER.radius - reach) / CORNER.radius, CORNER.z + (z - CORNER.z) * (CORNER.radius - reach) / CORNER.radius] as const),
      [WALLS.front, WALLS.shelves + edge], [WALLS.front, WALLS.shelves - 1], [WALLS.back - 1, WALLS.shelves - 1], [WALLS.back - 1, CORNER.z]])
  }, .3)
  const bytes = new Uint8Array(wide * deep * 4)
  for (let i = 0; i < wide * deep; i++) {
    const open = (1 - .915 * under[i]!) * (1 - .97 * feet[i]!) * (1 - .7 * near[i]!)
    bytes.set([open * 255, 0, 0, 255], i * 4)
  }
  const texture = new DataTexture(bytes, wide, deep)
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

// Capture the strings, casting and rim below the open lid for its reflection.
const STRINGS = { halfWidth: .814, halfLength: 1.4, z: -1.2 }
function photographStrings(renderer: WebGLRenderer, instrument: Group) {
  const { halfWidth: w, halfLength: h, z } = STRINGS
  const camera = new OrthographicCamera(-w, w, h, -h, 1, 1.28)
  camera.position.set(0, 1.954, z)
  camera.up.set(0, 0, -1)
  camera.lookAt(0, 0, z)
  const target = new WebGLRenderTarget(640, 1024, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
  renderer.setRenderTarget(target)
  renderer.render(instrument, camera)
  renderer.setRenderTarget(null)
  return target.texture
}

/** The lamp and the cove light the piano. Its black lacquer mostly shows the room. */
const piano = (uniforms: PianoLook["uniforms"]): PianoLook => ({
  uniforms,
  glsl: `#define PIANO_LIGHTING
${ROOM}
${SURROUNDINGS}
#define PIANO_NORMAL

vec3 pianoNormal(vec3 p, vec3 smoothN, vec3 panelN, float tag) {
  if (p.y > .997) {
    float d = dot(smoothN, LID);
    return normalize(mix(panelN, LID * sign(d), smoothstep(.998, .9999, abs(d))));
  }
  // Preserve the continuous tangent around the bent side. Facet normals
  // make narrow reflections jump from one segment to the next during orbit.
  if (abs(tag - 1.) < .5 && abs(smoothN.y) < .25) {
    // The straight cheek and spine share normals with the bevels at their
    // ends. Ease out those normals before they can streak across the flat.
    float straight = 1. - smoothstep(.55, .59, -p.z) * step(0., p.x);
    float flatness = straight * smoothstep(.986, .998, abs(smoothN.x));
    float turn = smoothstep(.08, .25, abs(smoothN.y));
    return normalize(vec3(smoothN.x, vec2(smoothN.y * turn, smoothN.z) * (1. - flatness)));
  }
  return panelN;
}

#define KEY_TINT vec3(1., .96, .88)
#define KEY_FLOOR vec3(.006, .004, .002)
#define KEY_MIRROR vec3(.083, .061, .038)
#define METAL_LIGHT (.016 + reflected * 1.6 + .22 * spec)
const vec3 SKYLIGHT = vec3(.006,.0045,.0035), KEYTOP = vec3(.035,.03,.026);
#define KEYLIGHT (vec3(.14,.071,.035) * uElectric)
const vec3 EDGELIGHT = vec3(0.), LIVELY = vec3(.10,.06,.025);
uniform vec3 uBeamTint;
// Light pools at the back of the key and falls off towards the player's fingers.
#define HELD (c + toLight(uBeamTint) * (.085 + .95 * exp(-17. * abs(world.z - .040))))
#define STRING_IMAGE
uniform sampler2D strings, morningStrings;
vec3 stringReflection(vec2 hit, vec3 beyond) {
  vec2 uv = .5 + vec2(hit.x, ${STRINGS.z} - hit.y) / vec2(${2 * STRINGS.halfWidth}, ${2 * STRINGS.halfLength});
  vec4 frame = textureLod(strings, uv, 1.4);
  if (uDawn > 0.) frame = mix(frame, textureLod(morningStrings, uv, 1.4), uDawn);
  // Clear pixels have alpha 1. The instrument writes at most .2 for the glare pass.
  float inside = 1. - smoothstep(.2, 1., frame.a);
  return mix(beyond, toLight(frame.rgb) * vec3(.23, .17, .102), inside);
}
vec3 plateLamp(vec3 p, vec3 ray) {
  vec3 to = LAMP - p;
  return BULB * (2. / (.2 + dot(to, to))) * pow(max(dot(ray, normalize(to)), 0.), 140.);
}
uniform highp sampler2D pianoField;
${PIANO_BOX}
vec3 electricLight(vec3 p, vec3 n) {
  if (uElectric <= 0.) return vec3(0.);
  vec3 st = clamp((p - lower) / extent, .5 / grid, 1. - .5 / grid);
  float y = st.y * grid.y - .5;
  vec2 uv = (st.xz + vec2(0., floor(y))) / vec2(2., grid.y);
  vec2 next = uv + vec2(0., 1. / grid.y);
  vec2 side = vec2(.5, 0.);
  vec4 a = mix(textureLod(pianoField, uv, 0.), textureLod(pianoField, next, 0.), fract(y));
  vec4 b = mix(textureLod(pianoField, uv + side, 0.), textureLod(pianoField, next + side, 0.), fract(y));
  // Reconstruct directional light using the same squared weights as the room bounce.
  vec3 strip = mix(b.rgb, a.rgb, step(0., n));
  float visibility = mix(b.a, a.a, smoothstep(.7, .99, n.y));
  return lampLight(p, n, visibility) + uElectric * COVE_LIGHT / COVE_LIGHT.r * dot(strip * strip, n * n);
}
vec3 lamps(vec3 p, vec3 n) {
  // The lid shades the bass side of the plate and the strings under the hinge.
  float underLid = (1. - smoothstep(-.45, -.1, p.z)) * (1. - smoothstep(.889, .987, p.y));
  vec3 light = (electricLight(p, n) + windowLight(p, n) + fillLight(p, n)) * (1. - .58 * underLid * (1. - smoothstep(-.70, .265, p.x)));
  // Keep the ivory readable where sunlight strikes the keyboard.
  if (p.y < .752 && p.z > 0. && abs(p.x) < .615) light /= 1. + uDawn * .78 * light.r;
  return light;
}`,
})

const figure = (uniforms: FigureLook["uniforms"]): FigureLook => ({
  uniforms,
  // Three's own shader has a variable named directLight.
  glsl: `${ROOM} ${SURROUNDINGS}
vec3 straight(vec3 p, vec3 n) { return directLight(p, n, lampVisibility(p, n)); }`,
  varnish: `
{
  vec3 facing = normalize(transpose(mat3(viewMatrix)) * normal);
  vec3 at = cameraPosition + vFromEye;
  // The lamp skims the shoulders from behind. The cove catches the head and hands from the other side. At dawn it is the window.
  vec3 view = -normalize(vFromEye);
  vec3 lamp = normalize(LAMP - at), pane = normalize(WINDOW - at);
  vec3 cove = normalize(vec3(-.48, .8, -.58));
  float high = smoothstep(.38, 1.1, at.y);
  float key = pow(max(.8 * dot(facing, cove) + .2, 0.), 1.4);
  float gloss = pow(max(dot(facing, normalize(cove + view)), 0.), 36.);
  float hands = (1. - smoothstep(.14, .36, at.z)) * smoothstep(.65, .8, at.y);
  float open = .5 + .5 * dot(facing, pane);
  vec3 fill = fillLight(at, facing) * (uElectric * 2.3 + uDawn * mix(.34, 1., open * open));
  vec3 light = straight(at, facing);
  light = light / (1. + uDawn * .17 * light.r) + fill;
  // The first sun warms the porcelain.
  light *= mix(vec3(1.), vec3(1.3, 1.06, .84), uDawn);
  gl_FragColor.rgb += diffuseColor.rgb * (1. - metalnessFactor) * (light * .63 + uElectric * vec3(.62, .43, .29) * key)
    * (.46 + .54 * high + uElectric * 1.1 * hands);
  float turned = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
  vec3 seen = surroundings(at, reflect(normalize(vFromEye), facing), .3);
  // Brass and gold mirror mostly how bright the red room is, or they turn to copper.
  vec3 warm = mix(dot(seen, vec3(.3, .6, .1)) * vec3(1.15, .95, .8), seen, .3);
  gl_FragColor.rgb += mix(seen * (.04 + .5 * pow(turned, 5.)), diffuseColor.rgb * (vec3(.034, .028, .024) + 3.6 * warm), metalnessFactor);
  gl_FragColor.rgb += uElectric * vec3(1., .67, .39) * mix(vec3(1.), diffuseColor.rgb, metalnessFactor) * (.22 + .78 * high)
    * (.3 * gloss + pow(turned, 3.) * (.46 * max(dot(facing, lamp), 0.) + .19 * key));
}`,
})

// The lamp and the cove glow warm, with no rays and no squint.
const GLARE: GlareLook = {
  direction: SUN,
  tints: [
    [.100, .085, .068], [.120, .088, .058], [.100, .068, .040], [.070, .046, .026],
    [.042, .028, .017], [.026, .018, .012], [.016, .012, .009],
  ],
  squint: 1,
  rays: 0,
  streak: 0,
}

// Between lighting changes only the view through the pane moves. Keep the room's multisampled colour and depth
// while the camera rests. Replay the geometry with a texture fetch so the player and
// instrument still intersect the floor and furniture at the original sample depths.
class RoomCache {
  #image: WebGLRenderTarget
  #view = new Matrix4()
  #lens = new Matrix4()
  #valid = false
  #dawn = 0
  #room: Group
  #capture = new Scene()
  #rain = new Scene()
  #replay = new Group()
  #depth = new Group()

  constructor(scene: Scene, room: Group, samples: number) {
    this.#image = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples, resolveDepthBuffer: false, storeMultisampledDepthBuffer: true })
    const copy = (side: Side) => new ShaderMaterial({
      side, vertexShader: VERTEX,
      uniforms: { image: { value: this.#image.texture } },
      fragmentShader: `
        uniform sampler2D image;
        void main() { gl_FragColor = texelFetch(image, ivec2(gl_FragCoord.xy), 0); }`,
    })
    const front = copy(FrontSide), both = copy(DoubleSide)
    this.#room = room
    this.#depth.renderOrder = -1
    const depth = (side: Side) => new ShaderMaterial({
      side, vertexShader: VERTEX, colorWrite: false,
      fragmentShader: "void main() { gl_FragColor = vec4(0.); }",
    })
    const frontDepth = depth(FrontSide), bothDepth = depth(DoubleSide)
    room.updateMatrixWorld()
    room.traverse(part => {
      if (!(part instanceof Mesh) || part.material.transparent) return
      const mesh = part.clone(false)
      mesh.matrixAutoUpdate = false
      mesh.matrix.copy(part.matrixWorld)
      if (part.material.defines.FINISH_NIGHT !== undefined) this.#rain.add(mesh.clone(false))
      const solid = mesh.clone(false)
      solid.material = part.material.side === FrontSide ? frontDepth : bothDepth
      this.#depth.add(solid)
      mesh.material = part.material.side === FrontSide ? front : both
      this.#replay.add(mesh)
    })
    scene.add(this.#depth, this.#replay)
  }

  resize(width: number, height: number) {
    this.#image.setSize(width, height)
    this.#valid = false
  }

  draw(renderer: WebGLRenderer, camera: PerspectiveCamera, scene: Scene, dawn: number, live: boolean) {
    camera.updateMatrixWorld()
    // During orbit, reject hidden fragments before evaluating the five cove
    // shadow rays. Only pay for a capture once two views agree.
    if (live || this.#dawn !== dawn || !this.#view.equals(camera.matrixWorld) || !this.#lens.equals(camera.projectionMatrix)) {
      this.#dawn = dawn
      this.#view.copy(camera.matrixWorld)
      this.#lens.copy(camera.projectionMatrix)
      this.#valid = false
      if (this.#room.parent !== scene) scene.add(this.#room)
      this.#depth.visible = true
      this.#replay.visible = false
      return
    }
    if (!this.#valid) this.#capture.add(this.#room)
    this.#depth.visible = false
    this.#replay.visible = true
    renderer.setRenderTarget(this.#image)
    renderer.autoClear = !this.#valid
    renderer.render(this.#valid ? this.#rain : this.#capture, camera)
    renderer.autoClear = true
    this.#valid = true
  }
}

/** Draws the listening room, After Hours. */
export class AfterHoursView implements SceneView {
  readonly gl: WebGL2RenderingContext
  readonly ready: Promise<void>
  onMoment: (moment: Moment) => void = () => {}
  #renderer: WebGLRenderer
  #scene = new Scene()
  #camera = new PerspectiveCamera(50, 1, .05, 60)
  #shared = { uTime: { value: 0 }, uEnergy: { value: 0 } }
  #music: AfterHoursMusic
  #electric = { value: 1 }
  #rain = -1
  #exposure = 1
  #towardWindow = new Vector3()
  #gaze = new Vector3()
  #aspect = 1
  #visible = 1
  #firstPerson = false
  #character = new Group()
  #animate?: (time: number, playing: number) => void
  #glare: Glare
  #room?: RoomCache
  #sunlight?: ReturnType<typeof roomShadows>["sunlight"]

  constructor(canvas: OffscreenCanvas | HTMLCanvasElement, spec: SceneSpec, quality: Quality) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" })
    this.#renderer.setClearColor(0x030202, 1)
    this.gl = this.#renderer.getContext() as WebGL2RenderingContext
    const samples = quality === "low" ? 0 : 4
    this.#glare = new Glare(samples, GLARE)
    this.#music = new AfterHoursMusic(spec.presses, this.#shared.uTime)
    const room = listeningRoom()

    // The piano and the player mirror the room as it stands without them.
    // Glossy parts of the room mirror the photograph too, so it is taken with them mirroring nothing.
    photograph.value = null
    const lighting = {
      // Keep the nested shadow loops intact instead of compiling up to 80
      // copies of the furniture distance calculation into every finish.
      coveCount: { value: COVE.length },
      shadowSteps: { value: 16 },
      shadowRays: { value: 5 },
      shadeTaps: { value: 4 },
      lampSearch: { value: 8 },
      lampTaps: { value: 20 },
      sunTaps: { value: 9 },
      shaftSteps: { value: 16 },
      bulbDepth: { value: null as CubeTexture | null },
      sunDepth: { value: null as Texture | null },
      playerDepth: { value: null as Texture | null },
      bounce: { value: null as Texture | null },
      morningBounce: { value: null as Texture | null },
      morningRoom: { value: null as CubeTexture | null },
      survey: { value: true },
      uDawn: this.#music.dawn,
      uElectric: this.#electric,
    }
    const uniforms = { room: photograph, ...lighting }

    const strings = { value: null as Texture | null }
    const morningStrings = { value: null as Texture | null }
    const pianoField = { value: null as Texture | null }
    const grand = loadPiano(quality, spec.presses, this.#shared.uTime, this.#shared.uEnergy,
      piano({ ...uniforms, pianoField, strings, morningStrings, uBeamTint: this.#music.tint }))
    const seat = furniture("banquette", [seatPlan.x, seatPlan.z], upholstery)
    const table = furniture("lamp-table", TABLE, lampFinish)
    const listening = furniture("headphones", TABLE, listeningFinish)
    const turntable = furniture("turntable", DECK, deckFinish)
    const entrance = furniture("door", [WALLS.front, doorPlan.z], doorFinish)
    const carpet = furniture("rug", [RUG.x, RUG.z], wool)
    const lining = furniture("nook", [SLATS.x, WALLS.curtains], nookFinish)
    const timber = furniture("timber", [0, 0], timberFinish)
    const decor = furniture("decor", [0, 0], decorFinish)
    // Start the built-in finishes while the furniture downloads. Compile against
    // the same linear target as the captures so the first draw reuses the programs.
    const photoTarget = () => new WebGLCubeRenderTarget(256, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
    const morning = photoTarget()
    this.#renderer.setRenderTarget(morning)
    this.#renderer.compile(room, this.#camera, this.#scene)
    this.#renderer.setRenderTarget(null)
    this.ready = Promise.all([
      grand, seat, table, listening, turntable, pines(), entrance, curtainedWindow(this.#shared.uTime), carpet, lining, timber, decor,
    ]).then(async ([instrument, banquette, lampTable, headphones, deck, jacket, door, windowUnit, rug, slats, boards, details]) => {
      banquette.rotation.y = -seatPlan.start * Math.PI / 180
      headphones.position.y = tablePlan.height
      deck.position.y = NICHE.counter
      door.rotation.y = -Math.PI / 2
      contactShadow.value = contactShadows(windowUnit)
      room.add(banquette, lampTable, headphones, deck, jacket, door, windowUnit, rug, slats, boards, details)
      room.traverse(part => {
        if (part instanceof Mesh && part.material instanceof ShaderMaterial) Object.assign(part.material.uniforms, lighting)
      })
      const shadows = roomShadows(this.#renderer, room, instrument)
      lighting.bulbDepth.value = shadows.bulb
      lighting.sunDepth.value = shadows.sun
      this.#sunlight = shadows.sunlight
      lighting.playerDepth.value = shadows.sunlight.depth
      shadows.sunlight.draw(this.#renderer, this.#scene, false)
      // Queue all remaining programs together. Drawing the survey straight
      // away would wait for each finish to link before starting the next.
      this.#scene.add(room, instrument, this.#character)
      this.#renderer.setRenderTarget(morning)
      await this.#renderer.compileAsync(this.#scene, this.#camera)
      this.#renderer.setRenderTarget(null)
      this.#scene.remove(instrument, this.#character)
      pianoField.value = pianoLighting(this.#renderer, shadows.bulb)
      // Capture both ends of the transition in linear light. Each has its own
      // diffuse return, image in the lacquer and view of the strings in the lid.
      for (const dawn of [1, 0]) {
        this.#music.dawn.value = dawn
        this.#electric.value = 1 - dawn
        const photo = dawn ? morning : photoTarget()
        const capture = new CubeCamera(.05, 30, photo)
        capture.position.set(...PHOTO)
        lighting.survey.value = true
        capture.update(this.#renderer, this.#scene)
        const field = dawn ? lighting.morningBounce : lighting.bounce
        field.value = bouncedLight(this.#renderer, photo.texture)
        lighting.survey.value = false
        capture.update(this.#renderer, this.#scene)
        const reflection = dawn ? lighting.morningRoom : photograph
        reflection.value = photo.texture
        const plate = dawn ? morningStrings : strings
        plate.value = photographStrings(this.#renderer, instrument)
      }
      this.#room = new RoomCache(this.#scene, room, samples)
      this.#scene.add(instrument, this.#character, this.#music.beams, sunDust(shadows.sun, shadows.sunlight.depth, this.#shared.uTime, this.#music.dawn))
    })
    seatedPianist(spec.presses).then(({ figure: pianist, animate }) => {
      pianist.traverse(part => {
        if (part instanceof Mesh) addAtmosphere(part.material, figure(uniforms))
      })
      castInSunlight(pianist)
      this.#character.add(pianist)
      this.#animate = animate
    }).catch(error => {
      console.error("Could not load the pianist", error)
    })
  }

  press(id: number, place: number, time: number) {
    this.#music.press(id, place, time)
  }

  release(id: number, time: number) {
    this.#music.release(id, time)
  }

  resize(width: number, height: number) {
    this.#renderer.setSize(width, height, false)
    this.#glare.resize(width, height)
    this.#room?.resize(width, height)
    this.#music.resize(height)
    this.#aspect = width / height
  }

  frame(covered: number) {
    this.#visible = 1 - Math.min(covered, .8)
    fitLens(this.#camera, this.#aspect, this.#visible, this.#firstPerson)
  }

  draw(time: number, energy: number, eye: Point, target: Point, playing: number | null) {
    if (this.#firstPerson !== (playing === null)) {
      this.#firstPerson = playing === null
      fitLens(this.#camera, this.#aspect, this.#visible, this.#firstPerson)
    }
    const elapsed = Math.max(0, time - this.#shared.uTime.value)
    this.#shared.uTime.value = time
    this.#shared.uEnergy.value = energy
    this.#music.update(time)
    const dawn = this.#music.dawn.value
    this.#electric.value = 1 - smooth(.12, .94, dawn)
    const rain = Math.round(100 * (1 - smooth(0, .85, dawn))) / 100
    if (rain !== this.#rain) {
      this.#rain = rain
      this.onMoment({ kind: "after-hours", rain })
    }
    this.#character.visible = playing !== null
    if (playing !== null) this.#animate?.(time, playing)
    this.#camera.position.set(...eye)
    this.#camera.lookAt(...target)
    // The eye closes faster than it reopens. The narrow window occupies more
    // of the field of view close to the curtains than across the room.
    const window = this.#towardWindow.set(DAYLIGHT.x, 1.34, DAYLIGHT.z).sub(this.#camera.position)
    const distance = window.length()
    const facing = this.#camera.getWorldDirection(this.#gaze).dot(window.normalize())
    const bright = smooth(.63, .99, facing) * Math.min(1, 3 / distance)
    const exposure = 1 / (1 + dawn * (.12 + bright * 1.8))
    this.#exposure += (exposure - this.#exposure) * (1 - Math.exp(-elapsed / (exposure < this.#exposure ? .35 : 1.4)))
    // At dawn the player's moving shadow falls on the room too, so the cached room is redrawn each frame.
    const shading = dawn > 0 && this.#character.visible
    this.#sunlight?.draw(this.#renderer, this.#scene, shading)
    this.#room?.draw(this.#renderer, this.#camera, this.#scene, dawn, shading)
    this.#glare.render(this.#renderer, this.#scene, this.#camera, this.#exposure)
  }
}
