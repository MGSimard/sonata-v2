const FLAME = LANTERN.xyz;
override BRASS: bool = false;
struct Lantern { @builtin(position) at: vec4f, @location(0) world: vec3f, @location(1) N: vec3f }
@vertex fn lantern(@location(0) position: vec3f, @location(1) normal: vec3f) -> Lantern { return Lantern(view.vp * vec4f(position, 1.), position, normal); }
/** Old tin under worn dark paint, and tarnished brass. */
@fragment fn metal(i: Lantern) -> @location(0) vec4f {
  let world = i.world; let n = normalize(i.N); let v = normalize(view.eye.xyz - world); let p = world - FLAME; let around = atan2(p.x, p.z);
  let worn = textureSample(noise, tiled, vec2f(around * .8, p.y * 6.)).r * .6 + textureSample(noise, tiled, vec2f(around * 3., p.y * 31.)).g * .4;
  let paint = select(mix(vec3f(.030, .032, .036), vec3f(.17, .15, .13), smoothstep(.56, .70, worn)), vec3f(.40, .22, .075) * (.5 + .7 * worn), BRASS);
  let cold = nightsky() * (.55 + .45 * n.y) + skyglow() * max(dot(n, KEY), 0.);
  // Its own flame, close by.
  let d = FLAME - world; let l = normalize(d); let near = max(dot(n, l), 0.) * .010 / (dot(d, d) + .0012) * flicker(); let warm = mix(EMBER, CREAM, .35);
  var c = paint * (cold * 1.6 + lanternLight(world, n) * .5 + warm * near * 1.5) + warm * near * pow(max(dot(n, normalize(l + v)), 0.), 30.) * select(.45, 1.1, BRASS);
  c += toLight(textureSampleLevel(environment, edge, reflect(-v, n), 3.).rgb) * select(vec3f(.06 + .5 * pow(1. - max(dot(n, v), 0.), 4.)), paint * 2., BRASS);
  return vec4f(atmosphere(toDisplay(c), world - view.eye.xyz), 1.);
}
/** Clear glass: the flame shows where the eye's line passes it. */
@fragment fn glass(i: Lantern) -> @location(0) vec4f {
  let ray = normalize(i.world - view.eye.xyz); let n = normalize(i.N); let past = i.world + ray * dot(FLAME - i.world, ray) - FLAME;
  var p = vec2f(dot(past, normalize(vec3f(ray.z, 0., -ray.x) + 1e-5)), past.y); let breath = flicker(); let sway = textureSample(noise, tiled, vec2f(frame.eye.w * .11, .3)).r - .5;
  // A flat wick's flame: round below, drawn out to a soft tip that leans with the draught.
  let up = (p.y + .012) / (.040 * breath); p.x -= sway * .010 * max(up, 0.) * max(up, 0.);
  let wide = .0092 * sqrt(max(up, 0.)) * pow(max(1. - up, 0.), .62) * 1.75; let px = fwidth(p.x) + .0008;
  let flame = smoothstep(-px, px * 1.5, wide - abs(p.x)) * step(0., up) * step(up, 1.); let heart = flame * smoothstep(0., .3, up);
  var c = mix(EMBER, CREAM, .55) * flame * 3. + CREAM * heart * 7. + mix(EMBER, CREAM, .2) * (exp(-length(p) / .012) * 1.5 + exp(-length(p) / .034) * .34) * breath;
  // The rounded sides catch the light.
  let rim = pow(1. - abs(dot(n, ray)), 3.);
  c += mix(EMBER, CREAM, .3) * rim * .55 * breath + toLight(textureSampleLevel(environment, edge, reflect(ray, n), 1.).rgb) * (.04 + .6 * rim);
  return vec4f(toDisplay(c), clamp(.05 + rim * .35 + flame, 0., 1.));
}
struct Pool { @builtin(position) at: vec4f, @location(0) world: vec3f }
@vertex fn puddle(@builtin(vertex_index) i: u32) -> Pool {
  let world = vec3f(FLAME.x + (f32(i & 1u) - .5) * .8, .0025, FLAME.z + (f32(i >> 1u) - .5) * .8);
  return Pool(view.vp * vec4f(world, 1.), world);
}
/** On the ice around it: contact at the foot, then a pool of light past the tank's own shadow. */
@fragment fn pool(i: Pool) -> @location(0) vec4f {
  let r = length(i.world.xz - FLAME.xz); let dark = exp(-max(r - .054, 0.) / .013) * .85 + exp(-max(r - .054, 0.) / .05) * .3;
  // The ice is polished, so it gleams most toward the eye.
  let v = normalize(view.eye.xyz - i.world); let l = normalize(FLAME - i.world);
  let lit = smoothstep(.066, .15, r) * FLAME.y / pow(r * r + FLAME.y * FLAME.y, 1.5) * .0021 * (.7 + 2.2 * pow(max(normalize(l + v).y, 0.), 12.));
  return vec4f(toDisplay(mix(EMBER, CREAM, .25) * lit * flicker()), min(dark, .95)) * smoothstep(.40, .25, r);
}
struct Halo { @builtin(position) at: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) seen: f32 }
/** The cold air glows softly around the flame. It is drawn over everything, or the ice would cut a line through it, so what the piano's case and the bench hide of it is worked out here. */
@vertex fn halo(@builtin(vertex_index) i: u32) -> Halo {
  let side = normalize(view.rayX.xyz); let p = vec2f(f32(i & 1u) * 2. - 1., f32(i >> 1u) * 2. - 1.) * 1.5; var seen = 0.;
  for (var k = 0; k < 9; k++) {
    let from_ = view.eye.xyz + (f32(k % 3) - 1.) * .12 * side + vec3f(0., f32(k / 3) * .12, 0.);
    seen += pastBox(from_, vec3f(-.77, .58, -2.4), vec3f(.77, .94, .19)) * pastBox(from_, BENCH_LOW, BENCH_HIGH) / 9.;
  }
  return Halo(view.vp * vec4f(FLAME + side * p.x + normalize(view.rayY.xyz) * p.y, 1.), p, seen);
}
@fragment fn mist(i: Halo) -> @location(0) vec4f {
  let r = length(i.p); let glow = .30 * exp(-r / .07) + .13 * exp(-r / .30);
  return vec4f(vec3f(1., .60, .30) * glow * smoothstep(1.5, .9, r) * (.95 + .05 * sin(frame.eye.w * 7.1) * sin(frame.eye.w * 2.9 + 1.)) * i.seen, 0.);
}
