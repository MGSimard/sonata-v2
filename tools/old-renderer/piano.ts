import { DataTexture, FloatType, GLSL3, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, RawShaderMaterial, RepeatWrapping, RGBAFormat } from "three"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import { legCut, mechanism, trapMotion } from "./grand.mjs"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { ATMOSPHERE } from "./atmosphere"
import { loadBench } from "./bench"
import { BRONZE, plateMap } from "./bronze"
import { surfaceGrain } from "../open-grand/instrument/surface.mjs"
import type { Quality } from "../../src/graphics/protocol"
import { type Reflections, SURROUNDINGS } from "./reflection"

/**
 * How a Scene lights the piano. The GLSL provides atmosphere() and surroundings(), the key light's
 * direction as SUN, and the colours below, plus lamps(): light from sources close by, and gilt(): light on the strings the lid mirrors.
 * A Scene with a photograph of the strings can supply STRING_IMAGE and stringReflection() in place of gilt().
 * It may define KEY_TINT and KEY_FLOOR to colour the keys, and KEY_MIRROR for their image in the fallboard.
 * METAL_LIGHT controls how much sky and reflected light reach the metal fittings.
 * PIANO_NORMAL lets a Scene align reflections with the lid and the curve of the case.
 */
export interface PianoLook {
  glsl: string
  uniforms: Record<string, { value: unknown }>
}

/** Infinite Horizon: dim blue sky from above and one low, warm sun. */
export const horizonPiano = (reflections: Reflections): PianoLook => ({
  uniforms: reflections.uniforms,
  glsl: `${ATMOSPHERE} ${SURROUNDINGS}
const vec3 SKYLIGHT = vec3(.22,.25,.36), KEYTOP = vec3(.40,.39,.44), KEYLIGHT = vec3(2.5,1.25,.86);
const vec3 EDGELIGHT = vec3(1.,.47,.38), LIVELY = vec3(.07,.105,.38), HELD = vec3(.24,.42,1.);
vec3 lamps(vec3 p, vec3 n) { return vec3(0.); }
vec3 plateLamp(vec3 p, vec3 ray) { return vec3(0.); }
vec3 gilt(vec3 p) { return vec3(1.); }`,
})

const vertexShader = `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
uniform highp sampler2D uPose;
uniform vec4 notes[88];
uniform float pedal;
in vec3 position, normal;
uniform highp sampler2D uPalette;
in vec2 _ids;
in float _tag;
out vec3 pigment;
out vec3 world, N, finish;
out float highlight;
void main() {
  highlight = 0.;
    int row = int(_ids.y);
    vec4 paint = texelFetch(uPalette, ivec2(0, row), 0);
    pigment = paint.rgb;
    finish = vec3(paint.a, texelFetch(uPalette, ivec2(1, row), 0).r, _tag);
    vec3 p = position, n = normal;
    int idPart = int(_ids.x);
    if (idPart != 0) {
      mat4 pose = mat4(texelFetch(uPose,ivec2(0,idPart),0),texelFetch(uPose,ivec2(1,idPart),0),
                       texelFetch(uPose,ivec2(2,idPart),0),texelFetch(uPose,ivec2(3,idPart),0));
      p = (pose * vec4(p,1.)).xyz;
      n = mat3(pose)*n;
      highlight = pose[0].w;
      if (finish.z >= 10.) {
        p.y += pose[1].w * sin(3.14159265*(finish.z-10.));
        finish.z = 0.;
      }
    }
  #ifdef BENCH
    // Its pose already stands it in the world.
    world = p;
    N = n;
  #else
    if (finish.z < 0.) {
      vec4 tags = vec4(0.,0.,0.,-finish.z);
      float mode = floor(tags.w/128.);
      float activity = 0., openBelly = 0., shiftTravel = 0.;
      vec3 levers = vec3(0.,0.,pedal), caught = vec3(0.);
      float trayLift = max(0.,(pedal-.14)/.86);
      ${trapMotion}
      finish.z = 0.;
    }
    // Life size. The instrument runs toward its tail, up and toward the treble, from a floor at legCut.
    world = vec3(p.z, p.y - ${legCut}, .20 - p.x);
    N = normalize(vec3(n.z, n.y, -n.x));
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}`

