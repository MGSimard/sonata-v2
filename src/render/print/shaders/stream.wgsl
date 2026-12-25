// Ink on its way from the piano to the block it prints: a broad ribbon that turns over as it flies, and two threads that wind around it.
const PIECES = 72.;
struct Stream {
  @builtin(position) at: vec4f, @location(0) run: vec3f, // units along, side to side, and from tail to head
  @location(1) @interpolate(flat) look: vec3f, // the ink, its chance and which thread
  @location(2) turn: vec2f, // which of its sides shows, and how wide it is in pixels
}
fn glide(x: f32) -> f32 { return 1. - pow(1. - clamp(x, 0., 1.), 1.7); }
fn path(a: vec2f, b: vec2f, c: vec2f, d: vec2f, u: f32) -> vec2f { let v = 1. - u; return v * v * v * a + 3. * v * v * u * b + 3. * v * u * u * c + u * u * u * d; }
@vertex fn poured(@builtin(vertex_index) corner: u32, @builtin(instance_index) which: u32) -> Stream {
  let slot = which / 3u * 3u; let thread = f32(which % 3u); let when = print.streams[slot]; let to = print.streams[slot + 1u]; let start = print.streams[slot + 2u];
  var o: Stream;
  o.at = vec4f(0., 0., 2., 1.); o.look = vec3f(to.w, when.w, thread);
  let age = print.clock.x - when.x; let head = glide(age / when.y); let freed = max(when.z - when.x, when.y * .52); let tail = glide((age - freed) / (when.y * 1.15));
  if (when.y <= 0. || head - tail < .002) { return o; }
  let held = 1. - smoothstep(0., .12, tail); // still on the strings
  let block = floor(to.z / 16.); let end = moved(to.xy, to.z - block * 16.); let source = start.xy; let way = end - source; let long = length(way); let lean = start.w; let chance = when.w * 6.283;
  // It fans out from the lid, falls onto what lies beside or below, rises straight into what is above, and goes around the piano to what is under it.
  let above = smoothstep(.25, .85, -way.y / long); let under = smoothstep(20., 70., way.y) * (1. - smoothstep(150., 240., abs(end.x - 705.))) * select(-215., 190., lean > 0.);
  let rise = vec2f(source.x + lean * (34. + .26 * long) + under, max(30., source.y - 56. - .40 * long * (1. - .4 * abs(lean))));
  let into = -way * .34 + vec2f(-way.y, way.x) * .16 * (lean + .6 * sin(chance)); let fall = end + mix(vec2f(under - way.x * .30, -30. - .20 * long), into, above);
  let k = floor(f32(corner) * .5) / PIECES; let side = f32(corner & 1u) * 2. - 1.; let u = mix(tail, head, k);
  let time = print.clock.x;
  let here = path(source, rise, fall, end, u); let next = path(source, rise, fall, end, u + .004); let t = normalize(next - path(source, rise, fall, end, u - .004)); let n = vec2f(-t.y, t.x);
  let slack = sin(3.1416 * u) * smoothstep(0., .3, u);
  // Thin where it leaves, full behind the head, and blunt in front, as a loaded brush draws.
  var wide = start.z * mix(.16, .30, held) * (1. + mix(5.25, 2.33, held) * smoothstep(0., .62, k)) * smoothstep(0., mix(.10, .02, held), k) * sqrt(max(0., 1. - pow(max(0., (k - .96) / .04), 2.)));
  let turning = cos(u * long * .0165 + chance - time * 1.1); wide *= (.12 + .88 * abs(turning)) * smoothstep(0., .42, head - tail);
  var off = slack * (9. + .030 * long) * sin(u * long * .0125 - time * 1.5 + chance) + slack * 7. * sin(u * long * .031 - time * 2.1 + chance * 2.);
  if (thread > .5) {
    off += (start.z * 1.25 + 3.) * slack * sin(u * long * .019 - time * 1.7 + chance + thread * 3.1416) * mix(1.25, .8, thread - 1.);
    wide = mix(1.1, .8, thread - 1.) * smoothstep(0., mix(.3, .04, held), k) * smoothstep(1., .82, k);
  }
  let pixels = max(wide, .02) * print.clock.w;
  o.run = vec3f(u * long, side, max(k, held));
  let world = here + n * (off + side * max(pixels, .5) / print.clock.w);
  o.turn = vec2f(turning, pixels);
  o.at = vec4f((world - print.view.xy) * print.view.zw * vec2f(1., -1.), 0., 1.);
  return o;
}
@fragment fn stream(i: Stream) -> @location(0) vec4f {
  let v = i.run.y * select(-1., 1., i.turn.x > 0.); let hair = textureSampleLevel(air, tiled, vec2f(i.run.x / 1100. - i.look.y, v * .11 + i.look.y * 3.), 0.).r - .5;
  let strong = ink(i32(i.look.x + .5), 1., 0.); let thin = min(i.turn.y / .5, 1.);
  // Bands of ink from full to thin, as water is cut, and the pale side of the ribbon wherever it turns over.
  let level = v * .62 + hair * 2.1 + select(.62, 0., i.turn.x > 0.); let soft = max(fwidth(v) * .62 + fwidth(hair) * 2.1, 1e-4);
  let load = 1.22 - .34 * clamp((level + .22) / soft + .5, 0., 1.) - .36 * clamp((level - .18) / soft + .5, 0., 1.) - .27 * clamp((level - .62) / soft + .5, 0., 1.);
  // The brush runs dry towards the tail: its hairs part and let the picture through.
  let dry = hair + .5 - mix(.36, 1.2, smoothstep(.0, .55, i.run.z)); let whole = 1. - clamp(dry / max(fwidth(dry), 1e-4) + .5, 0., 1.);
  let rim = clamp((abs(i.run.y) - 1.) * i.turn.y + 2.1, 0., 1.) * smoothstep(3.5, 7., i.turn.y);
  if (i.look.z > .5) { return vec4f(select(thinned(strong, 1.2), ink(GOLDEN, 1., 0.), i.look.z < 1.5), 1.) * thin; }
  return vec4f(mix(thinned(strong, load), ink(KEY, 0., 0.), rim), 1.) * whole * thin;
}
