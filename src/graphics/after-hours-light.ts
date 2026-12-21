// Static lighting for the listening room. Both maps are made once, before the room is photographed for reflections.
import {
  BackSide, Color, CubeCamera, type CubeTexture, Group, HalfFloatType, Mesh, NearestFilter, OrthographicCamera,
  PlaneGeometry, RawShaderMaterial, Scene, ShaderMaterial, WebGLCubeRenderTarget, type WebGLRenderer, WebGLRenderTarget,
} from "three"
import { BOUNCE_GRID, CEILING, LAMP, WALLS } from "./after-hours-place"
import { PHOTO } from "./after-hours-surfaces"

/** Record distance from the bulb to opaque furniture and the instrument at rest. The lamp's fabric
 * transmits light and the inside of the fixture is closer than the near plane. */
export function lampDepth(renderer: WebGLRenderer, room: Group, instrument: Group) {
  const target = new WebGLCubeRenderTarget(512, {
    type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false,
  })
  const camera = new CubeCamera(.125, 12, target)
  camera.position.set(...LAMP)
  const shadows = new Scene()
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
  for (const material of materials) material.dispose()
  return target.texture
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

export function bouncedLight(renderer: WebGLRenderer, surfaces: CubeTexture) {
  const [x, y, z] = BOUNCE_GRID
  const atlas = new WebGLRenderTarget(6 * x, y * z, { type: HalfFloatType, depthBuffer: false })
  const material = new ShaderMaterial({
    uniforms: { surfaces: { value: surfaces } },
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: gather,
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  renderer.setRenderTarget(atlas)
  renderer.render(quad, new OrthographicCamera())
  renderer.setRenderTarget(null)
  quad.geometry.dispose()
  material.dispose()
  return atlas.texture
}
