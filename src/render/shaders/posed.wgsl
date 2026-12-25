struct Finish { colour: vec4f, metal: vec4f }
@group(1) @binding(0) var<storage, read> poses: array<mat4x4f>;
@group(1) @binding(1) var<storage, read> finishes: array<Finish>;
@group(1) @binding(2) var porcelain: texture_2d<f32>;
@group(1) @binding(3) var grains: texture_2d<f32>;
@group(1) @binding(4) var pinBank: texture_2d<f32>;
@group(1) @binding(5) var plateRelief: texture_2d<f32>;
// The Pianist: how far each joint has moved, and which four joints carry a vertex, a byte for each and one for its share.
struct Held { first: u32, by: array<vec2u> }
@group(1) @binding(6) var<storage, read> joints: array<mat4x4f>;
@group(1) @binding(7) var<storage, read> held: Held;
fn carried(vertex: u32) -> mat4x4f {
  let by = held.by[vertex - held.first]; let which = (vec4u(by.x) >> vec4u(0u, 8u, 16u, 24u)) & vec4u(255u); let share = unpack4x8unorm(by.y);
  return joints[which.x] * share.x + joints[which.y] * share.y + joints[which.z] * share.z + joints[which.w] * share.w;
}
struct Solid {
  @builtin(position) @invariant at: vec4f,
  @location(0) world: vec3f, @location(1) N: vec3f, @location(2) finish: vec3f, @location(3) pigment: vec3f,
  @location(4) highlight: f32, @location(5) uv: vec2f, @location(6) @interpolate(flat) glazed: u32,
}
@vertex fn solid(@builtin(vertex_index) vertex: u32, @location(0) position: vec3f, @location(1) normal: vec4f, @location(2) ids: vec2u, @location(3) tag: f32) -> Solid {
  var o: Solid;
  let paint = finishes[ids.y];
  var p = position; var n = normal.xyz; var kind = tag;
  if (ids.x != 0u) {
    var pose = poses[ids.x];
    let highlight = pose[0].w; let bend = pose[1].w;
    pose[0].w = 0.; pose[1].w = 0.; pose[2].w = 0.; pose[3].w = 1.;
    p = (pose * vec4f(p, 1.)).xyz; n = (pose * vec4f(n, 0.)).xyz;
    o.highlight = highlight;
    if (kind >= 10. && kind < 12.) { p.y += bend * sin(3.14159265 * (kind - 10.)); kind = 0.; }
  }
  if (kind >= 4096.) {
    let u = floor(kind / 4096.); o.uv = vec2f((u - 1.) / 4094., (kind - u * 4096.) / 4095.); o.glazed = 1u; kind = 7.;
  }
  if (kind < 0. || (kind >= 10. && kind < 12.)) { kind = 0.; }
  o.pigment = paint.colour.rgb; o.finish = vec3f(paint.colour.a, paint.metal.x, kind);
  o.world = vec3f(p.z, p.y - .0334, .20 - p.x);
  o.N = vec3f(n.z, n.y, -n.x);
  if (kind == 7.) { let turn = carried(vertex); o.world = (turn * vec4f(o.world, 1.)).xyz; o.N = (turn * vec4f(o.N, 0.)).xyz; }
  o.N = normalize(o.N);
  o.at = view.vp * vec4f(o.world, 1.);
  return o;
}
