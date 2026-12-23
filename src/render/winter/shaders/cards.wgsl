// Distant trees are pictures that turn with the eye: a row for each variety, and a column for each side it is seen from.
@group(1) @binding(0) var colour: texture_2d<f32>;
@group(1) @binding(1) var normals: texture_2d<f32>;
const VIEWS = 8.;
struct Card { @builtin(position) at: vec4f, @location(0) tile: vec2f, @location(1) turn: vec2f, @location(2) right: vec3f, @location(3) world: vec3f }
@vertex fn card(@builtin(vertex_index) i: u32, @location(0) stand: vec4f, @location(1) size: vec4f) -> Card {
  let uv = vec2f(f32(i & 1u), f32(i >> 1u)); let away = normalize(vec3f(view.eye.x - stand.x, 0., view.eye.z - stand.z)); let right = vec3f(away.z, 0., -away.x);
  let spin = (stand.w - atan2(away.x, away.z)) * VIEWS / 6.2831853; let angle = spin - VIEWS * floor(spin / VIEWS); let column = floor(angle);
  let world = stand.xyz + size.x * right * (uv.x - .5) * .7 + vec3f(0., size.y * ((uv.y - .5) * 1.05 + .5), 0.);
  return Card(view.vp * vec4f(world, 1.), (vec2f(column, size.z) + uv) / VIEWS, vec2f((select(column + 1., 0., column > 6.5) - column) / VIEWS, smoothstep(.36, .64, fract(angle))), right, world);
}
@fragment fn distant(i: Card) -> @location(0) vec4f {
  // The steps come from before the jump to the neighbouring picture.
  let dx = dpdx(i.tile); let dy = dpdy(i.tile); let mask = dither(i.at.xy); let at = i.tile + vec2f(select(0., i.turn.x, mask < i.turn.y), 0.);
  let c = textureSampleGrad(colour, edge, at, dx, dy); let seen = textureSampleGrad(normals, edge, at, dx, dy).rgb;
  // Only the ice shows pictures of the trees that the eye can pass.
  if (c.a < .35 || (view.eye.y < 0. && mask >= corridor(i.world))) { discard; }
  let base = c.rgb / c.a; let v = seen / c.a * 2. - 1.; let up = vec3f(0., 1., 0.);
  return vec4f(forestLight(i.world, normalize(i.right * v.x + up * v.y + cross(i.right, up) * v.z), base * base, .8), smoothstep(.35, .72, c.a));
}
