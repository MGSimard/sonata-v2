@group(1) @binding(0) var relief: texture_2d<f32>;
@group(1) @binding(1) var layers: texture_2d<f32>;
@group(1) @binding(2) var mirror: texture_2d<f32>;
struct Ground { @builtin(position) @invariant at: vec4f, @location(0) world: vec3f, @location(1) N: vec3f }
@vertex fn ground(@location(0) position: vec3f, @location(1) normal: vec3f) -> Ground { return Ground(view.vp * vec4f(position, 1.), position, normal); }

/** Metres from the ice's edge: negative on the ice, positive on the snow. */
fn shore(p: vec2f) -> f32 {
  let a = atan2(p.y, p.x); let ring = length(p) - 5.35 - .34 * sin(3. * a + 1.) - .2 * sin(5. * a + 2.) - .1 * sin(9. * a);
  let down = dot(p, VALLEY); let right = p.y * VALLEY.x - p.x * VALLEY.y;
  var run = abs(right + 4.2 * sin(down * .11) * smoothstep(3., 14., down)) - 1.25 - .03 * down - .3 * sin(down * .37); run = max(max(run, down - 88.), 2. - down);
  let h = max(1.8 - abs(ring - run), 0.) / 1.8;
  return min(ring, run) - h * h * .45;
}
fn noisy(p: vec2f) -> vec4f { return textureSample(noise, tiled, p); }
/** The drawn edge of the snow: broken into lobes and crumbs, which reach 1.1 metres to either side. */
fn edgeOf(p: vec2f) -> f32 { return shore(p) + crumbs(p); }
fn crumbs(p: vec2f) -> f32 { return (noisy(p * .11).r - .5) * 1.5 + (noisy(p * .42 + .2).g - .5) * .55 + (noisy(p * 1.9).r - .5) * .10; }

const ICE_TILE = 8.;
/** `sky` is the cold light that reaches the ice, `drift` how much extra snow has blown over it, `lit` how much lamplight gets past whatever stands around. */
fn iceSurface(at: vec2f, p: vec3f, v: vec3f, sky: vec3f, drift: f32, lit: f32) -> vec3f {
  // Turned, so the tile's rows line up with nothing in the scene, and moved, so bare plates lie where the piano's reflection falls.
  let turn = mat2x2f(.883, .469, -.469, .883); let uv = turn * p.xz / ICE_TILE + vec2f(.625, .475); let reliefs = textureSample(relief, sharp, uv).xyz;
  let tilt = (reliefs.xy * 2. - 1.) * turn; let layer = textureSample(layers, sharp, uv).rgb;
  // Breaks open wide in places and nearly heal in others.
  let healed = smoothstep(.30, .70, textureSampleBias(layers, tiled, uv * .31 + .6, 5.).g + noisy(p.xz * .07).g * .7);
  let crack = layer.r * mix(1., .25, healed); let frost = clamp(layer.g * (.75 + .5 * drift) + smoothstep(.45, .8, drift + (reliefs.z - .4) * .8) * .55, 0., 1.);
  // Thick ice: each break runs down into it, and older ones lie deeper still, sliding past as the eye moves.
  let across = sqrt(max(1. - v.y * v.y, 0.)) / 1.31; let down = turn * (-normalize(v.xz + 1e-5) * across / sqrt(1. - across * across)) / ICE_TILE;
  var walls = 0.;
  for (var k = 1; k <= 4; k++) { walls += textureSample(layers, sharp, uv + down * f32(k) * .022).r * (1. - f32(k) * .2); }
  let deep = textureSample(layers, sharp, uv * .77 + .37 + down * .20).b;

  let n = normalize(vec3f(tilt.x, 1., tilt.y)); let warm = lanternLight(p, n) * lit;
  // Light spreads inside the ice, so shadows are fainter there.
  let soft = lanternLight(p + vec3f(0., .35, 0.), vec3f(0., 1., 0.)) * mix(1., lit, .7); let light = sky * (.6 + .4 * n.y) + warm;
  // A dry film of rime greys the dark body, and lamplight soaks into it.
  let rime = .5 + .9 * noisy(p.xz * .31).r * noisy(p.xz * 2.3).g;
  let body = vec3f(.030, .040, .058) * (sky * 1.7 + soft * .7) * rime + soft * soft.r * vec3f(.010, .008, .006);
  let inside = (sky * 1.2 + soft * .35) * (vec3f(.10, .15, .21) * walls * .55 + vec3f(.11, .16, .21) * deep);

  // Dry ice scatters what it mirrors. Frost kills the reflection and every plate leans its own way.
  let rough = clamp(.34 + .5 * frost + .3 * crack, 0., 1.); var fresnel = .035 + .50 * pow(1. - clamp(dot(n, v), 0., 1.), 4.);
  var mirrored = toLight(textureSampleLevel(environment, edge, reflect(-v, n), 3.).rgb); var open = 1.;
  if (MIRRORS) {
    let side = normalize(vec3f(v.z, 0., -v.x) + 1e-5); let from_ = at * frame.size.zw + clamp(vec2f(dot(n, side) * .16, (n.x * v.x + n.z * v.z) * .22), vec2f(-.05), vec2f(.05));
    var sum = vec3f(0.); var total = 0.; var covered = 0.;
    for (var k = -2; k <= 4; k++) {
      let w = exp(-f32(k * k) * .12); let seen = textureSampleLevel(mirror, edge, from_ + vec2f(0., f32(k) * (.004 + .016 * rough)), 4. * rough);
      sum += w * toLight(seen.rgb); covered += w * seen.a; total += w;
    }
    // The mirror lies level with the piano, so ice further up the valley reflects the open sky instead.
    let level = smoothstep(.15, .7, p.y); mirrored = mix(sum / total, mirrored, level); open = mix(1. - clamp(covered / total, 0., 1.), 1., level);
  }
  // Lantern light catches on ridges, crack lips and frost grains.
  let tight = mix(260., 24., rough); let d = LANTERN.xyz - p; let r2 = dot(d, d); let l = d * inverseSqrt(r2);
  let glitter = LANTERN.w * max(dot(n, l), 0.) / (r2 + .4) * pow(max(dot(n, normalize(l + v)), 0.), tight) * (tight + 2.) * .125
    * lit * mix(EMBER, CREAM, .3) * (.05 + fresnel * .45) * (.35 + crack * 2.6 + frost * .3);

  // A bright aurora shows in the ice even from above, where the plain night would not.
  let awake = night.state.z; fresnel += awake * open * (.13 + .55 * fresnel);
  // Its fine roughness draws the curtains down into tall streaks, reaching far above what a flat mirror would show.
  if (awake > 0.) {
    let r = reflect(-v, normalize(vec3f(tilt.x * .35, 1., tilt.y * .35))); var streaks = vec3f(0.);
    for (var k = 1; k <= 6; k++) { streaks += aurora(normalize(vec3f(r.x, max(r.y, 0.) + .085 * f32(k), r.z)), 2.5) * (1.1 - .13 * f32(k)); }
    streaks /= 3.9;
    // Only the bright curtains carry, so the ice stays dark between them.
    mirrored += streaks * vec3f(.6, 1.1, .7) * smoothstep(.05, .34, streaks.g) * 1.6;
  }
  var c = body + inside + mirrored * fresnel * (1. - .88 * frost) * (1. - .6 * crack) + glitter;
  c = mix(c, vec3f(.50, .60, .72) * (sky * .55 + warm * .85), crack * .60);
  return mix(c, vec3f(.80, .86, .98) * light, frost * .78);
}

