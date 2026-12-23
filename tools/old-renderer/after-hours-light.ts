// Static lighting for the listening room, made before the room is photographed for reflections.
import {
  BackSide, BufferAttribute, BufferGeometry, Color, CubeCamera, type CubeTexture, DepthTexture, DoubleSide, Group, HalfFloatType,
  Mesh, MeshDepthMaterial, NearestFilter, type Object3D, OrthographicCamera, PlaneGeometry, Points, RawShaderMaterial, Scene, ShaderMaterial,
  WebGLCubeRenderTarget, type WebGLRenderer, WebGLRenderTarget,
} from "three"
import { PIANO_BOX, PIANO_GRID, ROOM, BOUNCE_GRID, CEILING, DAYLIGHT, LAMP, SUNRISE, WALLS } from "../../src/graphics/after-hours-place"
import { PHOTO } from "./after-hours-surfaces"

/** Record distance from the bulb to opaque furniture and the instrument at rest. The lamp's fabric
 * transmits light and the inside of the fixture is closer than the near plane. */
export function roomShadows(renderer: WebGLRenderer, room: Group, instrument: Group) {
  const target = new WebGLCubeRenderTarget(512, {
    type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false,
  })
  const camera = new CubeCamera(.125, 12, target)
  camera.position.set(...LAMP)
  const shadows = new Scene()
  const panes: Mesh[] = []
  const solid = new ShaderMaterial({
    side: BackSide,
    vertexShader: `
      varying vec3 offset;
      void main() {
        vec4 p = vec4(position, 1.);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        #endif
        vec4 world = modelMatrix * p;
        offset = world.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 offset;
      void main() { gl_FragColor = vec4(length(offset)); }`,
  })
  room.updateMatrixWorld()
  room.traverse(part => {
    if (!(part instanceof Mesh)) return
    const { defines, transparent } = part.material
    if (transparent || defines.FINISH_GLOW !== undefined || defines.FINISH_SHADE !== undefined) return
    const caster = part.clone(false)
    if (defines.FINISH_NIGHT !== undefined) panes.push(caster)
    caster.material = solid
    caster.matrixAutoUpdate = false
    caster.matrix.copy(part.matrixWorld)
    shadows.add(caster)
  })
  // The piano converts axes and applies the pose in its vertex shader. Draw that same geometry
  // into the distance map without changing the shared piano material or its other Scenes.
  const materials = [solid]
  instrument.traverse(part => {
    if (!(part instanceof Mesh) || !(part.material instanceof RawShaderMaterial)) return
    const { glslVersion, vertexShader, defines, uniforms } = part.material
    const distance = new RawShaderMaterial({
      glslVersion, vertexShader, defines, uniforms, side: BackSide,
      fragmentShader: `
        precision highp float;
        uniform vec3 cameraPosition;
        in vec3 world;
        out vec4 depth;
        void main() { depth = vec4(length(world - cameraPosition)); }`,
    })
    materials.push(distance)
    const caster = new Mesh(part.geometry, distance)
    caster.frustumCulled = false
    caster.onBeforeRender = part.onBeforeRender
    shadows.add(caster)
  })
  const clear = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha()
  renderer.setClearColor(0, 1)
  camera.update(renderer, shadows)
  renderer.setClearColor(clear, alpha)

  // Project parallel rays back onto the curtain wall. Each texel measures the
  // unobstructed distance from the glass, both for surfaces and for airborne dust.
  const { x, z, slopeX, slopeY, reach, width } = DAYLIGHT
  const sun = new OrthographicCamera(-width / 2, width / 2, CEILING, 0, 0, reach)
  sun.position.set(x, 0, z)
  const projection = sun.projectionMatrix.elements
  projection[8] = -slopeX * projection[0]
  projection[9] = -slopeY * projection[5]
  sun.projectionMatrixInverse.copy(sun.projectionMatrix).invert()
  const sunDepth = new DepthTexture(384, 1536)
  const sunlight = new WebGLRenderTarget(384, 1536, { depthTexture: sunDepth })
  for (const material of materials) {
    material.side = DoubleSide
    material.needsUpdate = true
  }
  for (const pane of panes) pane.visible = false
  renderer.setRenderTarget(sunlight)
  renderer.render(shadows, sun)
  renderer.setRenderTarget(null)
  for (const material of materials) material.dispose()
  return { bulb: target.texture, sun: sunDepth, sunlight: player(sun) }
}

