@group(1) @binding(0) var sheet: texture_2d<f32>;
struct Inked {
  @builtin(position) at: vec4f, @location(0) world: vec2f, @location(1) run: vec4f, // how far the wipe has gone, along, across, and which side of a line
  @location(2) @interpolate(flat) ink: f32, @location(3) @interpolate(flat) group: f32, @location(4) thin: f32,
  @location(5) spot: vec2f, @location(6) @interpolate(flat) block: f32, // where on the block, as it was drawn
}
@vertex fn drawn(@builtin(vertex_index) order: u32, @location(0) place: vec4f, @location(1) run: vec4f, @location(2) kind: vec2f) -> Inked {
  var o: Inked;
  let block = floor(kind.y / 16.); let group = kind.y - block * 16.;
  let p = place.xy; let side = run.x; var world = moved(p, group); o.thin = 1.;
  if (side != 0.) {
    // A line thinner than a pixel fades instead of breaking up.
    let along = moved(p + place.zw, group) - moved(p - place.zw, group); let t = along / max(length(along), 1e-5); let pixels = abs(side) * print.clock.w;
    o.thin = min(pixels / .55, 1.);
    world += vec2f(-t.y, t.x) * max(pixels, .55) / print.clock.w * sign(side);
  } else {
    // Every colour has a block of its own, and no block ever lands exactly on the last.
    world += vec2f(.55, -.4) * (floor(kind.x) % 3. - 1.);
  }
  o.world = world; o.run = vec4f(run.yzw, side); o.ink = kind.x; o.group = group; o.block = block;
  o.spot = p;
  if (group > 9.5) { o.spot = vec2f(p.x * LONG, p.y); }
  if (group > 10.5 && group < 12.5) { o.spot = vec2f(print.roots[1].x * LONG, print.roots[1].y); }
  o.at = vec4f((world - print.view.xy) * print.view.zw * vec2f(1., -1.), f32(order + 1u) / ORDERS, 1.);
  return o;
}
const EYE = vec2f(985., 285.);
fn above(x: f32, edge: f32) -> f32 { return clamp((x - edge) / max(fwidth(x), 1e-4) + .5, 0., 1.); }
/** How much of the music is here: what the player has let loose over the whole picture, and the drops that landed on this block. */
fn energy(world: vec2f, spot: vec2f, block: i32, stirred: bool) -> f32 {
  var e = print.flood.y * (1. - smoothstep(print.flood.x - 320., print.flood.x, distance(world, PLAYER)));
  // What it sings runs through the whole picture from its eye, one wave behind another.
  let sung = distance(world, EYE); e += print.life.y * (1. - smoothstep(print.life.z - 260., print.life.z, sung)) * (.95 + .55 * sin(sung / 70. - print.clock.x * 4.4));
  if (stirred) {
    for (var i = 0; i < DROPS; i++) {
      let drop = print.drops[i]; let to = floor(drop.w); let age = print.clock.x - drop.x;
      if (i32(to) != block || age > 9.) { continue; }
      let far = distance(spot, drop.yz); let wide = (drop.w - to) * 1000. + .13 * far; let d = far - age * 330.;
      var ring = exp(-d * d / (wide * wide));
      if (d < 0.) { ring = max(ring, .7 * exp(d / (wide * 4.))); }
      e += ring * exp(-age * .62);
    }
  }
  return min(e, 1.35);
}
@fragment fn inked(i: Inked) -> @location(0) vec4f {
  let which = i32(i.ink + .5); let first = which % 32; let to = (which / 32) % 32; let kind = which / 1024;
  let s = i.run.y; let v = i.run.z; let wide = fwidth(i.run.w / max(i.run.x, .001));
  // Long thin streams that run along the shape, cut into flat colours.
  let bend = textureSampleLevel(air, tiled, vec2f(s / 1300. - print.clock.y * .02, v / 420. + .3), 0.).r - .5;
  let q = vec2f(s / 1500. - print.clock.y * .034, v / 74. + .55 * bend);
  let stream = .72 * textureSampleLevel(air, tiled, q, 0.).r + .28 * textureSampleLevel(air, tiled, q * vec2f(1.7, 2.6) + .37, 0.).r;
  // The ink runs ahead along the streams, and its wet edge is the darkest part.
  let block = i32(i.block + .5); let printed = print.blocks[block]; let stirred = printed.w > 1.5; let before = printed.w - select(0., 2., stirred);
  let front = printed.z - distance(i.spot, printed.xy) + (stream - .5) * min(printed.z, 170.) * 1.5; let reached = above(front, 0.) * step(.5, printed.z);
  let inkedIn = max(before, reached); let load = 1. + .5 * reached * (1. - before) * (1. - smoothstep(0., 30., front));
  let e = energy(i.world, i.spot, block, stirred) * inkedIn;
  let level = e * 1.05 + (stream - .5) * 1.9; let fresh = above(level, .52); let far = distance(i.world, EYE); let reach = max(print.wake.w, print.life.z);
  let loud = above(level, mix(1.36 - .8 * print.life.y, 3., smoothstep(reach - 260., reach, far))); let hill = i.group > 12.5; let asleep = select(0., 1. - print.wake.x, i.group > 9.5 && !hill); let idle = above(stream, .60);
  // The ink of the fish washes the hills off it. Their lines go first, because they can't follow its edge.
  var left = 1.;
  if (hill) {
    let fish = print.blocks[WHALE]; let edge = fish.z - distance(i.spot, fish.xy) + select((stream - .5) * min(fish.z, 170.) * 1.5, 110., kind == 1);
    left = 1. - max(max(min(fish.w - select(0., 2., fish.w > 1.5), 1.), above(edge, 0.) * step(.5, fish.z)), smoothstep(.45, .75, print.wake.x));
    if (left <= 0.) { return vec4f(0.); }
  }
  if (kind == 0 || kind == 4) {
    let mottle = textureSampleLevel(sheet, edge, i.at.xy * frame.size.zw, 0.).g - .5;
    var wipe = i.run.x;
    if (wipe > .001 && wipe < .999) { wipe = clamp(wipe + mottle * .1, 0., 1.); }
    wipe = 1. - (1. - wipe) * (1. - wipe);
    if (kind == 4) { return vec4f(ink(first, fresh, loud), 1.) * smoothstep(0., 1., i.run.x + mottle * .1 * step(.001, i.run.x)); }
    var c = mix(ink(first, fresh, loud), ink(to, fresh, loud), wipe);
    if (i.group > 9.5 && !hill) { c = mix(c * (1. - idle * .13 * (1. - fresh)), ink(MISTY, fresh, 0.), .34 * asleep); }
    return vec4f(laid(c, inkedIn, load), 1.) * left;
  }
  if (kind == 1) { return vec4f(scored(ink(first, 0., 0.), inkedIn), 1.) * i.thin * (1. - .42 * asleep) * left; }
  // Drops of pigment, each with a blunt head and a long tail.
  let u = abs(i.run.w / max(i.run.x, .001)); let z = s / 74. - print.clock.y * 1.5 + v; let f = fract(z); let size = screenHash(vec2f(floor(z) * 7. + 300., v * 91.));
  var half = mix(.46, mix(.34, 1., pow(f, .7) * (1. - smoothstep(.86, 1., f)) * (.55 + .45 * size)), clamp(e * 1.3, 0., 1.));
  if (kind == 3) { half = mix(.34, pow(f, .8) * (1. - smoothstep(.9, 1., f)), .85) * (.7 + .5 * size); }
  // The gold is what gives it away, so it comes last.
  if (i.group > 9.5) { half *= smoothstep(.45, .95, print.wake.x); }
  let cover = clamp((half - u) / max(wide, 1e-4) + .5, 0., 1.) * i.thin; let hot = step(.5, clamp(e * 1.4 - .2, 0., 1.) * step(.45, size));
  return vec4f(laid(ink(first, step(.5, e), hot), inkedIn, 1.), 1.) * cover;
}
