import { AURORA_GLSL } from "./aurora"
import { LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, Texture } from "three"

// The winter ice, as a material that knows nothing about the shore. tools/blender/ice.py builds its maps.

async function tile(name: string) {
  const response = await fetch(`/winter/${name}.webp`)
  if (!response.ok) throw new Error(`Could not load ${name}: ${response.status}`)
  const image = await createImageBitmap(await response.blob(), { imageOrientation: "flipY", colorSpaceConversion: "none" })
  const texture = new Texture(image)
  texture.flipY = false
  texture.colorSpace = NoColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.minFilter = LinearMipmapLinearFilter
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

export async function loadIce() {
  const [relief, layers] = await Promise.all([tile("ice-relief"), tile("ice-layers")])
  return { relief, layers }
}

/**
 * `iceSurface` returns linear light for a point on level ice. `sky` is the cold light reaching it, `drift` from 0 to 1
 * is how much extra snow has blown over it, `lit` how much lamplight gets past whatever stands around. Needs NIGHT and AIR first.
 */
export const ICE_GLSL = `${AURORA_GLSL}
uniform sampler2D uIceRelief, uIceLayers, uMirror;
uniform vec2 uScreen;
uniform float uMirrorOn, uAwake;
const float ICE_TILE = 8.;
// Puts bare plates in front of the piano, where its reflection falls.
const vec2 ICE_OFFSET = vec2(0.625, 0.475);
vec3 iceSurface(vec3 p, vec3 v, vec3 sky, float drift, float lit) {
  // Turned, so the tile's rows line up with nothing in the scene.
  const mat2 turn = mat2(.883, .469, -.469, .883);
  vec2 uv = turn * p.xz / ICE_TILE + ICE_OFFSET;
  vec3 relief = texture(uIceRelief, uv).xyz;
  vec2 tilt = (relief.xy * 2. - 1.) * turn;
  vec3 layers = texture(uIceLayers, uv).rgb;
  // Breaks open wide in places and nearly heal in others.
  float healed = smoothstep(.30, .70, texture(uIceLayers, uv * .31 + .6, 5.).g + texture(uNoise, p.xz * .07).g * .7);
  float crack = layers.r * mix(1., .25, healed);
  float frost = clamp(layers.g * (.75 + .5 * drift) + smoothstep(.45, .8, drift + (relief.z - .4) * .8) * .55, 0., 1.);

  // Thick ice: each break runs down into it, and older ones lie deeper still, sliding past as the eye moves.
  float across = sqrt(max(1. - v.y * v.y, 0.)) / 1.31;
  vec2 down = turn * (-normalize(v.xz + 1e-5) * across / sqrt(1. - across * across)) / ICE_TILE;
  float walls = 0.;
  for (int k = 1; k <= 4; k++) walls += texture(uIceLayers, uv + down * float(k) * .022).r * (1. - float(k) * .2);
  float deep = texture(uIceLayers, uv * .77 + .37 + down * .20).b;

  vec3 n = normalize(vec3(tilt.x, 1., tilt.y));
  vec3 lamps = lanternLight(p, n) * lit;
  // Light spreads inside the ice, so shadows are fainter there.
  vec3 soft = lanternLight(p + vec3(0., .35, 0.), vec3(0., 1., 0.)) * mix(1., lit, .7);
  vec3 light = sky * (.6 + .4 * n.y) + lamps;
  // A dry film of rime greys the dark body, and lamplight soaks into it.
  float rime = .5 + .9 * texture(uNoise, p.xz * .31).r * texture(uNoise, p.xz * 2.3).g;
  vec3 body = vec3(.030,.040,.058) * (sky * 1.7 + soft * .7) * rime + soft * soft.r * vec3(.010,.008,.006);
  vec3 inside = (sky * 1.2 + soft * .35) * (vec3(.10,.15,.21) * walls * .55 + vec3(.11,.16,.21) * deep);

  // Dry ice scatters what it mirrors. Frost kills the reflection and every plate leans its own way.
  float rough = clamp(.34 + .5 * frost + .3 * crack, 0., 1.);
  float fresnel = .035 + .50 * pow(1. - clamp(dot(n, v), 0., 1.), 4.);
  vec3 mirrored = toLight(textureLod(environment, reflect(-v, n), 3.).rgb);
  float open_ = 1.;
  if (uMirrorOn > .5) {
    vec2 at = gl_FragCoord.xy / uScreen;
    at.y = 1. - at.y;
    vec3 side = normalize(vec3(v.z, 0., -v.x) + 1e-5);
    at += clamp(vec2(dot(n, side) * .16, (n.x * v.x + n.z * v.z) * .22), -.05, .05);
    vec3 sum = vec3(0.);
    float total = 0., solid = 0.;
    for (int k = -2; k <= 4; k++) {
      float w = exp(-float(k * k) * .12);
      // The mirror starts at half resolution, corresponding to mip 1 of the screen.
      vec4 seen = textureLod(uMirror, at + vec2(0., float(k) * (.004 + .016 * rough)), 4. * rough);
      sum += w * toLight(seen.rgb);
      solid += w * seen.a;
      total += w;
    }
    // The mirror lies level with the piano, so ice further up the valley reflects the open sky instead.
    float level = smoothstep(.15, .7, p.y);
    mirrored = mix(sum / total, mirrored, level);
    // The mirror holds no alpha where it shows the sky.
    open_ = mix(1. - clamp(solid / total, 0., 1.), 1., level);
  }
  // Lantern light catches on ridges, crack lips and frost grains.
  vec3 glitter = vec3(0.);
  float tight = mix(260., 24., rough);
  vec3 d = LANTERN.xyz - p;
  float r2 = dot(d, d);
  vec3 l = d * inversesqrt(r2);
  glitter += LANTERN.w * max(dot(n, l), 0.) / (r2 + .4) * pow(max(dot(n, normalize(l + v)), 0.), tight) * (tight + 2.) * .125;
  glitter *= lit * mix(EMBER, CREAM, .3) * (.05 + fresnel * .45) * (.35 + crack * 2.6 + frost * .3);

  // A bright aurora shows in the ice even from above, where the plain night would not.
  fresnel += uAwake * open_ * (.13 + .55 * fresnel);
  // Its fine roughness draws the curtains down into tall streaks, reaching far above what a flat mirror would show.
  if (uAwake > 0.) {
    vec3 r = reflect(-v, normalize(vec3(tilt.x * .35, 1., tilt.y * .35))), streaks = vec3(0.);
    for (int k = 1; k <= 6; k++) streaks += aurora(normalize(vec3(r.x, max(r.y, 0.) + .085 * float(k), r.z)), 2.5) * (1.1 - .13 * float(k));
    streaks /= 3.9;
    // Only the bright curtains carry, so the ice stays dark between them.
    mirrored += streaks * vec3(.6, 1.1, .7) * smoothstep(.05, .34, streaks.g) * 1.6;
  }
  vec3 c = body + inside + mirrored * fresnel * (1. - .88 * frost) * (1. - .6 * crack) + glitter;
  c = mix(c, vec3(.50,.60,.72) * (sky * .55 + lamps * .85), crack * .60);
  return mix(c, vec3(.80,.86,.98) * light, frost * .78);
}`
