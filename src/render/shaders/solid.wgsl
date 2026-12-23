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
const LID = vec3f(.511, -.860, 0.);
const KEYLIGHT = vec3f(2.5, 1.25, .86);
fn strings(world: vec3f, r: vec3f, n: vec3f, rough: f32, kind: f32) -> vec3f {
  let c = surroundings(world, r, rough);
  let hit = world.xz + r.xz * ((.86 - world.y) / min(r.y, -.001));
  let fan = hit.x * (1. + .35 * hit.y) / .227; let strut = abs(fract(fan) - .5); let wide = fwidth(hit.x) / .227;
  let inward = select(world.y > .86 && world.z < -.1 && dot(n.xz, vec2f(-.426, -1.) - world.xz) > 0., (n.y < -.5), (world.y > .997));
  if (kind > 3.5 || !inward || r.y >= -.02) { return c; }
  let inside = smoothstep(vec2f(-.662, -1.95), vec2f(-.587, -1.80), hit) * smoothstep(vec2f(.624, -.10), vec2f(.530, -.22), hit);
  let string = mix(.75 + .25 * sin(hit.x * 550.), .75, smoothstep(.002, .006, wide * .227));
  let plate = mix(vec3f(.25, .085, .034) * string, vec3f(.90, .34, .11), 1. - smoothstep(.07 - wide, .10 + wide, strut));
  return mix(c, plate * mix(.45, 1., smoothstep(-1.9, -.3, hit.y)), inside.x * inside.y);
}
fn shade(i: Solid) -> vec3f {
  let world = i.world; let kind = i.finish.z;
  let v = normalize(view.eye.xyz - world);
  var n = normalize(i.N);
  let px = dpdx(world); let py = dpdy(world);
  var flatly = normalize(cross(px, py)); flatly *= sign(dot(flatly, n));
  n = normalize(mix(n, flatly, smoothstep(.9990, .9997, dot(flatly, n))));
  let board = dot(n, LID);
  if (world.y > .997 && world.z < .1) { n = normalize(mix(n, LID * sign(board), smoothstep(.97, .99, abs(board)))); }
  var rough = i.finish.x; var metal = i.finish.y; var base = i.pigment;
  let coat = select(0., 1., abs(kind - 1.) < .5);
  // The Pianist's carved porcelain, mended with gold.
  let baked = textureSample(porcelain, tiled, i.uv); let ux = dpdx(i.uv); let uy = dpdy(i.uv);
  if (i.glazed == 1u) {
    let fine = max(fwidth(baked.b) * .7, .004); let gold = smoothstep(fine, -fine, baked.b - .5); let worn = baked.a;
    base = mix(base, mix(vec3f(.88, .5, .13), vec3f(.012, .01, .01), worn), gold);
    rough = mix(rough, mix(.36, .25, worn), gold); metal = mix(metal, .7 - .7 * worn, gold);
    let q1 = cross(py, n); let q0 = cross(n, px);
    let T = q1 * ux.x + q0 * uy.x; let B = q1 * ux.y + q0 * uy.y; let long = max(dot(T, T), dot(B, B));
    let carved = baked.rg * 2. - 1.; let turn = inverseSqrt(max(long, 1e-20)) * sign(dot(cross(px, py), n));
    n = normalize((T * carved.x + B * carved.y) * turn + n * sqrt(max(0., 1. - dot(carved, carved))));
  }
  if (kind > 6.5) {
    let bend = max(abs(dpdx(i.N)), abs(dpdy(i.N))); let c = figure(world, n, v, base, rough, metal, bend);
    return atmosphere(select(12.92 * c, 1.055 * pow(max(c, vec3f(0.)), vec3f(1. / 2.4)) - .055, c > vec3f(.0031308)), world - view.eye.xyz);
  }
  let casting = kind > 3.5 && kind < 5.5; var frame_ = Cast(n, rough, base, 1.);
  if (casting) { frame_ = castSurface(world, px, py, n, rough, base, kind > 4.5); n = frame_.n; rough = frame_.rough; base = frame_.base; }
  let facing = clamp(dot(n, v), 0., 1.); let fresnel = pow(1. - facing, 4.);
  let ray = reflect(-v, n); let lacquer = metal < .5 && rough < .17;
  let reflected = strings(world, ray, n, select(rough, .03, lacquer), kind);
  let keys = world.y > .654 && world.y < .752 && world.z > 0. && world.z < .2 && abs(world.x) < .615;
  let open = vec3f(.22, .25, .36) * (.62 + .38 * n.y) + vec3f(.40, .39, .44) * select(0., max(n.y, 0.), keys);
  let diffuse = base * (open + KEYLIGHT * max(dot(n, SUN), 0.) * select(1., 0., keys));
  let gloss = (1. - rough) * (1. - rough); let l = normalize(vec3f(.35, 1., .45));
  let spec = pow(max(dot(n, normalize(v + l)), 0.), mix(15., 140., gloss)) * .25;
  let shine = reflected * (.028 + .051 * coat + .47 * fresnel) + .52 * spec;
  let brass = base * (.13 + .34 * max(dot(n, l), 0.) + reflected + spec) * vec3f(1., .81, .61);
  var c = mix(diffuse + gloss * shine, brass, metal);
  let spread = spreadOf(ray);
  if (casting) { c = castLight(world, frame_, ray, metal, fresnel, reflected, spread); }
  else if (lacquer) { c = diffuse * .35 + reflected * (.14 + .86 * pow(1. - facing, 5.)); }
  else { c += vec3f(.07, .105, .38) * max(0., dot(n, normalize(vec3f(-.5, .3, -1.)))) * .06 * (.19 + fresnel); }
  if (abs(kind - 3.) < .5 && n.z > .95 && ray.y < -.02) {
    let hit = world.xz + ray.xz * ((.717 - world.y) / ray.y); let key = (hit.x / 1.225 + .5) * 52. + .5; let gap = abs(fract(key) - .5);
    var white = smoothstep(0., .06, gap); let step_ = (floor(key) + 5.) % 7.;
    if (hit.y < .11 && step_ != 0. && step_ != 3.) { white *= smoothstep(.20, .31, gap); }
    c += vec3f(.058, .055, .069) * white * (1. - smoothstep(.122, .169, hit.y)) * (1. - smoothstep(.587, .615, abs(hit.x)));
  }
  if (kind > 1.5 && kind < 2.5) { c *= mix(.34, .94, smoothstep(-.738, .511, world.x)) * mix(.52, 1., smoothstep(-2.04, -1.63, world.z)); }
  if (world.y > .673 && world.y < .737 && world.z > 0. && world.z < .2 && abs(world.x) < .615) { c *= mix(.42, 1., smoothstep(.018, .125, world.z)); }
  // The seat, in the shade of its player.
  if (kind > 5.5) { c *= mix(.3, 1., smoothstep(.095, .28, length(world.xz - vec2f(0., .61)))); }
  let into = max(dot(-v, SUN), 0.);
  if (keys) { c = c * vec3f(.87, .85, 1.) + vec3f(.008, .007, .020); }
  else { c += vec3f(1., .47, .38) * fresnel * fresnel * smoothstep(-.25, .7, dot(n, SUN)) * (.2 + 1.6 * into * into * into); }
  c = mix(c, vec3f(.24, .42, 1.), i.highlight * .88);
  return atmosphere(toDisplay(c), world - view.eye.xyz);
}
@fragment fn plain(i: Solid) -> @location(0) vec4f { return vec4f(shade(i), 1.); }
/** While no music lights the tree. The alpha says empty, solid (a third) or tree (one). */
@fragment fn silent(i: Solid) -> @location(0) vec4f { return vec4f(packed(shade(i)), .3333); }
/** With facts for the music's light: none here, only that something covers the sample. */
struct Marked { @location(0) c: vec4f, @location(1) facts: vec4f }
@fragment fn lit(i: Solid) -> Marked { return Marked(vec4f(grained(shade(i), i.at.xy), 1.), vec4f(0., 0., 0., 1.)); }
