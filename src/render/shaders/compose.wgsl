@group(1) @binding(2) var mirror: texture_2d<f32>;
fn sunlight(d: vec3f, strength: f32) -> vec3f {
  let angle = acos(clamp(dot(normalize(d), SUN), -1., 1.));
  return vec3f(1., .80, .62) * 48. * (1. - smoothstep(.017, .023, angle)) * strength
    + vec3f(1., .66, .46) * 1.25 * exp(-angle * 22.) + vec3f(1., .45, .46) * .26 * exp(-angle * 7.);
}
fn cirrus(d: vec3f) -> vec3f {
  let pos = d.xz / (d.y + sqrt(d.y * d.y + .065));
  var uv = vec2f(dot(pos, vec2f(.8, -.6)), dot(pos, vec2f(.6, .8)));
  uv.x -= frame.eye.w * .0018; uv *= vec2f(.22, .72);
  let flow = textureSample(wind, tiled, uv * .54).rg; uv.y += .21 * (flow.g - .5);
  let strands = textureSample(wind, tiled, uv).r * .72 + textureSample(wind, tiled, uv * 2.81).g * .28;
  let warmth = max(0., dot(d, SUN));
  return mix(vec3f(.047, .063, .096), vec3f(.105, .062, .066), warmth * warmth) * smoothstep(.49, .76, strands) * smoothstep(.22, .68, flow.r) * smoothstep(.06, .22, d.y);
}
fn rootlight(p: vec2f, dx: vec2f, dy: vec2f) -> vec3f {
  let q = (p - TREE.xz) / GROWN; let far = max(length(q), .3); let turn = atan2(q.y, q.x) / 6.2832; let outward = log(far);
  let fit = vec2f(4. / 6.2832, .22);
  let gx = vec2f(q.x * dx.y - q.y * dx.x, dot(q, dx)) / (far * far) * fit; let gy = vec2f(q.x * dy.y - q.y * dy.x, dot(q, dy)) / (far * far) * fit;
  let slow = textureSampleGrad(wind, tiled, vec2f(turn * 2., outward * .3 - frame.eye.w * .012), gx, gy).g;
  let run = textureSampleGrad(wind, tiled, vec2f(turn * 4., outward * .22 - frame.eye.w * .022 + slow * .12), gx, gy).r;
  let streams = smoothstep(.42, .72, run); let pool = exp(-max(far - 1.2, 0.) * .46);
  var tint = mix(vec3f(1., .50, .19), vec3f(1., .16, .25), smoothstep(1.2, 4., far));
  tint = mix(tint, vec3f(.50, .14, .62), smoothstep(3.5, 8., far));
  return tint * (pool * (.35 + 1.5 * streams) + .42 * streams * exp(-far * .21));
}
fn ripples(p: vec2f, elevation: f32) -> f32 {
  var wave = 0.; let time = frame.eye.w; if (dot(p, p) > 135.) { return 0.; }
  for (var i = 0; i < 8; i++) {
    let age = time - music.waves[i].y; if (age < 0. || age > 4.) { continue; }
    let behind = age * 2.65 - length(p - vec2f(music.waves[i].x, -.25)); if (behind < -.18 || behind > 7.) { continue; }
    wave += sin(behind * 12.) * smoothstep(-.18, .18, behind) * exp(-max(behind, 0.) * .92) * (1. - smoothstep(.5, 4., age));
  }
  return .0042 * tanh(.72 * wave) * smoothstep(.02, .13, elevation);
}
struct Rings { c: vec3f, wave: f32 }
fn rings(p: vec2f, foot: f32) -> Rings {
  var o = Rings(vec3f(0.), 0.);
  for (var i = 0u; i < u32(music.counts.y); i++) {
    let ring = music.ring[i]; let r = ring.z; var d = length(p - ring.xy); if (r - d < -.4 - foot - .11 * r || r - d > 2.3 + .41 * r) { continue; }
    d += (textureSampleLevel(wind, tiled, p * .11 + ring.xy * .37, 0.).r - .5) * .22 * r; let behind = r - d;
    // Past here nothing of the ring is left to see.
    if (behind < -.4 - foot || behind > 2.3 + .3 * r) { continue; }
    let own = .022 + .012 * r; let w = max(own, foot * .55); let tight = 1. / (w * w); let gap = .20 + .10 * r; let fade = ring.w * min(1., own / (foot * .55) + .25);
    let b = vec4f(behind) - vec4f(0., 1., 2., 3.) * gap; let weak = vec4f(1., .52, .2704, .140608) * fade;
    let line = exp(-b * b * tight); let skirt = exp(-max(b, vec4f(0.)) * 3.2) * step(vec4f(0.), b) * .16;
    o.c += music.ringTint[i].rgb * dot(weak, line * 1.25 + skirt); o.wave += dot(line, weak) * .010;
  }
  return o;
}
/** One ragged edge sweeping outward from the roots. x: whether it has passed this place, y: light along the edge. */
fn passing(p: vec2f, reach: f32, foot: f32) -> vec2f {
  if (reach < .001) { return vec2f(0.); }
  let ragged = (textureSampleLevel(wind, tiled, p * .045, 0.).r - .5) * 13. + (textureSampleLevel(wind, tiled, p * .16, 0.).g - .5) * 4.5;
  let left = reach + ragged * smoothstep(0., 12., reach) - length(p - TREE.xz); let passed = smoothstep(0., max(.12, foot), left);
  return vec2f(passed, exp(-max(left, 0.) * 1.6) * passed);
}
fn hash2(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn starfield(d: vec3f) -> vec3f {
  var c = mix(vec3f(.030, .036, .155), vec3f(.010, .012, .060), smoothstep(0., .45, d.y)); let uv = d.xz / (d.y + .35); let foot = fwidth(uv.x) + fwidth(uv.y);
  let band = dot(uv, normalize(vec2f(.83, -.56))) + .62 + .55 * (textureSample(wind, tiled, uv * .17).r - .5);
  let milk = exp(-band * band * 4.); let dust = smoothstep(.40, .66, textureSample(wind, tiled, uv * .42 + .3).g); let cloud = textureSample(wind, tiled, uv * .8).r;
  c += milk * 1.5 * (vec3f(.16, .15, .46) + vec3f(.62, .24, .50) * smoothstep(.45, .75, cloud)) * (.30 + 1.9 * cloud * cloud) * (1. - .75 * dust * exp(-band * band * 26.));
  for (var k = 0; k < 3; k++) {
    let size = 34. + f32(k) * 38.; let g = uv * size; let id = floor(g); let h = hash2(id + f32(k) * 17.); if (h < .935 - .40 * milk) { continue; }
    let o = vec2f(hash2(id + 3.1), hash2(id + 7.7)) * .7 + .15; let l = length(fract(g) - o); let px = foot * size; let w = max(.030 + .035 * h * h * h, px * .42);
    c += step(.935 - .40 * milk, h) * exp(-l * l / (w * w)) * mix(vec3f(.65, .78, 1.), vec3f(1., .82, .72), hash2(id + 9.)) * (.35 + 5. * pow(hash2(id + 5.), 6.)) * min(1., .16 / px);
  }
  return c;
}
fn block(any_: bool) -> bool { var v = select(0., 1., any_); v = min(1., v + abs(dpdxFine(v))); return v + abs(dpdyFine(v)) > .5; }
fn shownAs(c: vec4f) -> vec3f { return toDisplay(c.rgb / max(c.a, .001)) * c.a; }
struct Composed { @location(0) c: vec4f, @builtin(frag_depth) depth: f32 }
/** What is near lies over the sky and the water. object: how much of the pixel the glow should treat as a thing. */
fn composed(i: Screen, ray: vec3f, front: vec4f, object: f32, depth: f32) -> Composed {
  let d = normalize(ray); let elevation = abs(d.y); let below = d.y < 0.;
  let here = frame.eye.xz + d.xz * frame.eye.y / max(.002, elevation); let foot = fwidth(here.x) + fwidth(here.y);
  var open = select(1., 0., front.a > .999); open = min(1., open + abs(dpdxFine(open))); open += abs(dpdyFine(open));
  // Only a whole covered 2x2 may stop: an open neighbour still needs this pixel to choose its mip level.
  if (open < .5) { return Composed(vec4f(front.rgb, object), depth); }
  let hx = dpdx(here); let hy = dpdy(here); var roots = vec3f(0.); if (below) { roots = rootlight(here, hx, hy); }
  var wave = 0.; var note = Rings(vec3f(0.), 0.); let night_ = music.state.z;
  if (below) { wave = ripples(here, elevation); note = rings(here, foot); wave += note.wave; note.c *= exp(-length(here - frame.eye.xz) * .012); }
  let tilt = wave * 3.5; let turned = vec3f(d.x, elevation + wave + tilt, d.z);
  var c = vec3f(0.); var solid = 0.; var night = 0.; var rim = 0.;
  if (below && night_ > 0.) {
    let gone = passing(here, night_, foot); let mended = passing(here, music.state.w, foot);
    night = gone.x * (1. - mended.x); rim = gone.y * (1. - mended.x) + mended.y * gone.x; night *= mix(.12, 1., smoothstep(.004, .085, elevation));
    let crest = night_ - length(here - TREE.xz); wave += .010 * exp(-crest * crest * .10) * sin(crest * 2.2);
  }
  // A whole 2x2 block goes the same way, so the look-ups inside still know their mip level.
  var image = vec4f(0.); if (below) { image = textureSampleLevel(mirror, edge, i.uv + vec2f(0., wave), 0.); }
  if (block(night < .999 && image.a < .999)) { c = textureSample(sky, edge, turned).rgb; c += cirrus(turned) * (1. - c); c = toDisplay(toLight(c) + sunlight(turned, select(1., .3, below))); }
  if (block(night > .001 && image.a < .999)) { c = mix(c, toDisplay(starfield(vec3f(d.x, elevation + wave * 2. + tilt, d.z))), night); }
  if (below) {
    c = c * (1. - image.a) + image.rgb; solid = image.a;
    c = mix(c, c * vec3f(.82, .84, .91) + vec3f(.042, .04, .064), smoothstep(0., .25, elevation));
    c = toDisplay(toLight(c) * (1. + night * solid * .35) + roots * (1. + night * .9) + note.c + rim * vec3f(2.5, 1.05, .78));
  }
  return Composed(vec4f(c * (1. - front.a) + front.rgb, solid * (1. - front.a) + object), depth);
}
fn rayAt(uv: vec2f) -> vec3f { return frame.rayZ.xyz + frame.rayX.xyz * (uv.x * 2. - 1.) + frame.rayY.xyz * (1. - uv.y * 2.); }
