import { GLSL3, Mesh, MeshStandardMaterial, RawShaderMaterial } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { ATMOSPHERE } from "./atmosphere"
import type { Quality } from "./protocol"
import { type Reflections, SURROUNDINGS } from "./reflection"

// The preparation script bakes everything into world space. _surface.x is 0 for the
// case, 1..88 for A0..C8, or 89 for sustain. Both halves of a natural share a pivot.
const vertexShader = `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime;
uniform vec2 uPress[89];
in vec3 position, normal;
in vec2 uv;
in vec4 _surface;
out vec3 world, N, finish;
out vec2 tex;
out float highlight;

void main() {
  world = position;
  N = normal;
  tex = uv;
  finish = vec3(_surface.yz / 255., _surface.w);
  highlight = 0.;
  int control = int(_surface.x);
  if (control > 0) {
    vec2 press = uPress[control - 1];
    bool held = press.x > .5;
    float since = max(0., uTime - press.y);
    float down = held ? smoothstep(0., .03, since) : 1. - smoothstep(0., .12, since);
    bool pedal = control == 89;
    if (!pedal) highlight = held ? .5 + .5 * down : down;
    vec2 pivot = pedal ? vec2(.081, -.212) : vec2(.765, -.105);
    float angle = down * (pedal ? .115 : .044);
    mat2 turn = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
    world.yz = pivot + turn * (world.yz - pivot);
    N.yz = turn * N.yz;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}`