/** Objects on this layer cast a moving shadow in the sunlight. */
export const SUN_CASTER = 1

/** The moving player's silhouette in the same projection as the room's sunlight. Sampled beside
 * the room's own map, the nearer of the two decides whether a point is in the sun. */
function player(sun: OrthographicCamera) {
  const depth = new DepthTexture(384, 1536)
  const target = new WebGLRenderTarget(384, 1536, { depthTexture: depth })
  const solid = new MeshDepthMaterial({ side: DoubleSide, colorWrite: false })
  sun.layers.set(SUN_CASTER)
  let empty = false
  return {
    depth,
    /** Draw the casters in `scene`, or clear the map once when nothing casts. */
    draw(renderer: WebGLRenderer, scene: Scene, cast: boolean) {
      if (!cast && empty) return
      const override = scene.overrideMaterial, background = scene.background
      scene.overrideMaterial = solid
      scene.background = null
      renderer.setRenderTarget(target)
      if (cast) renderer.render(scene, sun)
      else renderer.clear()
      renderer.setRenderTarget(null)
      scene.overrideMaterial = override
      scene.background = background
      empty = !cast
    },
  }
}

/** Let every mesh under `root` cast a moving shadow in the sunlight. */
export function castInSunlight(root: Object3D) {
  root.traverse(part => part.layers.enable(SUN_CASTER))
}

/** The air moves slowly across the shaft. A speck goes dark when it crosses a shadow. */
export function sunDust(depth: DepthTexture, player: DepthTexture, time: { value: number }, dawn: { value: number }) {
  const geometry = new BufferGeometry()
  const seeds = Float32Array.from({ length: 3600 * 3 }, Math.random)
  geometry.setAttribute("position", new BufferAttribute(seeds, 3))
  const dust = new Points(geometry, new ShaderMaterial({
    uniforms: { sunDepth: { value: depth }, playerDepth: { value: player }, uTime: time, uDawn: dawn },
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    vertexShader: `
      ${SUNRISE}
      uniform float uTime;
      varying float light;
      void main() {
        float id = float(gl_VertexID);
        float phase = id + uTime * (.24 + .11 * position.z);
        float depth = .14 + 5.5 * position.z + .066 * sin(phase);
        float y = fract(position.y - uTime * (.003 + .004 * position.x));
        float x = (position.x - .5) * .43 + .055 * sin(phase * .83);
        vec3 p = GLASS + vec3(x, y * BEAM_SIZE.y + .042 * cos(phase), 0.) - depth * MORNING;
        vec4 view = viewMatrix * vec4(p, 1.);
        float size = fract(id * .618034);
        gl_PointSize = clamp((2.2 + 5. * size * size) / max(.2, -view.z), 1.5, 7.);
        light = sunshine(onPane(p)) * uDawn * (.21 + .62 * size * size) * (.72 + .28 * sin(phase * 2.));
        light *= smoothstep(.12, .5, -view.z) * (1. - smoothstep(.065, .105, abs(x)));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying float light;
      void main() {
        vec2 d = gl_PointCoord * 2. - 1.;
        gl_FragColor = vec4(vec3(1., .82, .53) * light * exp(-4. * dot(d,d)), 0.);
      }`,
  }))
  dust.frustumCulled = false
  dust.renderOrder = 5
  dust.onBeforeRender = () => { geometry.setDrawRange(0, dawn.value > 0 ? seeds.length / 3 : 0) }
  return dust
}

