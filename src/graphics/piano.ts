import { type CubeTexture, GLSL3, Mesh, MeshStandardMaterial, RawShaderMaterial } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { ATMOSPHERE } from "./atmosphere"
import type { Quality } from "./protocol"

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
#ifdef TWILIGHT
${ATMOSPHERE}
#endif
uniform float uEnergy;
in vec3 world, N, finish;
in vec2 tex;
in float highlight;
out vec4 o;

// A fixed studio reflection, evaluated from the viewing direction without a second scene pass.
vec3 studio(vec3 r, float rough) {
  vec3 light = mix(vec3(.042,.022,.019), vec3(.055,.067,.15), smoothstep(-.4,.65,r.y));
  float edge = .012 + .18 * rough;
  light += vec3(.31,.37,.99) * (1. - smoothstep(.005, edge + .02, abs(r.y - .08)));
  #if DETAIL > 0
    float strip = abs(dot(r, normalize(vec3(.9,.12,.4))));
    light += vec3(1.8,1.68,1.45) * smoothstep(.05,.54,r.y) * (1. - smoothstep(.055,.06 + edge,strip));
    light += vec3(.26,.19,.59) * smoothstep(.87,.99,-r.z);
  #endif
  #if DETAIL > 1
    float window = abs(dot(r, normalize(vec3(-.34,.8,.47))) - .36);
    light += vec3(1.,1.16,1.88) * smoothstep(.42,.84,r.x) * (1. - smoothstep(.005,edge,window));
    float softbox = abs(dot(r, normalize(vec3(.18,.94,.24))) + .23);
    light += vec3(.32,.34,.56) * (1. - smoothstep(.005,.06 + edge,softbox));
  #endif
  #ifdef TWILIGHT
    // Decode the painting into linear light and restore a localized
    // above-white contribution for the sunset on the polished case.
    vec3 sky = toLight(textureLod(environment, r, rough * 7.).rgb);
    float sunset = max(dot(vec3(r.x,abs(r.y),r.z),SUN),0.);
    return sky + vec3(24.,15.,10.) * pow(sunset,mix(900.,24.,rough)) / (1.+rough*22.)
      + vec3(1.6,.85,.7) * pow(sunset,36.);
  #else
    return light;
  #endif
}

void main() {
  vec3 n = normalize(N), v = normalize(cameraPosition - world);
  vec3 l = normalize(vec3(.35, 1., .45));
  float rough = finish.x, metal = finish.y, coat = abs(finish.z - 1.) < .5 ? 1. : 0.;
  vec3 base = texture(uColor, tex).rgb;
  float facing = clamp(dot(n,v),0.,1.);
  float fresnel = pow(1. - facing, 4.);
  float rim = max(0.,dot(n,normalize(vec3(-.5,.3,-1.))));
  vec3 ray = reflect(-v,n);
  vec3 reflected = studio(ray,rough);
  #ifdef TWILIGHT
    // Dim blue sky from above, and one low warm sun.
    // Neighbouring keys and the case keep the sun off the sides of the keys.
    bool keys = world.y > .70 && world.y < .80 && world.z > 0. && abs(world.x) < .65;
    vec3 sky = vec3(.22,.25,.36) * (.62 + .38*n.y) + vec3(.40,.39,.44) * (keys ? max(n.y,0.) : 0.);
    vec3 diffuse = base * (sky + vec3(2.5,1.25,.86) * max(dot(n,SUN),0.) * (keys ? 0. : 1.));
  #else
    vec3 diffuse = base * (.21 + .88 * max(dot(n,l),0.));
  #endif
  float gloss = (1. - rough) * (1. - rough);
  float spec = pow(max(dot(n,normalize(v+l)),0.),mix(15.,140.,gloss));
  #ifdef TWILIGHT
    spec *= .25;
  #endif
  vec3 shine = reflected * (.028 + .051 * coat + .47 * fresnel) + .52 * spec;
  vec3 brass = base * (.13 + .34 * max(dot(n,l),0.) + reflected + spec) * vec3(1.,.81,.61);
  vec3 c = mix(diffuse + gloss * shine, brass, metal);
  c += vec3(.07,.105,.38) * rim * (.06 + uEnergy * .27) * (.19 + fresnel);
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
  #ifdef TWILIGHT
    // Looking into the sun, light skims every edge that turns toward it.
    float back = smoothstep(-.25,.7,dot(n,SUN));
    float into = max(dot(-v,SUN),0.);
    c = c * vec3(.87,.85,1.) + vec3(.008,.007,.020);
    if (!keys) c += vec3(1.,.47,.38) * fresnel * (.05 + back * (.5 + 3.2 * into*into*into));
  #endif
  c = mix(c, vec3(.24,.42,1.), highlight * .88);
  c = pow(max(c, vec3(0.)),vec3(1./2.2));
  #ifdef TWILIGHT
    c = atmosphere(c, world - cameraPosition);
  #endif
  o = vec4(c,1.);
}`

export async function loadPiano(quality: Quality, presses: Float32Array, clock: { value: number }, energy: { value: number }, environment?: CubeTexture) {
  const { scene } = await new GLTFLoader().loadAsync(`/piano/${quality}.gltf`)
  const piano = scene.children[0]
  if (!(piano instanceof Mesh) || !(piano.material instanceof MeshStandardMaterial) || !piano.material.map) {
    throw new Error("Invalid grand piano asset")
  }
  const map = piano.material.map
  piano.material.dispose()
  piano.material = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader, fragmentShader,
    defines: { TWILIGHT: !!environment, DETAIL: { low: 0, medium: 1, high: 2 }[quality] },
    uniforms: { environment: { value: environment }, uColor: { value: map }, uPress: { value: presses }, uTime: clock, uEnergy: energy },
  })
  return piano
}
