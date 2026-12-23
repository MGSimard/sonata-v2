// Distant trees are pictures that turn with the eye: a row for each variety, and a column for each side it is seen from.
@group(1) @binding(0) var colour: texture_2d<f32>;
@group(1) @binding(1) var normals: texture_2d<f32>;
const VIEWS = 8.;
struct Card { @builtin(position) @invariant at: vec4f, @location(0) tile: vec2f, @location(1) turn: vec2f, @location(2) right: vec3f, @location(3) world: vec3f }
@vertex fn card(@builtin(vertex_index) i: u32, @location(0) stand: vec4f, @location(1) size: vec4f) -> Card {
  let uv = vec2f(f32(i & 1u), f32(i >> 1u)); let away = normalize(vec3f(view.eye.x - stand.x, 0., view.eye.z - stand.z)); let right = vec3f(away.z, 0., -away.x);
  let spin = (stand.w - atan2(away.x, away.z)) * VIEWS / 6.2831853; let angle = spin - VIEWS * floor(spin / VIEWS); let column = floor(angle);
  let world = stand.xyz + size.x * right * (uv.x - .5) * .7 + vec3f(0., size.y * ((uv.y - .5) * 1.05 + .5), 0.);
  return Card(view.vp * vec4f(world, 1.), (vec2f(column, size.z) + uv) / VIEWS, vec2f((select(column + 1., 0., column > 6.5) - column) / VIEWS, smoothstep(.36, .64, fract(angle))), right, world);
}
struct Step { x: vec2f, y: vec2f, at: vec2f, mask: f32 }
/** The steps come from before the jump to the neighbouring picture. */
fn stepOf(i: Card) -> Step { let mask = dither(i.at.xy); return Step(dpdx(i.tile), dpdy(i.tile), i.tile + vec2f(select(0., i.turn.x, mask < i.turn.y), 0.), mask); }
fn painted(i: Card, s: Step, c: vec4f) -> vec4f {
  let seen = textureSampleGrad(normals, edge, s.at, s.x, s.y).rgb;
  let base = c.rgb / c.a; let v = seen / c.a * 2. - 1.; let up = vec3f(0., 1., 0.);
  return vec4f(forestLight(i.world, normalize(i.right * v.x + up * v.y + cross(i.right, up) * v.z), base * base, .8), smoothstep(.35, .72, c.a));
}
@fragment fn distant(i: Card) -> @location(0) vec4f {
  let s = stepOf(i); let c = textureSampleGrad(colour, edge, s.at, s.x, s.y); let shown = painted(i, s, c);
  // Only the ice shows pictures of the trees that the eye can pass.
  if (c.a < .35 || (view.eye.y < 0. && s.mask >= corridor(i.world))) { discard; }
  return shown;
}
// The eye's own view: depth first, so only the trees that show are shaded.
@fragment fn cutCard(i: Card) -> @builtin(sample_mask) u32 {
  let s = stepOf(i); let mask = coverage(smoothstep(.35, .72, textureSampleGrad(colour, edge, s.at, s.x, s.y).a), i.at.xy);
  if (mask == 0u) { discard; }
  return mask;
}
@fragment fn distantSeen(i: Card) -> @location(0) vec4f { let s = stepOf(i); return painted(i, s, textureSampleGrad(colour, edge, s.at, s.x, s.y)); }