override MIRRORS: bool = true;
/** Which part to draw: 0 all of it, 1 only what a parked picture can keep, 2 the ice with its shore, which mirrors what moves. */
override PART: u32 = 0u;
@fragment fn snowfield(i: Ground) -> @location(0) vec4f {
  let world = i.world; let n = normalize(i.N); let v = normalize(view.eye.xyz - world);
  let cell = world.xz * 24.; let px = fwidth(cell.x) + fwidth(cell.y);
  var off = shore(world.xz); if (off < 2.2 + fwidth(off)) { off += crumbs(world.xz); }
  let px2 = fwidth(off); let covered = smoothstep(-.012 - px2, .012 + px2, off);
  // A metre of snow stays with the ice, so the soft edge of the shore is all in the live part. That part reaches a little under the kept one.
  if (PART == 1u && (off < 1. || covered < 1.)) { return vec4f(0., 0., 0., 2.); }
  if (PART == 2u && off >= 1. + 2. * px2 && covered >= 1.) { discard; }
  let open = unshaded(world.xz); var snow = vec3f(0.);
  if (covered > 0.) {
    // The wind leaves fine ripples in the snow.
    let g = vec2f(noisy(world.xz * .35).r, noisy(world.xz * .35 + .5).g) - .5; var ns = normalize(n + vec3f(g.x, 0., g.y) * .3);
    // The crust ends in a rounded lip a few centimetres high.
    if (abs(off) < .5) {
      let lip = .09 / .14 * exp(-max(off, 0.) / .14); let out_ = vec2f(edgeOf(world.xz + vec2f(.03, 0.)), edgeOf(world.xz + vec2f(0., .03))) - off;
      ns = normalize(ns - vec3f(out_.x, 0., out_.y) / .03 * lip);
    }
    let light = nightsky() * (.55 + .45 * ns.y) * open.z + skyglow() * max(dot(ns, KEY), 0.) * open.y + lanternLight(world, ns) * open.x;
    snow = vec3f(.86, .90, 1.) * light;
    // Tiny sharp glints that come and go as the eye moves.
    let id = floor(cell);
    if (hashed(id) >= .982 && hashed(id + floor(dot(v, vec3f(13., 7., 11.)) * 1.5)) >= .6) {
      let at = vec2f(hashed(id + 3.1), hashed(id + 7.3)) * .8 + .1; let glint = (1. - smoothstep(0., max(.07, px * .6), length(fract(cell) - at))) * min(1., .5 / px);
      snow += glint * (skyglow() * 2.2 * open.y + lanternLight(world, vec3f(0., 1., 0.)) * 3. * open.x);
    }
  }
  var c = snow;
  if (covered < 1.) {
    let sky = nightsky() * open.z + skyglow() * KEY.y * open.y;
    // Snow has blown onto the ice near its shore, and the bank shades it.
    let drift = smoothstep(-2.6, -.1, off) * .75 * noisy(world.xz * .23 + .6).g * 1.5;
    c = mix(iceSurface(i.at.xy, world, v, sky, drift, open.x) * (1. - .45 * exp(min(off, 0.) / .07)), snow, covered);
  }
  return vec4f(atmosphere(toDisplay(c), world - view.eye.xyz), 1.);
}