const fragmentShader = `
precision highp float;
uniform vec3 cameraPosition;
// The open lid is one flat board, at this angle.
const vec3 LID = vec3(.511, -.860, 0.);
LOOK
// A Scene may tint the keys. By default they lean cool, as under the open sky.
#ifndef KEY_TINT
#define KEY_TINT vec3(.87,.85,1.)
#define KEY_FLOOR vec3(.008,.007,.020)
#endif
#ifndef KEY_MIRROR
#define KEY_MIRROR vec3(.058,.055,.069)
#endif
#ifndef METAL_LIGHT
#define METAL_LIGHT (.13 + .34 * max(dot(n,l),0.) + reflected + spec)
#endif
uniform float uEnergy;
in vec3 world, N, finish;
in vec3 pigment;
in float highlight;
out vec4 o;

${BRONZE}

// The open lid and the rim mirror the gilded frame and strings between them.
vec3 reflection(vec3 r, vec3 n, float rough) {
  vec3 c = surroundings(world, r, rough);
  // Only the lid and the inner side of the rim face the strings. The outer case does not.
  bool inward = world.y > .997 ? n.y < -.5 : world.y > .86 && world.z < -.1 && dot(n.xz, vec2(-.426, -1.) - world.xz) > 0.;
  if (finish.z > 3.5) return c;
  if (inward && r.y < -.02) {
    vec2 hit = world.xz + r.xz * ((.86 - world.y) / r.y);
    #ifdef STRING_IMAGE
    c = stringReflection(hit, c);
    #else
    vec2 inside = smoothstep(vec2(-.662,-1.95), vec2(-.587,-1.80), hit) * smoothstep(vec2(.624,-.10), vec2(.530,-.22), hit);
    // Struts fan out across the strings. Where they would be finer than a pixel, show their average.
    float fan = hit.x * (1. + .35 * hit.y) / .227, strut = abs(fract(fan) - .5), wide = fwidth(hit.x) / .227;
    float string = mix(.75 + .25 * sin(hit.x * 550.), .75, smoothstep(.002, .006, fwidth(hit.x)));
    vec3 frame = mix(vec3(.25,.085,.034) * string, vec3(.90,.34,.11), 1. - smoothstep(.07 - wide, .10 + wide, strut));
    c = mix(c, frame * gilt(vec3(hit.x, .86, hit.y)) * mix(.45, 1., smoothstep(-1.9, -.3, hit.y)), inside.x * inside.y);
    #endif
  }
  return c;
}

void main() {
  vec3 n = normalize(N), v = normalize(cameraPosition - world);
  // Keep large, nearly planar panels from reflecting like wavy glass.
  vec3 flatly = normalize(cross(dFdx(world), dFdy(world)));
  flatly *= sign(dot(flatly, n));
  n = normalize(mix(n, flatly, smoothstep(.9990, .9997, dot(flatly, n))));
  #if defined(PIANO_NORMAL) && !defined(BENCH)
  n = pianoNormal(world, normalize(N), n, finish.z);
  #else
  float board = dot(n, LID);
  if (world.y > .997) n = normalize(mix(n, LID * sign(board), smoothstep(.97, .99, abs(board))));
  #endif
  vec3 l = normalize(vec3(.35, 1., .45));
  float rough = finish.x, metal = finish.y, coat = abs(finish.z - 1.) < .5 ? 1. : 0.;
  vec3 base = pigment;
  bool casting = finish.z > 3.5 && finish.z < 5.5;
  float visibility = 1.;
  if (casting) visibility = castSurface(n, rough, base);
  float facing = clamp(dot(n,v),0.,1.);
  float fresnel = pow(1. - facing, 4.);
  float rim = max(0.,dot(n,normalize(vec3(-.5,.3,-1.))));
  vec3 ray = reflect(-v,n);
  // Black lacquer has almost no colour of its own: it shows what it mirrors, most of all at a glancing angle.
  bool lacquer = metal < .5 && rough < .17;
  vec3 reflected = reflection(ray, n, lacquer ? .03 : rough);
  // Light from the sky above, and one key light.
  // Neighbouring keys and the case keep the key light off the sides of the keys.
  bool keys = world.y > .654 && world.y < .752 && world.z > 0. && abs(world.x) < .615;
  vec3 sky = SKYLIGHT * (.62 + .38*n.y) + KEYTOP * (keys ? max(n.y,0.) : 0.);
  vec3 diffuse = base * (sky + KEYLIGHT * max(dot(n,SUN),0.) * (keys ? 0. : 1.) + lamps(world, n));
  float gloss = (1. - rough) * (1. - rough);
  float spec = pow(max(dot(n,normalize(v+l)),0.),mix(15.,140.,gloss));
  spec *= .25;
  vec3 shine = reflected * (.028 + .051 * coat + .47 * fresnel) + .52 * spec;
  vec3 brass = base * METAL_LIGHT * vec3(1.,.81,.61);
  vec3 c = mix(diffuse + gloss * shine, brass, metal);
  if (casting) c = castLight(base,n,ray,rough,metal,fresnel,reflected,visibility);
  else if (lacquer) c = diffuse * .35 + reflected * (.14 + .86 * pow(1. - facing, 5.));
  else c += LIVELY * rim * (.06 + uEnergy * .27) * (.19 + fresnel);
  #if DETAIL > 0
    // Reflect the stationary keyboard pattern on the polished fallboard.
    if (abs(finish.z-3.) < .5 && n.z > .95 && ray.y < -.02) {
      vec2 hit = world.xz + ray.xz * ((.717 - world.y) / ray.y);
      float key = (hit.x / 1.225 + .5) * 52.;
      float gap = abs(fract(key + .5) - .5);
      float white = smoothstep(0.,.06,gap);
      float stepInOctave = mod(floor(key + .5) + 5.,7.);
      if (hit.y < .11 && stepInOctave != 0. && stepInOctave != 3.) white *= smoothstep(.20,.31,gap);
      c += KEY_MIRROR * white * (1. - smoothstep(.122,.169,hit.y)) * (1. - smoothstep(.587,.615,abs(hit.x)));
    }
  #endif
  // Shade the recessed soundboard under the lid, the key roots and the seat under the player.
  if (finish.z > 1.5 && finish.z < 2.5)
    c *= mix(.34,.94,smoothstep(-.738,.511,world.x)) * mix(.52,1.,smoothstep(-2.04,-1.63,world.z));
  if (world.y > .673 && world.y < .737 && world.z > 0. && abs(world.x) < .615) c *= mix(.42,1.,smoothstep(.018,.125,world.z));
  #ifdef BENCH
  // Only the padding has no metal in its finish at all.
  if (metal < .01) c *= mix(.3,1.,smoothstep(.095,.28,length(world.xz - vec2(0.,.61))));
  #endif
  // Looking into the key light, it skims every edge that turns toward it.
  float back = smoothstep(-.25,.7,dot(n,SUN));
  float into = max(dot(-v,SUN),0.);
  if (keys) c = c * KEY_TINT + KEY_FLOOR;
  else c += EDGELIGHT * pow(fresnel, 2.) * back * (.2 + 1.6 * into*into*into);
  c = mix(c, HELD, highlight * .88);
  c = pow(max(c, vec3(0.)),vec3(1./2.2));
  c = atmosphere(c, world - cameraPosition);
  // Take little of the glow around the sun, which would lie over the polish like haze.
  // The camera below the mirror needs it opaque.
  // Signal fine interior geometry to the HDR resolve using the sign of the glow weight.
  bool interior = casting || (world.z < -.02 && world.y > .742 && world.y < .928 && abs(world.x) < .681);
  o = vec4(c, cameraPosition.y < 0. ? 1. : (interior ? -.2 : .2));
}`

