diagnostic(off, derivative_uniformity);
struct Frame {
  viewProj: mat4x4f,
  eye: vec4f,      // w: time
  rayX: vec4f, rayY: vec4f, rayZ: vec4f, // from the middle of the picture to its right and top edges, and to the middle itself
  size: vec4f,     // pixels, then one pixel
  sun: vec4f,      // where on screen, how visible, aspect
  rect: vec4f,     // the part of the screen the moving parts can cover
  counts: vec4f,   // unused, whether the music shows, unused, near plane
  jitter: vec4f,   // which of a parked picture's frames this is
  ahead: vec4f,    // the way the lens points, which is not the middle of the picture while the Overlay piano covers some of it
  below: vec4f,    // the part of the screen their mirror image can cover
}
struct View { vp: mat4x4f, eye: vec4f }
struct Music {
  lamp: array<vec4f, 64>, lampTint: array<vec4f, 64>, // place and reach; colour and how far it has burnt out
  ring: array<vec4f, 12>, ringTint: array<vec4f, 12>, // place, radius, strength; colour
  sap: array<vec4f, 7>, sapTint: array<vec4f, 7>,     // angle, height, length, strength; colour
  waves: array<vec4f, 8>,                             // place along the piano, start
  state: vec4f,                                       // how far the crown is lit, how awake it is, night, dawn
  counts: vec4f,                                      // lamps, rings, saps
}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> view: View;
@group(0) @binding(2) var<storage, read> routes: array<vec4f>;
@group(0) @binding(3) var tiled: sampler;
@group(0) @binding(4) var edge: sampler;
@group(0) @binding(5) var sky: texture_cube<f32>;
@group(0) @binding(6) var grove: texture_cube<f32>;
@group(0) @binding(7) var wind: texture_2d<f32>;
@group(0) @binding(8) var<uniform> music: Music;
@group(0) @binding(9) var lamps: texture_3d<f32>;
const GRID_AT = vec3f(-13.5, 0., -20.);
const GRID_SIZE = vec3f(80., 52., 76.);
const GRID_FIT = vec3f(3.5);

const SUN = vec3f(-.8697, .042, -.4919);
const TREE = vec3f(-1.8, 0., -8.8);
const GROWN = 1.5;
fn toLight(c: vec3f) -> vec3f { return pow(max(c, vec3f(0.)), vec3f(2.2)); }
fn toDisplay(c: vec3f) -> vec3f { return pow(max(c, vec3f(0.)), vec3f(1. / 2.2)); }
fn hash(n: f32) -> f32 { return fract(sin(n * 91.345) * 47453.5453); }
fn atmosphere(c: vec3f, fromEye: vec3f) -> vec3f {
  let air = 1. - exp(-length(fromEye) * .0065);
  let ray = normalize(vec3f(fromEye.x, abs(fromEye.y), fromEye.z));
  let behind = textureSampleLevel(sky, edge, ray, 5.).rgb;
  let toward = max(dot(ray, SUN), 0.);
  return toLight(mix(c, behind, air)) + vec3f(1., .46, .50) * (.22 * pow(toward, 6.) + .85 * pow(toward, 70.)) * air;
}
/** How far apart neighbouring pixels look, as a mip level of a cube one texel wide. */
fn spreadOf(way: vec3f) -> f32 { return log2(length(fwidth(vec3f(way.x, abs(way.y), way.z))) * .5 + 1e-6); }
fn surroundings(at: vec3f, way: vec3f, blur: f32) -> vec3f { return surroundingsAt(at, way, blur, spreadOf(way)); }
fn surroundingsAt(at: vec3f, way: vec3f, blur: f32, spread: f32) -> vec3f {
  let up = select(1., -1., way.y < 0.);
  let ray = vec3f(way.x, abs(way.y), way.z);
  let start = vec3f(at.x, at.y * up, at.z);
  let toTree = normalize(start + ray * 10. - vec3f(0., 1., -.9));
  var c = textureSampleLevel(sky, edge, ray, max(blur * 7., spread + log2(f32(textureDimensions(sky).x)))).rgb;
  var tree = textureSampleLevel(grove, edge, toTree, max(blur * 7., spread + log2(f32(textureDimensions(grove).x))));
  tree = vec4f(mix(tree.rgb, vec3f(1.15, .72, .78) * (.45 * tree.a + .75 * max(tree.r, max(tree.g, tree.b))), music.state.y * smoothstep(.15, .35, toTree.y)), tree.a);
  let angle = acos(clamp(dot(ray, SUN), -1., 1.));
  let sun = vec3f(1., .80, .62) * 40. / (1. + blur * 60.) * (1. - smoothstep(.015, .030 + blur * .6, angle)) + vec3f(1., .66, .46) * 1.2 * exp(-angle * 16.);
  c = toLight(c * (1. - tree.a) + tree.rgb) + sun * (1. - tree.a);
  return c * select(vec3f(1.), vec3f(.62, .62, .72), up < 0.);
}
fn cleared(world: vec3f, near: f32, far: f32) -> f32 {
  let eye = vec3f(view.eye.x, abs(view.eye.y), view.eye.z);
  let target_ = vec3f(0., .9, -.6);
  let path = eye - target_;
  let t = clamp(dot(world - target_, path) / dot(path, path), 0., 1.);
  return smoothstep(near, far, length(world - target_ - t * path) + (1. - smoothstep(0., .12, t)) * 3.);
}
fn screenHash(p: vec2f) -> f32 { return fract(52.982 * fract(dot(p, vec2f(.06711, .00584)))); }
struct Screen { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn screen(@builtin(vertex_index) i: u32) -> Screen {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Screen(vec4f(p * 2. - 1., 0., 1.), vec2f(p.x, 1. - p.y));
}
// Light in ten bits: a square root keeps the steps fine in the dark, and the division leaves room for light brighter than white.
fn packed(c: vec3f) -> vec3f { let light = min(c, vec3f(200.)); return sqrt(light / (1. + light)); }
fn unpacked(c: vec3f) -> vec3f { let light = c * c; return light / (1. - light); }
fn grained(c: vec3f, at: vec2f) -> vec3f { return c * (1. + (screenHash(at + frame.jitter.x * 3.7) - .5) * vec3f(.0156, .0156, .0312)); }
