import { GLSL3, Group, InstancedBufferAttribute, InstancedMesh, Mesh, Object3D, RawShaderMaterial, type Texture } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { SHADOW_GLSL } from "./shadows"
import { AIR, LANTERNS, LANTERN_FLAME, NIGHT } from "./winter-place"

const vertexShader = `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
in vec3 position, normal;
in vec2 uv;
in mat4 instanceMatrix;
in float seed;
out vec3 world, N, flame;
out vec2 vUv;
out float vSeed, vSize;
void main() {
  world = (instanceMatrix * vec4(position, 1.)).xyz;
  flame = (instanceMatrix * vec4(0., ${LANTERN_FLAME}, 0., 1.)).xyz;
  N = mat3(instanceMatrix) * normal;
  vUv = uv;
  vSeed = seed;
  vSize = length(instanceMatrix[1].xyz);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}`

const shared = `
precision highp float;
uniform vec3 cameraPosition;
uniform float uTime;
uniform sampler2D uNoise;
in vec3 world, N, flame;
in vec2 vUv;
in float vSeed, vSize;
out vec4 o;
${NIGHT} ${AIR}
// A flame breathes a little, each lantern in its own time.
float flicker() { return .92 + .08 * sin(uTime * 7.1 + vSeed * 40.) * sin(uTime * 2.9 + vSeed * 17.); }
vec3 moon(vec3 n) { return NIGHTSKY * (.55 + .45 * n.y) + SKYGLOW * max(dot(n, KEY), 0.); }`

const ironShader = `${shared}
void main() {
  vec3 n = normalize(N), v = normalize(cameraPosition - world);
  if (!gl_FrontFacing) n = -n;
  float worn = texture(uNoise, vec2(atan(world.x - flame.x, world.z - flame.z) * .6, world.y * 2.3)).r;
  // Its own flame only reaches what faces the glass. The rest is moonlight and the other lanterns.
  vec3 c = vec3(.060,.044,.034) * (.6 + .8 * worn) * (moon(n) * 1.6 + lanternLight(world, n) * .35);
  float edge = pow(1. - max(dot(n, v), 0.), 4.);
  c += toLight(textureLod(environment, reflect(-v, n), 4.).rgb) * (.05 + .35 * edge);
  // Satin glints from the lights around it.
  for (int i = 0; i < LIGHTS; i++) {
    vec3 d = LANTERN[i].xyz - world;
    float r2 = dot(d, d);
    vec3 l = d * inversesqrt(r2);
    c += mix(EMBER, CREAM, .3) * LANTERN[i].w * max(dot(n, l), 0.) / (r2 + .5) * pow(max(dot(n, normalize(l + v)), 0.), 34.) * .30;
  }
  o = vec4(atmosphere(toDisplay(c), world - cameraPosition), 1.);
}`

const glassShader = `${shared}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 ray = normalize(world - cameraPosition);
  // The flame burns inside, so each pane shows it where the eye's line passes it.
  vec3 past = (world + ray * dot(flame - world, ray) - flame) / vSize;
  vec3 side = normalize(vec3(ray.z, 0., -ray.x) + 1e-5), up = cross(ray, side);
  if (up.y < 0.) up = -up;
  vec2 p = vec2(dot(past, side), dot(past, up));
  float breath = flicker();
  // Frosted glass spreads it into a soft diamond, taller above than below.
  float d = abs(p.x) / .036 + abs(p.y) / (p.y > 0. ? .060 * breath : .042);
  float core = smoothstep(1.75, .25, d), halo = exp(-dot(p, p) / .0062), spread = exp(-length(p) / .085);
  float grain = .84 + .32 * hash(floor(vUv * vec2(90., 170.))) * (1. - smoothstep(.3, 1.2, fwidth(vUv.x) * 90.)) ;
  vec3 c = EMBER * vec3(1.,.85,.62) * (.42 + 1.75 * spread) * mix(1., .62, smoothstep(.35, 1., vUv.y)) * grain;
  c += mix(EMBER, CREAM, .55) * halo * 2.9 * grain + CREAM * core * 6.5;
  c *= breath;
  // Rime creeps in from the corners of each pane, darker against the flame and pale against the night.
  vec2 rim = min(vUv, 1. - vUv);
  float rime = smoothstep(.16, .0, min(rim.x * .8, rim.y) + (texture(uNoise, vUv * .45 + vSeed * 3.).g - .5) * .26);
  vec3 n = normalize(N);
  c = mix(c, c * .62 + vec3(.5,.55,.65) * moon(n) + EMBER * .05, rime);
  float edge = .03 + .6 * pow(1. - abs(dot(n, ray)), 5.);
  c += toLight(textureLod(environment, reflect(ray, n), 2.).rgb) * edge;
  o = vec4(atmosphere(toDisplay(c), world - cameraPosition), 1.);
}`

const snowShader = `${shared} ${SHADOW_GLSL}
void main() {
  vec3 n = normalize(N);
  vec2 g = vec2(texture(uNoise, world.xz * 2.7).r, texture(uNoise, world.xz * 2.7 + .5).g) - .5;
  n = normalize(n + vec3(g.x, 0., g.y) * .35);
  // The drift at the foot melts into the snow around it.
  bool drift = world.y < flame.y - .5 * vSize;
  vec3 open_ = drift ? unshaded(world.xz) : vec3(1.);
  if (drift) n = normalize(mix(n, vec3(0., 1., 0.), smoothstep(.05, .20, length(world.xz - flame.xz) / vSize)));
  // The roof shades its own snow from the flame below; only the hanging edge glows through.
  float roof = step(flame.y, world.y);
  vec3 lamps = lanternLight(world, n) * mix(1., .30, roof);
  float eave = roof * smoothstep(.25, .12, (world.y - flame.y) / vSize) * smoothstep(.3, -.5, n.y);
  vec3 c = vec3(.86,.90,1.) * (NIGHTSKY * (.55 + .45 * n.y) * open_.z + SKYGLOW * max(dot(n, KEY), 0.) * open_.y + lamps * open_.x) + EMBER * eave * .035;
  o = vec4(atmosphere(toDisplay(c), world - cameraPosition), 1.);
}`

/** Six-sided lanterns on slim iron posts, each turning a pane toward the piano. tools/blender/lantern.py models them. */
export async function lanterns(clock: { value: number }, noise: Texture, environment: { value: Texture | null }, shadow: Texture) {
  const { scene } = await new GLTFLoader().loadAsync("/winter/lantern.glb")
  const group = new Group(), pose = new Object3D()
  const seed = new InstancedBufferAttribute(Float32Array.from(LANTERNS, (_, i) => (i * .618) % 1), 1)
  const shaders: Record<string, string> = { Iron: ironShader, Glass: glassShader, Snow: snowShader }
  scene.traverse(part => {
    if (!(part instanceof Mesh)) return
    part.geometry.setAttribute("seed", seed)
    const mesh = new InstancedMesh(part.geometry, new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader, fragmentShader: shaders[part.name]!,
      uniforms: { environment, uTime: clock, uNoise: { value: noise }, uShadow: { value: shadow } },
    }), LANTERNS.length)
    LANTERNS.forEach(([x, y, z, , size], i) => {
      pose.position.set(x, y, z)
      // Frost has heaved the posts a little. A pane's middle looks 30 degrees round from +x.
      pose.rotation.set(Math.sin(i * 2.4 + 1) * .035, Math.atan2(z, -x) - Math.PI / 6, Math.sin(i * 4.1) * .035)
      pose.scale.setScalar(size)
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
    })
    mesh.frustumCulled = false
    group.add(mesh)
  })
  return group
}
