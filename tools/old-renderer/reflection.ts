import { CubeTexture } from "three"
import { loadFaces } from "./horizon"
import { MUSIC } from "../../src/graphics/music"

/** Where tools/prepare-grove.mjs photographs the tree, just above the strings. */
export const PLACE = [0, 1, -.9] as const
/** How far the tree is from there, in metres. */
const DISTANCE = 10

// What a polished surface sees: the painted sky, the water below it and the sakura.
// Needs ATMOSPHERE first. Returns linear light.
export const SURROUNDINGS = `
uniform highp samplerCube grove;
uniform float uAwake;
vec3 surroundings(vec3 from, vec3 ray, float blur) {
  // Water mirrors whatever is above it, so follow the ray on from the mirrored place.
  float up = ray.y < 0. ? -1. : 1.;
  ray.y = abs(ray.y); from.y *= up;
  // The photograph is taken from one place, so aim at the point of the tree this ray really meets.
  vec3 toTree = normalize(from + ray * ${DISTANCE.toFixed(1)} - vec3(${PLACE.join(",")}));
  float spread = log2(length(fwidth(ray)) * .5 + 1e-6);
  vec3 c = textureLod(environment, ray, max(blur * 7., spread + log2(float(textureSize(environment, 0).x)))).rgb;
  vec4 tree = textureLod(grove, toTree, max(blur * 7., spread + log2(float(textureSize(grove, 0).x))));
  // The crown burns while the tree is awake.
  float most = max(tree.r, max(tree.g, tree.b));
  tree.rgb = mix(tree.rgb, vec3(1.15,.72,.78) * (.45 * tree.a + .75 * most), uAwake * smoothstep(.15, .35, toTree.y));
  // The painting stops at white. The sun itself is far brighter.
  float angle = acos(clamp(dot(ray, SUN), -1., 1.));
  vec3 sun = vec3(1.,.80,.62) * 40. / (1. + blur * 60.) * (1. - smoothstep(.015, .030 + blur * .6, angle)) + vec3(1.,.66,.46) * 1.2 * exp(-angle * 16.);
  c = toLight(c * (1. - tree.a) + tree.rgb) + sun * (1. - tree.a);
  return c * (up < 0. ? vec3(.62,.62,.72) : vec3(1.));
}`

/** The sky and the sakura, as the piano and the player mirror them. */
export class Reflections {
  #grove = new CubeTexture()
  /** For every material that uses SURROUNDINGS. */
  readonly uniforms

  constructor(environment: CubeTexture) {
    this.uniforms = { environment: { value: environment }, grove: { value: this.#grove }, uAwake: MUSIC.uAwake }
  }

  load() {
    return loadFaces(this.#grove, "grove")
  }
}
