import { GLSL3, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, type MeshStandardMaterial, Object3D, RawShaderMaterial, type Texture } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { SHADOW_GLSL } from "./shadows"
import { AIR, NIGHT, ROCKS, ROCK_KINDS } from "./winter-place"

const vertexShader = `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
in vec3 position, normal;
in vec2 uv;
in mat4 instanceMatrix;
in float foot;
out vec3 world, N;
out vec2 vUv;
out float above;
void main() {
  world = (instanceMatrix * vec4(position, 1.)).xyz;
  N = mat3(instanceMatrix) * normal;
  vUv = uv;
  above = world.y - foot;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}`

const shared = `
precision highp float;
uniform vec3 cameraPosition;
uniform sampler2D uNoise;
in vec3 world, N;
in vec2 vUv;
in float above;
out vec4 o;
${NIGHT} ${AIR}
vec3 lightOn(vec3 n) { return NIGHTSKY * (.55 + .45 * n.y) + SKYGLOW * max(dot(n, KEY), 0.) + lanternLight(world, n); }
vec3 snowOn(vec3 n) {
  vec2 g = vec2(texture(uNoise, world.xz * .9 + world.y).r, texture(uNoise, world.xz * .9 + .5 + world.y).g) - .5;
  // Crumbs and hollows, fading out before they are too small to draw.
  vec2 f = vec2(texture(uNoise, world.xz * 3.7 + world.y * 2.).r, texture(uNoise, world.zx * 3.7 - world.y * 2.).g) - .5;
  return vec3(.86,.90,1.) * lightOn(normalize(n + vec3(g.x, 0., g.y) * .5 + vec3(f.x, f.x + f.y, f.y) * .55));
}`

const stoneShader = `${shared} ${SHADOW_GLSL}
uniform sampler2D uColour, uNormal, uShade;
void main() {
  vec3 n = normalize(N);
  // The scan's own relief, laid over the surface without stored tangents.
  vec3 px = dFdx(world), py = dFdy(world);
  vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 t = cross(py, n) * ux.x + cross(n, px) * uy.x, b = cross(py, n) * ux.y + cross(n, px) * uy.y;
  float size = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-20));
  vec3 bump = texture(uNormal, vUv).xyz * 2. - 1.;
  vec3 m = normalize(t * size * bump.x * 1.9 + b * size * bump.y * 1.9 + n * bump.z);
  vec3 scan = texture(uColour, vUv).rgb;
  float grey = dot(scan, vec3(.3,.59,.11)), shade = texture(uShade, vUv).r;
  // Cold, damp granite: the desert colour of the scans stays only as a trace.
  vec3 albedo = mix(grey * vec3(.88,.95,1.08), scan, .20) * .78;
  vec3 v = normalize(cameraPosition - world);
  vec3 c = albedo * lightOn(m) * shade;
  float edge = pow(1. - max(dot(m, v), 0.), 4.);
  c += toLight(textureLod(environment, reflect(-v, m), 5.).rgb) * edge * .10 * shade;
  // Damp faces catch the nearest lantern.
  for (int i = 0; i < LIGHTS; i++) {
    vec3 d = LANTERN[i].xyz - world;
    float r2 = dot(d, d);
    vec3 l = d * inversesqrt(r2);
    c += mix(EMBER, CREAM, .3) * LANTERN[i].w * max(dot(m, l), 0.) / (r2 + .4) * pow(max(dot(m, normalize(l + v)), 0.), 22.) * .16 * shade;
  }
  // Snow caught on small ledges and blown against the foot.
  float torn = texture(uNoise, world.xz * .7 + world.y * .4).r * .6 + texture(uNoise, world.zy * 2.6).g * .4;
  float ledge = smoothstep(.80, .95, m.y * .75 + torn * .42 + n.y * .12);
  float drift = smoothstep(.10, -.03, above - (torn - .5) * .42);
  c = mix(c, snowOn(normalize(n + vec3(0., .5, 0.))) * mix(.8, 1., shade), max(ledge * .85, drift));
  // Where it enters the snow, the stone and the ground share one shade.
  c *= mix(1., unshaded(world.xz).z, .75 * smoothstep(.30, .0, above));
  o = vec4(atmosphere(toDisplay(c), world - cameraPosition), 1.);
}`

const snowShader = `${shared}
void main() {
  vec3 n = normalize(N);
  // The underside of the lip sits in its own shade.
  vec3 c = snowOn(n) * mix(.35, 1., smoothstep(-.5, .25, n.y));
  o = vec4(atmosphere(toDisplay(c), world - cameraPosition), 1.);
}`

/** Snow-capped boulders gathered toward the trees. tools/blender/rock.py builds them from scans. */
export async function rocks(noise: Texture, environment: { value: Texture | null }, shadow: Texture) {
  const group = new Group()
  const loader = new GLTFLoader()
  await Promise.all([...ROCK_KINDS].map(async kind => {
    const standing = ROCKS.filter(rock => rock.kind === kind)
    const { scene } = await loader.loadAsync(`/winter/rock-${kind}.glb`)
    const pose = new Object3D()
    const places = standing.map(({ x, y, z, size, turn, lean }) => {
      pose.position.set(x, y, z)
      pose.rotation.set(lean, turn, -lean * .6)
      pose.scale.setScalar(size)
      pose.updateMatrix()
      return new Matrix4().copy(pose.matrix)
    })
    const foot = new InstancedBufferAttribute(new Float32Array(standing.map(rock => rock.foot)), 1)
    scene.traverse(part => {
      if (!(part instanceof Mesh)) return
      const { map, normalMap, roughnessMap } = part.material as MeshStandardMaterial
      for (const texture of [map, normalMap]) if (texture) texture.anisotropy = 4
      const uniforms = { environment, uShadow: { value: shadow }, uNoise: { value: noise }, uColour: { value: map }, uNormal: { value: normalMap }, uShade: { value: roughnessMap } }
      part.geometry.setAttribute("foot", foot)
      const mesh = new InstancedMesh(part.geometry, new RawShaderMaterial({
        glslVersion: GLSL3, vertexShader, fragmentShader: map ? stoneShader : snowShader, uniforms,
      }), standing.length)
      places.forEach((place, i) => mesh.setMatrixAt(i, place))
      mesh.frustumCulled = false
      group.add(mesh)
    })
  }))
  return group
}
