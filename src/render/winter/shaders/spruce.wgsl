@group(1) @binding(0) var colour: texture_2d<f32>;
@group(1) @binding(1) var slopes: texture_2d<f32>;
@group(1) @binding(2) var shade: texture_2d<f32>;
/** 1 for the finest model, which gives way to the middle one between these many tree heights from the eye. */
override NEAR: bool = true;
/** Whether some of its pixels may be left open, for the other model or the view of the piano. */
override LOOSE: bool = true;
struct Spruce {
  @builtin(position) @invariant at: vec4f, @location(0) world: vec3f, @location(1) N: vec3f, @location(2) local: vec3f, @location(3) uv: vec2f, @location(4) @interpolate(flat) fade: f32,
}
@vertex fn spruce(@location(0) position: vec3f, @location(1) normal: vec4f, @location(2) uv: vec2f, @location(3) stand: vec4f, @location(4) size: vec4f) -> Spruce {
  let s = sin(stand.w); let c = cos(stand.w); let turn = mat3x3f(c, 0., -s, 0., 1., 0., s, 0., c); let world = stand.xyz + turn * (position * size.xyx);
  return Spruce(view.vp * vec4f(world, 1.), world, turn * (normal.xyz / size.xyx), position, uv, smoothstep(3.5, 4., distance(view.eye.xyz, stand.xyz) / size.y));
}
fn hidden(i: Spruce) -> bool { let mask = dither(i.at.xy); return (mask < i.fade) == NEAR || mask >= corridor(i.world); }

fn seedAt(p: vec3f) -> f32 { var a = fract(p * vec3f(.1031, .1030, .0973)); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
fn grainAt(p: vec3f) -> f32 {
  let cell = floor(p); let f = smoothstep(vec3f(0.), vec3f(1.), fract(p)); let x = vec3f(1., 0., 0.); let y = x.zxy; let z = x.yzx;
  return mix(mix(mix(seedAt(cell), seedAt(cell + x), f.x), mix(seedAt(cell + y), seedAt(cell + x + y), f.x), f.y),
    mix(mix(seedAt(cell + z), seedAt(cell + x + z), f.x), mix(seedAt(cell + y + z), seedAt(cell + 1.), f.x), f.y), f.z);
}
/** Bends a normal by a height in metres. */
fn raised(world: vec3f, n: vec3f, height: f32) -> vec3f {
  let px = dpdx(world); let py = dpdy(world); let bx = cross(py, n); let by = cross(n, px); let area = dot(px, bx);
  return normalize(abs(area) * n - sign(area) * (bx * dpdx(height) + by * dpdy(height)));
}
fn openAir(local: vec3f) -> f32 { return smoothstep(.10, .85, length(local.xz) / max(.015, (.98 - local.y) * .31)); }
@fragment fn bark(i: Spruce, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let n = normalize(i.N) * select(-1., 1., front);
  // Irregular grey-brown plates, elongated with the grain of the trunk.
  let p = i.local * vec3f(425., 177., 425.); let warped = p + grainAt(p * .58) * .78 + grainAt(p * 2.5) * .26; let fine = grainAt(p * vec3f(3.7, 2.3, 3.7));
  let flake = grainAt(warped) + .32 * (fine - .5); let ridge = smoothstep(.27, .34, flake); let scale = floor(clamp(flake, 0., .99) * 6.) / 6.;
  let c = mix(vec3f(.031, .021, .018), mix(vec3f(.057, .035, .026), vec3f(.15, .121, .102), scale), ridge) * (.72 + .59 * fine);
  let m = raised(i.world, n, .003 * (ridge * .49 + scale * .46 + fine * .25));
  return vec4f(forestLight(i.world, m, c, openAir(i.local)), 1.);
}
@fragment fn settled(i: Spruce, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let n = normalize(i.N) * select(-1., 1., front);
  // Small, shallow undulations soften the step from the sculpted snow to the painted pockets.
  let powder = grainAt(i.local * 186.); let crust = grainAt(i.local * 517.); let m = raised(i.world, n, .007 * powder + .0016 * crust);
  return vec4f(forestLight(i.world, m, vec3f(.8, .835, .88) * (.915 + .10 * powder + .07 * crust), openAir(i.local)), 1.);
}
const CUT = .36;
@fragment fn needles(i: Spruce, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let leaf = textureSample(colour, tiled, i.uv); let alpha = smoothstep(CUT, CUT + fwidth(leaf.a), leaf.a);
  let px = dpdx(i.world); let py = dpdy(i.world); let ux = dpdx(i.uv); let uy = dpdy(i.uv); let plain = normalize(i.N);
  let t = cross(py, plain) * ux.x + cross(plain, px) * uy.x; let b = cross(py, plain) * ux.y + cross(plain, px) * uy.y;
  let lean = (textureSample(slopes, tiled, i.uv).xyz * 2. - 1.) * vec3f(.78, .78, 1.); let scale = inverseSqrt(max(max(dot(t, t), dot(b, b)), 1e-20)) * handed(px, py, i.world);
  let n = normalize((t * lean.x + b * lean.y) * scale + plain * select(-1., 1., front) * lean.z); let hollow = (textureSample(shade, tiled, i.uv).r - 1.) * .65 + 1.;
  // At a distance the tiny brown stems and needles blend into the same mip. Keep the green of the living tips in this mixture.
  let fir = mix(vec3f(.012, .041, .038), vec3f(.065, .15, .117), smoothstep(.014, .088, leaf.g)); let base = mix(leaf.rgb, fir, .84 * (1. - smoothstep(.11, .38, leaf.g)));
  return vec4f(forestLight(i.world, n, base * hollow, openAir(i.local)), alpha);
}
// Depth goes down first, so only what shows is shaded.
@fragment fn cutNeedles(i: Spruce) -> @builtin(sample_mask) u32 {
  let a = textureSample(colour, tiled, i.uv).a; let mask = coverage(smoothstep(CUT, CUT + fwidth(a), a), i.at.xy);
  if (mask == 0u || (LOOSE && hidden(i))) { discard; }
  return mask;
}
@fragment fn outline(i: Spruce) { if (hidden(i)) { discard; } }
/** Only what a tree hides from the moon. */
@fragment fn outlineNeedles(i: Spruce) { let a = textureSample(colour, tiled, i.uv).a; if (a < CUT || hidden(i)) { discard; } }