// Two RGBA float texels per finish. Only intrinsic material properties belong
// here. The scene supplies the environment, direct lighting and reflected frame.
function grainTexture() {
  const { data, width } = surfaceGrain(), texture = new DataTexture(data, width, width)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.anisotropy = 4
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function materialPalette(rows: number[][]) {
  const data = new Float32Array(rows.length * 8)
  rows.forEach((row, i) => {
    data.set(row, i * 8)
    data[i * 8 + 3] = row[3]! / 255
    data[i * 8 + 4] = row[4]! / 255
  })
  const texture = new DataTexture(data, 2, rows.length, RGBAFormat, FloatType)
  texture.needsUpdate = true
  return texture
}

export async function loadPiano(quality: Quality, presses: Float32Array, clock: { value: number }, energy: { value: number }, look: PianoLook) {
  const [grand, bench, pinBank, plateRelief] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("/piano/grand.glb"),
    loadBench(),
    plateMap("pin-bank"), plateMap("plate-relief"),
  ])
  const piano = grand.scene.children[0]
  if (!(piano instanceof Mesh)) throw new Error("Invalid piano")
  const action = mechanism(piano.userData.parts, presses)
  const uniforms = { ...look.uniforms, uPose: { value: action.pose },
    uPalette: { value: materialPalette(piano.userData.palette) },
    uGrain: { value: grainTexture() }, uPinBank: { value: pinBank }, uPlateRelief: { value: plateRelief },
    notes: { value: action.notes }, pedal: action.pedal, uTime: clock, uEnergy: energy }
  for (const mesh of [bench.mesh, piano]) {
    mesh.material.dispose()
    mesh.material = new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader, fragmentShader: fragmentShader.replace("LOOK", look.glsl),
      defines: { DETAIL: { low: 0, medium: 1, high: 2 }[quality], ...(mesh === piano ? {} : { BENCH: 1 }) },
      uniforms: mesh === piano ? uniforms : { ...uniforms, uPose: { value: bench.pose }, uPalette: { value: materialPalette(bench.palette) } },
    })
  }
  piano.frustumCulled = false
  // The reflection and main camera share one pose and one texture upload.
  let poseTime: number | undefined
  piano.onBeforeRender = () => {
    if (poseTime === clock.value) return
    action.update(clock.value)
    poseTime = clock.value
  }
  // The bench belongs to the instrument. `sit` sets the seat's height and its distance from the keys.
  const instrument = Object.assign(new Group(), { sit: bench.sit })
  instrument.add(bench.mesh, piano)
  return instrument
}
