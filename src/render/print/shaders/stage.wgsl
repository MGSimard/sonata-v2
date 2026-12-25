// Cuts the piano and the Pianist into the picture, in flat inks with a line at every edge.
@group(1) @binding(1) var figure: texture_2d<f32>;
struct Staged { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn staged(@builtin(vertex_index) i: u32) -> Staged {
  let uv = vec2f(f32(i & 1u), f32(i >> 1u)); let world = print.stage.xy + vec2f(uv.x, uv.y - 1.) * print.stage.zw;
  return Staged(vec4f((world - print.view.xy) * print.view.zw * vec2f(1., -1.), (print.life.w + .5) / ORDERS, 1.), uv);
}
fn read(p: vec2i) -> vec4f { return textureLoad(figure, clamp(p, vec2i(0), vec2i(textureDimensions(figure)) - 1), 0); }
fn cut(p: vec2i, bold: f32, fine: f32, loud: f32, printed: f32) -> vec4f {
  let here = read(p); let solid = here.w > .5; var outline = false; var crease = false; let reach = select(bold, fine, solid);
  for (var k = 0; k < 8; k++) {
    let turn = f32(k) * .7854; let there = read(p + vec2i(round(vec2f(cos(turn), sin(turn)) * reach)));
    if (!solid) { outline = outline || there.w > .5; continue; }
    if (there.w < .5) { continue; }
    let same = abs(there.w - here.w) < .5; let behind = here.z - there.z;
    // The line is cut into whatever lies behind.
    if (behind > select(.03, .10, here.w < 1.5)) { crease = true; }
    else if (same && here.w < 1.5 && dot(here.xy - there.xy, here.xy - there.xy) > 1.1) { crease = true; }
  }
  if (!solid) { return select(vec4f(0.), vec4f(scored(ink(KEY, 0., 0.), printed), 1.), outline); }
  let up = here.y; var c = ink(KEY, 0., 0.);
  if (here.w < 1.5) { c = select(select(c, mix(c, ink(BACK, 1., 0.), .55), up > .55), ink(GOLDEN, 1., loud), crease); }
  else if (here.w < 2.5) { c = select(mix(ink(PAPERY, 0., 0.), ink(WARM, 0., 0.), select(0., .22, up < -.15)), ink(KEY, 0., 0.), crease); }
  else if (here.w < 3.5) { c = ink(GOLDEN, 0., loud); }
  else if (here.w < 4.5) { c = select(ink(PAPERY, 0., 0.), ink(KEY, 0., 0.), crease); }
  else { c = ink(TIP, 1., 0.); }
  if (crease && here.w > 1.5) { return vec4f(scored(c, printed), 1.); }
  return vec4f(laid(c, printed, 1.), 1.);
}
@fragment fn stage(i: Staged) -> @location(0) vec4f {
  let p = i.uv * vec2f(textureDimensions(figure)); let bold = max(1., print.clock.w * 1.9); let fine = max(1., print.clock.w * .75); let loud = step(.45, print.flood.z); var sum = vec4f(0.);
  let world = print.stage.xy + vec2f(i.uv.x, i.uv.y - 1.) * print.stage.zw; let ready = print.blocks[PIANO]; let before = ready.w - select(0., 2., ready.w > 1.5);
  let front = ready.z - distance(world, ready.xy) + 26. * (textureSampleLevel(air, tiled, world / vec2f(900., 90.), 0.).r - .5); let printed = max(before, clamp(front / 3., 0., 1.) * step(.5, ready.z));
  for (var k = 0; k < 4; k++) { sum += cut(vec2i(floor(p + vec2f(f32(k & 1), f32(k >> 1)) - .5)), bold, fine, loud, printed); }
  return sum * .25;
}
