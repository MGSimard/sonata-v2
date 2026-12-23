fn skylight() -> vec3f { return vec3f(.22, .25, .36); }
fn keytop() -> vec3f { return vec3f(.40, .39, .44); }
fn keylight() -> vec3f { return vec3f(2.5, 1.25, .86); }
fn edgelight() -> vec3f { return vec3f(1., .47, .38); }
fn lampsOn(p: vec3f, n: vec3f) -> vec3f { return vec3f(0.); }
fn gilt() -> vec3f { return vec3f(1.); }
const LIVELY = vec3f(.07, .105, .38);
const HELD = vec3f(.24, .42, 1.);
// The Pianist stands against the light: dim toward the eye, warm along the sunlit edge, with the blossom above and the glowing water below.
fn figure(world: vec3f, n: vec3f, v: vec3f, colour: vec3f, roughness: f32, metal: f32, bend: vec3f) -> vec3f {
  let rough = min(max(roughness, .0525) + max(bend.x, max(bend.y, bend.z)), 1.); let base = colour * (1. - metal); let specular = mix(vec3f(.04), colour, metal);
  var c = lamplight(n, v, normalize(vec3f(.35, 1., .45)), vec3f(.738, .745, 1.) * .55, base, specular, rough) + lamplight(n, v, normalize(SUN), vec3f(1., .381, .231) * 4., base, specular, rough);
  c += base / 3.14159265 * .85 * mix(vec3f(.352, .144, .238), vec3f(.451, .445, .791), .5 + .5 * n.y);
  // Glaze: a soft image of the surroundings, strongest at a glancing angle. Metal mirrors only how bright the sky is, or it turns grey.
  let turned = 1. - clamp(dot(n, v), 0., 1.); let graze = pow(turned, 5.); let seen = surroundings(world, reflect(-v, n), .22);
  c += mix(seen * (.04 + .5 * graze), colour * vec3f(1.2, .95, .75) * (.08 + 2.2 * dot(seen, vec3f(.3, .6, .1))), metal);
  let into = max(dot(-v, SUN), 0.);
  return c + vec3f(1., .46, .32) * smoothstep(-.25, .6, dot(n, SUN)) * graze * (.15 + 1.8 * into * into * into);
}
@fragment fn plain(i: Solid) -> @location(0) vec4f { return vec4f(shade(i), 1.); }
/** While no music lights the tree. The alpha says empty, solid (a third) or tree (one). */
@fragment fn silent(i: Solid) -> @location(0) vec4f { return vec4f(packed(shade(i)), .3333); }
/** With facts for the music's light: none here, only that something covers the sample. */
struct Marked { @location(0) c: vec4f, @location(1) facts: vec4f }
@fragment fn lit(i: Solid) -> Marked { return Marked(vec4f(grained(shade(i), i.at.xy), 1.), vec4f(0., 0., 0., 1.)); }
