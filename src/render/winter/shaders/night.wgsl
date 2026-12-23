// The light over the clearing. Pictures hold display values here, and their alpha says how much of the glow wraps around what they show.
struct Night {
  moonShift: vec4f, skyShift: vec4f, // how the cold lights change as the moon gives way to the aurora, and whether the air is left out
  state: vec4f,                      // the moon, whether the aurora shows, how far it has opened, the snow's own clock
}
@group(0) @binding(2) var<uniform> night: Night;
@group(0) @binding(5) var environment: texture_cube<f32>;
@group(0) @binding(6) var clearing: texture_cube<f32>;
@group(0) @binding(7) var noise: texture_2d<f32>;
@group(0) @binding(8) var auroraMap: texture_2d<f32>;
@group(0) @binding(9) var shadows: texture_2d<f32>;
/** For the ice alone. On the needles this much filtering cost a millisecond, and nobody could see it. */
@group(0) @binding(10) var sharp: sampler;
const SUN = KEY;
fn skyglow() -> vec3f { return vec3f(.035, .050, .110) + night.moonShift.rgb; }
fn nightsky() -> vec3f { return vec3f(.020, .030, .068) + night.skyShift.rgb; }

fn lanternLight(p: vec3f, n: vec3f) -> vec3f {
  let d = LANTERN.xyz - p; let r2 = dot(d, d);
  return mix(EMBER, CREAM, .25) * LANTERN.w * max(dot(n, d) * inverseSqrt(r2), 0.) / (r2 + .9) * 1.4;
}
/** The same light where there is no surface, such as on a snowflake. */
fn lanternGlow(p: vec3f) -> vec3f { let d = LANTERN.xyz - p; return mix(EMBER, CREAM, .25) * LANTERN.w / (dot(d, d) + .9); }
fn pastBox(from_: vec3f, low: vec3f, high: vec3f) -> f32 {
  let to = LANTERN.xyz - from_; let a = (low - from_) / to; let b = (high - from_) / to; let near = min(a, b); let far = max(a, b);
  return step(min(min(far.x, far.y), min(far.z, 1.)), max(max(near.x, near.y), max(near.z, 0.)));
}
/** How much of the lantern shows past the piano's case, which is two boxes: the keybed, and the taller part behind it. */
fn pastCase(from_: vec3f) -> f32 {
  if (from_.y < .57) { return 1.; }
  return pastBox(from_, vec3f(-.77, .58, -2.4), vec3f(.77, .94, .01)) * pastBox(from_, vec3f(-.77, .58, 0.), vec3f(.77, .70, .19));
}

fn atmosphere(c: vec3f, fromEye: vec3f) -> vec3f {
  if (night.moonShift.w > 0.) { return c; }
  let air = 1. - exp(-length(fromEye) * .015); let ray = normalize(vec3f(fromEye.x, abs(fromEye.y) * .5 + .02, fromEye.z));
  return toDisplay(mix(toLight(c), toLight(textureSampleLevel(environment, edge, ray, 5.).rgb), air));
}
const AURORA_EDGE = 1.06;
fn aurora(way: vec3f, blur: f32) -> vec3f {
  if (night.state.y < .5) { return vec3f(0.); }
  let d = normalize(vec3f(way.x, max(way.y, 0.), way.z)); let at = d.xz / (1. + d.y) / AURORA_EDGE * .5 + .5;
  // The sharp curtains, and the faint veil around them. Its hottest folds keep their colour instead of burning white.
  let c = textureSampleLevel(auroraMap, edge, at, blur).rgb + textureSampleLevel(auroraMap, edge, at, 6.).rgb * .16;
  return c * 1.15 / (1. + .75 * max(c.r, max(c.g, c.b)));
}
fn spreadOf(way: vec3f) -> f32 { return log2(length(fwidth(way)) * .5 + 1e-6); }
fn surroundings(at: vec3f, way: vec3f, blur: f32) -> vec3f { return surroundingsAt(at, way, blur, spreadOf(way)); }
/** What a polished surface sees: the clearing, photographed once from just above the strings. */
fn surroundingsAt(at: vec3f, ray: vec3f, blur: f32, spread: f32) -> vec3f {
  let soft = max(blur * 7., spread + log2(f32(textureDimensions(clearing).x))); let seen = textureSampleLevel(clearing, edge, ray, soft);
  // Open sky has no alpha. The aurora moves, so it is added to the photograph there.
  var c = toLight(seen.rgb) + 1.7 * aurora(ray, soft + 1.) * (1. - clamp(seen.a, 0., 1.)) * smoothstep(-.02, .06, ray.y);
  // The keys hide the ice from the fallboard above them.
  if (abs(at.x) < .73 && at.y > .70 && at.z > -.06 && at.z < .05 && ray.y < 0.) { c *= smoothstep(.15, .20, at.z + ray.z * (.717 - at.y) / ray.y); }
  // The lantern's flame is close, so it is mirrored from where it stands.
  let to = LANTERN.xyz - at; let along = max(dot(to, ray), 0.); let miss = length(to - ray * along); let size = .016 + blur * .5 * along;
  return c + mix(EMBER, CREAM, .5) * (3.5 * exp(-miss * miss / (size * size)) * .00026 / (size * size) + .10 * exp(-miss / .05)) * step(1e-4, along) * pastCase(at);
}
/** How much of the light reaches the ground here: the lantern's, the moon's and the open sky's. */
fn unshaded(p: vec2f) -> vec3f {
  let s = textureSample(shadows, tiled, p / SPAN + .5); let inside = smoothstep(.5, .46, max(abs(p.x), abs(p.y)) / SPAN); let open = 1. - .95 * inside * s.a;
  return vec3f((1. - .92 * inside * clamp(s.r / max(s.g, 1e-4), 0., 1.)) * mix(.6, 1., open), 1. - .9 * inside * s.b, open);
}
/** Which way a relief's slopes lean, because pixel rows run down here and a mirrored view turns everything around. */
fn handed(px: vec3f, py: vec3f, world: vec3f) -> f32 { return sign(dot(cross(px, py), view.eye.xyz - world)); }
/** A pattern of thresholds that lets some pixels through. A parked picture's frames each shift it, so their average is smooth. */
fn dither(at: vec2f) -> f32 { return fract(52.9829189 * fract(dot(at, vec2f(.06711056, .00583715))) + frame.jitter.x * .618034); }
/** Turns the covered share of a pixel into that many of its four samples, a different few in each of four neighbours. */
fn coverage(alpha: f32, at: vec2f) -> u32 {
  let p = vec2u(at) & vec2u(1u); let late = array(.06, .56, .81, .31)[p.x + p.y * 2u];
  return array(0u, 2u, 5u, 7u, 15u)[u32(clamp(floor(alpha * 4. - late) + 1., 0., 4.))];
}
/** A clear corridor from the eye to the piano, rounded at the eye. */
fn corridor(world: vec3f) -> f32 {
  let piano = vec3f(0., .9, -.6); let path = vec3f(view.eye.x, abs(view.eye.y), view.eye.z) - piano;
  let t = clamp(dot(world - piano, path) / max(dot(path, path), .0001), 0., 1.);
  return smoothstep(.9, 1.9, length(world - piano - t * path));
}
fn flicker() -> f32 { return .94 + .06 * sin(frame.eye.w * 7.1) * sin(frame.eye.w * 2.9 + 1.); }
fn hashed(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