// Each voxel holds six diffuse averages. A texel in the first room capture represents a small
// patch of the directly lit room. Its alpha measures the distance from the capture to the patch.
// The projected solid angle is corrected for the distance from each voxel to that patch.
const gather = `
uniform highp samplerCube surfaces;
const vec3 size = vec3(${BOUNCE_GRID.join(", ")});
const vec3 eye = vec3(${PHOTO.join(", ")});
const vec3 lo = vec3(${WALLS.back}, 0., ${WALLS.shelves});
const vec3 hi = vec3(${WALLS.front}, ${CEILING}, ${WALLS.curtains});
vec3 axis(int i) {
  vec3 a = i % 3 == 0 ? vec3(1.,0.,0.) : i % 3 == 1 ? vec3(0.,1.,0.) : vec3(0.,0.,1.);
  return i < 3 ? a : -a;
}
void main() {
  vec2 st = gl_FragCoord.xy / size.xz;
  vec3 normal = axis(int(st.x));
  vec3 p = mix(lo, hi, vec3(fract(st.x), (floor(st.y) + .5) / size.y, fract(st.y)));
  vec3 total = vec3(0.);
  float weight = 0.;
  const int steps = 10;
  for (int face = 0; face < 6; face++) {
    vec3 a = axis(face);
    for (int y = 0; y < steps; y++) for (int x = 0; x < steps; x++) {
      vec2 uv = (vec2(x,y) + .5) * (2. / float(steps)) - 1.;
      vec3 dir = a + uv.x * abs(a.zxy) + uv.y * abs(a.yzx);
      float inverse = inversesqrt(dot(dir,dir));
      dir *= inverse;
      vec4 patchLight = textureLod(surfaces, dir, 4.);
      vec3 delta = eye + patchLight.a * dir - p;
      float distance2 = dot(delta, delta);
      float patchArea = patchLight.a * patchLight.a * inverse * inverse * inverse;
      float cosine = max(dot(delta,normal),0.) * inversesqrt(distance2 + .01);
      float visible = max(dot(delta,dir),0.) * inversesqrt(distance2 + .01);
      float w = cosine * visible * patchArea / (distance2 + .03 * patchArea + .01);
      total += patchLight.rgb * w;
      weight += w;
    }
  }
  gl_FragColor = vec4(total / max(weight, .01), 1.);
}`

/** RGB stores square-root encoded cove intensity along three axes. Alpha holds
 * lamp visibility for upward faces (keys) and lamp-facing surfaces respectively. */
export function pianoLighting(renderer: WebGLRenderer, bulb: CubeTexture) {
  const [x, y, z] = PIANO_GRID
  const atlas = new WebGLRenderTarget(2 * x, y * z, { depthBuffer: false })
  const material = new ShaderMaterial({
    uniforms: { bulbDepth: { value: bulb }, uElectric: { value: 1 } },
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: `#define PIANO_LIGHTING
      ${ROOM}
      ${PIANO_BOX}
      void main() {
        vec2 uv = gl_FragCoord.xy / grid.xz;
        vec3 p = lower + extent * vec3(fract(uv.x), (floor(uv.y) + .5) / grid.y, fract(uv.y));
        mat3 axes = mat3(uv.x < 1. ? 1. : -1.);
        vec3 strip = vec3(coveLight(p, axes[0]).r, coveLight(p, axes[1]).r, coveLight(p, axes[2]).r);
        vec3 n = uv.x < 1. ? vec3(0., 1., 0.) : normalize(LAMP - p);
        gl_FragColor = vec4(sqrt(strip), lampVisibility(p, n));
      }`,
  })
  return renderAtlas(renderer, atlas, material)
}

export function bouncedLight(renderer: WebGLRenderer, surfaces: CubeTexture) {
  const [x, y, z] = BOUNCE_GRID
  const atlas = new WebGLRenderTarget(6 * x, y * z, { type: HalfFloatType, depthBuffer: false })
  const material = new ShaderMaterial({
    uniforms: { surfaces: { value: surfaces } },
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: gather,
  })
  return renderAtlas(renderer, atlas, material)
}

function renderAtlas(renderer: WebGLRenderer, atlas: WebGLRenderTarget, material: ShaderMaterial) {
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  renderer.setRenderTarget(atlas)
  renderer.render(quad, new OrthographicCamera())
  renderer.setRenderTarget(null)
  quad.geometry.dispose()
  material.dispose()
  return atlas.texture
}