const fragmentShader = `
precision highp float;
uniform vec3 cameraPosition;
uniform sampler2D uColor;
${ATMOSPHERE} ${SURROUNDINGS}
uniform float uEnergy;
in vec3 world, N, finish;
in vec2 tex;
in float highlight;
out vec4 o;

// The open lid and the rim mirror the gilded frame and strings between them.
vec3 reflection(vec3 r, vec3 n, float rough) {
  vec3 c = surroundings(world, r, rough);
  // Only the lid and the inner side of the rim face the strings. The outer case does not.
  bool inward = world.y > 1.05 ? n.y < -.5 : world.y > .91 && world.z < -.1 && dot(n.xz, vec2(-.45, -1.) - world.xz) > 0.;
  if (inward && r.y < -.02) {
    vec2 hit = world.xz + r.xz * ((.91 - world.y) / r.y);
    vec2 inside = smoothstep(vec2(-.70,-1.95), vec2(-.62,-1.80), hit) * smoothstep(vec2(.66,-.10), vec2(.56,-.22), hit);
    // Struts fan out across the strings. Where they would be finer than a pixel, show their average.
    float fan = hit.x * (1. + .35 * hit.y) / .24, strut = abs(fract(fan) - .5), wide = fwidth(hit.x) / .24;
    float string = mix(.75 + .25 * sin(hit.x * 520.), .75, smoothstep(.002, .006, fwidth(hit.x)));
    vec3 frame = mix(vec3(.25,.085,.034) * string, vec3(.90,.34,.11), 1. - smoothstep(.07 - wide, .10 + wide, strut));
    c = mix(c, frame * mix(.45, 1., smoothstep(-1.9, -.3, hit.y)), inside.x * inside.y);
  }
  return c;
}

void main() {
  vec3 n = normalize(N), v = normalize(cameraPosition - world);
  // The model stores normals coarsely, which would make flat panels reflect like wavy glass.
  vec3 flatly = normalize(cross(dFdx(world), dFdy(world)));
  flatly *= sign(dot(flatly, n));
  n = normalize(mix(n, flatly, smoothstep(.9990, .9997, dot(flatly, n))));
  // The open lid is one flat board, at this angle.
  const vec3 LID = vec3(.588,-.809,0.);
  float board = dot(n, LID);
  if (world.y > 1.05) n = normalize(mix(n, LID * sign(board), smoothstep(.97, .99, abs(board))));
  vec3 l = normalize(vec3(.35, 1., .45));
  float rough = finish.x, metal = finish.y, coat = abs(finish.z - 1.) < .5 ? 1. : 0.;
  vec3 base = texture(uColor, tex).rgb;
  float facing = clamp(dot(n,v),0.,1.);
  float fresnel = pow(1. - facing, 4.);
  float rim = max(0.,dot(n,normalize(vec3(-.5,.3,-1.))));
  vec3 ray = reflect(-v,n);
  // Black lacquer has almost no colour of its own: it shows what it mirrors, most of all at a glancing angle.
  bool lacquer = metal < .5 && rough < .17;
  vec3 reflected = reflection(ray, n, lacquer ? .03 : rough);
  // Dim blue sky from above, and one low warm sun.
  // Neighbouring keys and the case keep the sun off the sides of the keys.
  bool keys = world.y > .70 && world.y < .80 && world.z > 0. && abs(world.x) < .65;
  vec3 sky = vec3(.22,.25,.36) * (.62 + .38*n.y) + vec3(.40,.39,.44) * (keys ? max(n.y,0.) : 0.);
  vec3 diffuse = base * (sky + vec3(2.5,1.25,.86) * max(dot(n,SUN),0.) * (keys ? 0. : 1.));
  float gloss = (1. - rough) * (1. - rough);
  float spec = pow(max(dot(n,normalize(v+l)),0.),mix(15.,140.,gloss));
  spec *= .25;
  vec3 shine = reflected * (.028 + .051 * coat + .47 * fresnel) + .52 * spec;
  vec3 brass = base * (.13 + .34 * max(dot(n,l),0.) + reflected + spec) * vec3(1.,.81,.61);
  vec3 c = mix(diffuse + gloss * shine, brass, metal);
  if (lacquer) c = diffuse * .35 + reflected * (.14 + .86 * pow(1. - facing, 5.));
  else c += vec3(.07,.105,.38) * rim * (.06 + uEnergy * .27) * (.19 + fresnel);
  #if DETAIL > 0
    // Reflect the stationary keyboard pattern on the polished fallboard.
    if (finish.z > 2.5 && n.z > .95 && ray.y < -.02) {
      vec2 hit = world.xz + ray.xz * ((.765 - world.y) / ray.y);
      float key = (hit.x / 1.295 + .5) * 52.;
      float gap = abs(fract(key + .5) - .5);
      float white = smoothstep(0.,.06,gap);
      float stepInOctave = mod(floor(key + .5) + 5.,7.);
      if (hit.y < .11 && stepInOctave != 0. && stepInOctave != 3.) white *= smoothstep(.20,.31,gap);
      c += vec3(.058,.055,.069) * white * (1. - smoothstep(.122,.169,hit.y)) * (1. - smoothstep(.62,.65,abs(hit.x)));
    }
  #endif
  // Shade the recessed soundboard under the lid, the key roots and the seat under the player.
  if (finish.z > 1.5 && finish.z < 2.5)
    c *= mix(.34,.94,smoothstep(-.78,.54,world.x)) * mix(.52,1.,smoothstep(-2.04,-1.63,world.z));
  if (world.y > .72 && world.y < .785 && world.z > 0. && abs(world.x) < .65) c *= mix(.42,1.,smoothstep(.018,.125,world.z));
  if (world.y < .45 && world.z > .46)
    c *= mix(.3,1.,smoothstep(.095,.28,length(world.xz - vec2(0.,.61))));
  // Looking into the sun, light skims every edge that turns toward it.
  float back = smoothstep(-.25,.7,dot(n,SUN));
  float into = max(dot(-v,SUN),0.);
  if (keys) c = c * vec3(.87,.85,1.) + vec3(.008,.007,.020);
  else c += vec3(1.,.47,.38) * pow(fresnel, 2.) * back * (.2 + 1.6 * into*into*into);
  c = mix(c, vec3(.24,.42,1.), highlight * .88);
  c = pow(max(c, vec3(0.)),vec3(1./2.2));
  c = atmosphere(c, world - cameraPosition);
  // Take little of the glow around the sun, which would lie over the polish like haze.
  // The camera below the mirror needs it opaque.
  o = vec4(c, cameraPosition.y < 0. ? 1. : .2);
}`

export async function loadPiano(quality: Quality, presses: Float32Array, clock: { value: number }, energy: { value: number }, reflections: Reflections) {
  const { scene } = await new GLTFLoader().loadAsync(`/piano/${quality}.gltf`)
  const piano = scene.children[0]
  if (!(piano instanceof Mesh) || !(piano.material instanceof MeshStandardMaterial) || !piano.material.map) {
    throw new Error("Invalid grand piano asset")
  }
  const map = piano.material.map
  piano.material.dispose()
  piano.material = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader, fragmentShader,
    defines: { DETAIL: { low: 0, medium: 1, high: 2 }[quality] },
    uniforms: { ...reflections.uniforms, uColor: { value: map }, uPress: { value: presses }, uTime: clock, uEnergy: energy },
  })
  return piano
}
