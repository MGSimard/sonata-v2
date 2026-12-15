import type { CubeTexture, Material } from "three"

/** Direction of the sun, over the painted sunset and just clear of the waterline. */
export const SUN = [-.8697, .042, -.4919] as const

// The painting and every object are stored the way a display shows them. Light adds up only after
// decoding, and may exceed 1: the glare pass turns the excess into glow.
export const LIGHT = `
const vec3 SUN = vec3(${SUN.join(",")});
vec3 toLight(vec3 c) { return pow(max(c, vec3(0.)), vec3(2.2)); }
vec3 toDisplay(vec3 c) { return pow(max(c, vec3(0.)), vec3(1. / 2.2)); }`

// Air between the eye and an object, shared by everything in the scene. Objects keep
// their true colours; only the distance light travels moves them toward the sky behind.
// The mirrored camera already sits at the length of the reflected path.
// Expects the same display-encoded colours as the painted sky.
export const ATMOSPHERE = `${LIGHT}
uniform highp samplerCube environment;
vec3 atmosphere(vec3 c, vec3 fromEye) {
  float air = 1. - exp(-length(fromEye) * .0065);
  vec3 ray = normalize(vec3(fromEye.x, abs(fromEye.y), fromEye.z));
  vec3 sky = textureLod(environment, ray, 5.).rgb;
  // Haze scatters sunlight mostly forward, so it glows in front of anything near the sun.
  float toward = max(dot(ray, SUN), 0.);
  float scatter = .22 * pow(toward, 6.) + .85 * pow(toward, 70.);
  return toDisplay(toLight(mix(c, sky, air)) + vec3(1.,.46,.50) * scatter * air);
}`

// Looking into the sun, light skims every edge that turns toward it.
const RIM = `
{
  float back = smoothstep(-.25, .6, dot(transpose(mat3(viewMatrix)) * normal, SUN));
  float graze = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
  float into = max(dot(normalize(vFromEye), SUN), 0.);
  gl_FragColor.rgb += vec3(1., .46, .32) * back * graze * (.15 + 2.4 * into * into * into);
}`

/** Adds the shared atmosphere to one of Three's own lit materials. */
export function addAtmosphere(material: Material, environment: CubeTexture) {
  material.onBeforeCompile = shader => {
    shader.uniforms.environment = { value: environment }
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFromEye;")
      // The view matrix is a rigid transform, so its transpose turns the offset back to world space.
      .replace("#include <project_vertex>", "#include <project_vertex>\nvFromEye = transpose(mat3(viewMatrix)) * mvPosition.xyz;")
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vFromEye;${ATMOSPHERE}`)
      // Encode here: Three would leave the reflection target linear, unlike the sky it is blended with.
      .replace("#include <colorspace_fragment>", `${RIM}\ngl_FragColor = sRGBTransferOETF(gl_FragColor);\ngl_FragColor.rgb = atmosphere(gl_FragColor.rgb, vFromEye);`)
  }
}
