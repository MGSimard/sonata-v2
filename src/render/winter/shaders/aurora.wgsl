// Every band is a sheet that hangs along the earth's magnetic field, in kilometres. Together they are drawn onto one round map of the sky.
struct Curtains { state: vec4f, pulses: array<vec4f, 5> } // time, how far it has opened, how far it has broken into folds; each wave's age, place and strength
@group(1) @binding(0) var<uniform> curtains: Curtains;
const ROWS = 23u;
const COLUMNS = 3200.;
/** Kilometres right of the valley's line, brightness, how far it wanders, when it appears. */
const BANDS = array(vec4f(-18., 1., 1., 0.), vec4f(-118., .72, .8, .25), vec4f(88., .62, .9, .4), vec4f(205., .42, .8, .55), vec4f(-245., .36, .7, .6));
const SEEDS = array(1.7, 5.1, 9.4, 13.8, 21.3);
fn single(n: f32) -> f32 { return fract(sin(n * 127.1) * 43758.5453); }
fn waver(x: f32) -> f32 { let i = floor(x); let f = x - i; return mix(single(i), single(i + 1.), f * f * (3. - 2. * f)); }
fn swing(x: f32) -> f32 { return waver(x) * 2. - 1.; }
/** The band's line over the ground: x down the valley, y to the right. Large folds lean over themselves, as real ones do. */
fn line(u: f32, band: vec4f, seed: f32) -> vec2f {
  let t = curtains.state.x; let active_ = curtains.state.z; let w = band.z; var p = vec2f(u, band.x);
  p.y += w * (30. * swing(u / 190. + seed - t * .006) + 24. * swing(u / 420. + seed * 3.));
  // A river seen from its bank: each bend is as wide in the picture as the one before it.
  let far = sqrt(u * u + 90. * 90.);
  p.y += w * far * .20 * sin(4. * log(far / 100.) + seed * 4.1 + .15 * t * .1) * (.45 + .55 * active_);
  let a = u / 25. + 1.6 * swing(u / 110. + seed * 2.) + seed - t * .05;
  p += vec2f(.45 * sin(2. * a) * active_, sin(a)) * w * (4. + 11. * active_) * (.55 + .45 * swing(u / 150. + seed * 5. - t * .012));
  let b = u / 9. + 2. * swing(u / 40. + seed * 7.) + t * .16;
  return p + vec2f(.55 * sin(2. * b), sin(b)) * active_ * 5.5 * smoothstep(-.5, .9, swing(u / 60. + seed * 9. + t * .02));
}
struct Sheet {
  @builtin(position) at: vec4f, @location(0) P: vec3f, @location(1) N: vec2f,
  @location(2) shape: vec4f, // along the band, above its hem, how sharply it turns, what the waves add
  @location(3) @interpolate(flat) which: u32,
}
@vertex fn hang(@builtin(vertex_index) index: u32, @builtin(instance_index) which: u32) -> Sheet {
  let band = BANDS[which]; let seed = SEEDS[which]; let k = f32(index / ROWS) / COLUMNS * 2. - 1.; let high = f32(index % ROWS) / f32(ROWS - 1u);
  let u = select(-800. * pow(max(-k, 0.), 1.7), 1250. * pow(max(k, 0.), 1.7), k > 0.);
  var p = line(u, band, seed); let q = line(u + .25, band, seed) - p; let r = line(u - .25, band, seed) - p;
  let bend = abs(q.x * r.y - q.y * r.x) / max(pow(length(q), 3.), 1e-4);
  // The field leans a little, so the rays meet just behind the zenith.
  let above = 270. * high * high; p.x -= above * .10;
  let right = vec2f(-VALLEY.y, VALLEY.x); let ground = VALLEY * p.x + right * p.y; let run = normalize(VALLEY * q.x + right * q.y + 1e-6);
  var o: Sheet; o.which = which; o.N = vec2f(-run.y, run.x);
  // The hem dips where the light is strongest. The earth curves away below it.
  o.P = vec3f(ground.x, 98. + 5. * swing(u / 45. + seed) + above - dot(ground, ground) / 12742., ground.y);
  // Each wave comes out of the valley's far end and runs overhead. Low notes favour the bands on the left, high ones those on the right.
  var lift = 0.;
  for (var i = 0; i < 5; i++) {
    let pulse = curtains.pulses[i]; let at = 1000. * exp(-.95 * pulse.x) - 90.; let off = (u - at) / (30. + .42 * abs(at)); let beside = (band.x - mix(-170., 170., pulse.y)) / 170.;
    lift += pulse.z * exp(-off * off) * (.35 + .65 * exp(-beside * beside)) * smoothstep(0., .9, pulse.x) * smoothstep(5., 3., pulse.x);
  }
  o.shape = vec4f(u, above, bend, lift);
  let d = normalize(o.P); let at = d.xz / max(1. + d.y, .2) / AURORA_EDGE; o.at = vec4f(at.x, -at.y, 0., 1.);
  return o;
}
// Oxygen's green and its slow red above it, nitrogen's pink along the hem and violet in the tallest rays.
const GREEN = vec3f(.10, 1., .40);
const RED = vec3f(1., .07, .17);
const PINK = vec3f(1., .22, .58);
const VIOLET = vec3f(.36, .18, 1.);
@fragment fn shine(i: Sheet) -> @location(0) vec4f {
  let band = BANDS[i.which]; let t = curtains.state.x; let open = curtains.state.y; let active_ = curtains.state.z;
  let along = i.shape.x; let above = i.shape.y; let lift = i.shape.w; let s = along + SEEDS[i.which] * 100.; let d = normalize(i.P);
  // Bright patches travel along the band, and fine rays drift through them.
  let patch_ = mix(.75, .12 + 1.5 * pow(waver(s / 38. - t * .09), 1.6), .35 + .65 * active_) * (.55 + .9 * waver(s / 170. + t * .02));
  // Rays too fine for this distance melt together. Where the sheet doubles back, its normal passes through zero.
  let facing = abs(dot(i.N / max(length(i.N), 1e-4), d.xz)); let width = length(i.P) * .0012 / max(facing, .1);
  let fine = mix(waver(s * .95 - t * .55) * .6 + waver(s * 2.3 + t * .8) * .4, .5, smoothstep(.35, 1.1, width));
  let broad = mix(waver(s * .27 - t * .22), .5, smoothstep(1.2, 4., width));
  let ray = mix(1., .40 + 2. * pow(fine * .5 + broad * .5, 2.), .2 + .7 * active_); let energy = patch_ * ray * (1. + 1.2 * lift) + .18 * lift * ray;
  // How high each ray still glows. The red lasts almost two minutes, so it smears and shows no rays.
  let reach = 10. + 20. * broad * (.3 + .7 * active_) + 9. * patch_; let hem = smoothstep(0., mix(11., 5., active_), above);
  let green = hem * exp(-above / reach); let violet = smoothstep(18., 85., above) * exp(-above / (reach * 2.2)) * active_;
  let red = smoothstep(45., 150., above) * exp(-max(above - 120., 0.) / 70.) * (.3 + .7 * active_);
  let pink = smoothstep(0., 2.5, above) * exp(-above * above / 60.) * active_ * active_ * smoothstep(.45, 1.5, energy);
  var c = GREEN * green * energy + VIOLET * violet * energy * .15 + RED * red * .048 * (.4 + patch_) + PINK * pink * energy * 1.1;
  // A sheet seen along its length holds more light in the way, which draws the bright edge of every fold. It is under a kilometre thick,
  // so a tight fold glows softly and only a broad one shines.
  c *= .34 / sqrt(facing * facing + clamp(2. * (.7 + length(i.P) * .0015) * i.shape.z, .012, .5));
  // It enters from the valley's far end, and dims through the thick air near the horizon.
  let front = smoothstep(0., .35, open * 1.5 - band.w - (1. - smoothstep(-300., 900., along)) * .45); let air = exp(-.11 / max(d.y, .012)) * smoothstep(0., .05, d.y);
  c *= front * air * band.y * mix(vec3f(1.), vec3f(1.15, .9, .72), exp(-d.y * 9.)) * smoothstep(270., 200., above) * smoothstep(-780., -560., along);
  // One bad point would spread into a black square through the map's smaller copies.
  return select(vec4f(0.), vec4f(max(c, vec3f(0.)), 0.), dot(c, c) < 1e6);
}
