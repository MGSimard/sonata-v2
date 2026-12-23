/** The moving camera sways the tree's corners. A parked picture stands still, and compose bends it instead. */
override SWAYS: bool = true;
fn swayed(at: vec4f, world: vec3f) -> vec4f {
  if (!SWAYS) { return at; }
  let way = world - frame.eye.xyz; let far = dot(TREE + vec3f(0., 6., 0.) - frame.eye.xyz, frame.ahead.xyz);
  let p = frame.eye.xyz + way * far / max(dot(way, frame.ahead.xyz), .05); let t = frame.eye.w;
  let loose = .045 * smoothstep(2.7, 9., length(p.xz - TREE.xz) + max(p.y - 3., 0.)) * (.6 + .4 * sin(t * .23 + p.x * .12)) ;
  let b = vec3f(sin(t * .7 + p.x * .5 + p.y * .3), .45 * sin(t * .9 + p.z * .7 + p.x), cos(t * .6 + p.z * .45)) * loose
    + vec3f(sin(t * 1.7 + p.x * 9. + p.y * 7.), cos(t * 1.4 + p.y * 9. - p.x * 6.), 0.) * .006 ;
  return vec4f(at.xy + vec2f(dot(b, frame.rayX.xyz) / dot(frame.rayX.xyz, frame.rayX.xyz), dot(b, frame.rayY.xyz) / dot(frame.rayY.xyz, frame.rayY.xyz)) / far * at.w, at.zw);
}

@group(1) @binding(0) var sprays: texture_2d<f32>;
@group(1) @binding(1) var barkSurface: texture_2d<f32>;
struct Leaf { place: vec4f, facing: vec4f, light: vec4f }
@group(1) @binding(2) var<storage, read> leaves: array<Leaf>;
struct Wood { @builtin(position) @invariant at: vec4f, @location(0) world: vec3f, @location(1) local: vec3f, @location(2) N: vec3f, @location(3) bark: vec3f, @location(4) open: f32, @location(5) seen: f32 }
@vertex fn wood(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) grain: vec3f, @location(3) shelter: f32) -> Wood {
  let world = position * GROWN + TREE;
  let seen = max(cleared(world, .9, 1.9), smoothstep(1.3, 1., world.y));
  var at = view.vp * vec4f(world, 1.);
  // Twigs lie over the blossom just in front of them. Depth is near over distance, so bringing them nearer is one division.
  at.z *= at.w / max(at.w - .30 * smoothstep(.06, .02, grain.z), .01);
  return Wood(swayed(at, world), world, position, normal, grain, shelter, seen);
}
struct Lit { @location(0) c: vec4f, @location(1) facts: vec4f }
fn bark(i: Wood) -> Lit {
  let octave = max(0., log2(6.2832 * i.bark.z / .85)); let whole = floor(octave);
  let turned = vec2f(i.bark.x, i.bark.y / 1.9); let tx = dpdx(turned); let ty = dpdy(turned);
  let around = vec2f(exp2(whole), 1.); let twice = vec2f(2., 1.) * around;
  let near = textureSampleGrad(barkSurface, tiled, turned * around, tx * around, ty * around);
  let finer = textureSampleGrad(barkSurface, tiled, turned * twice + vec2f(0., .37), tx * twice, ty * twice);
  let px = dpdx(i.world); let py = dpdy(i.world);
  var n = normalize(i.N);
  let blend = smoothstep(.2, .8, octave - whole); let surface = mix(near, finer, blend);
  let slopes = mix((near.xy - .5) * around, (finer.xy - .5) * twice, blend) * 63.750;
  let depth = smoothstep(.012, .16, i.bark.z); let furrow = surface.b; let crack = (1. - surface.a) * depth;
  let r1 = cross(py, n); let r2 = cross(n, px); let area = dot(px, r1); let k = sign(area) / max(abs(area), 1e-9);
  let gx = tx * k; let gy = ty * k;
  let push = (slopes.x * (r1 * gx.x + r2 * gy.x) + slopes.y * (r1 * gx.y + r2 * gy.y)) * mix(.010, .034, depth);
  n = normalize(n - push / max(1., length(push) / 1.6));
  let fromEye = i.world - view.eye.xyz; let eye = normalize(fromEye); let open = i.open;
  let skin = mix(vec3f(.060, .034, .040), vec3f(.012, .007, .014), crack) * (.45 + 1.1 * furrow) * .34 * (.12 + .88 * open * open);
  let light = normalize(vec3f(-.98, .05, .03));
  var c = skin * mix(vec3f(.06, .06, .16), vec3f(.34, .34, .72), .5 + .5 * n.y);
  let sunward = max(dot(n, normalize(light + vec3f(0., .08, 0.))), 0.);
  c += skin * vec3f(5.6, 1.75, 1.05) * sunward * sunward * 4.6;
  c += vec3f(1., .20, .13) * pow(1. - abs(dot(n, eye)), 1.7) * smoothstep(.25, .95, dot(n, light)) * 1.9 * open * (.25 + .75 * furrow) * (1. - .8 * crack);
  let low = max(i.local.y, 0.); let far = length(i.local.xz); let side = mix(.45, 1.25, smoothstep(-1.6, 1.6, dot(i.local.xz, light.xz)));
  let glow = vec3f(1., .15, .075); let rose = vec3f(1., .16, .25);
  c += skin * mix(glow, rose, smoothstep(0., .8, low)) * exp(-low * 2.8) * exp(-max(far - 1.2, 0.) * .32) * side * (2.6 + 9. * max(.25 - n.y, 0.));
  c += mix(glow * 1.5, rose, smoothstep(.05, .7, low)) * pow(1. - open, 2.5) * (.05 + .95 * crack) * .8 * exp(-low * 3.2) * side * 1.3;
  c += glow * 1.7 * exp(-low * 24.) * exp(-max(far - 1.6, 0.) * .5);
  let line = pow(1. - open, 1.6) * (.25 + .75 * crack) * 1.6 + smoothstep(.55, .95, crack) * .8;
  let dark = mix(1., .3, crack) * (.45 + 1.1 * furrow) * .34 * (.12 + .88 * open * open);
  return Lit(vec4f(atmosphere(toDisplay(c), fromEye), 1.), vec4f((line * 2.2 + .035) / 5.4, dark, 0., 1.));
}
struct Spray { @builtin(position) @invariant at: vec4f, @location(0) world: vec3f, @location(1) uv: vec2f, @location(2) @interpolate(flat) lit: vec4f, @location(3) @interpolate(flat) N: vec4f }
@vertex fn spray(@builtin(vertex_index) corner: u32, @location(0) which: u32) -> Spray {
  let leaf = leaves[which]; let place = leaf.place; let facing = leaf.facing; let light = leaf.light;
  let centre = place.xyz * GROWN + TREE; let size = place.w * GROWN * cleared(centre, 1.5, 2.7); let tile = floor(fract(facing.w * 17.3) * 4.); let q = TRIM[u32(tile) * 4u + corner];
  let toEye = normalize(view.eye.xyz - centre);
  let n = normalize(facing.xyz * select(1., -1., dot(facing.xyz, toEye) < 0.) + toEye * 1.1);
  let side = normalize(cross(n, vec3f(.02, 1., .01))); let up = cross(side, n);
  let turn = facing.w * 6.283; let p = vec2f(cos(turn) * q.x - sin(turn) * q.y, sin(turn) * q.x + cos(turn) * q.y);
  let world = centre + (side * p.x + up * p.y) * size; 
  return Spray(swayed(view.vp * vec4f(world, 1.), world), world, (q * .5 + .5 + vec2f(tile % 2., floor(tile * .5))) * .5, light, facing);
}
fn blossom(i: Spray) -> Lit {
  let s = textureSample(sprays, edge, i.uv);
  let value = s.r / max(s.a, .01); let throat = s.g / max(s.a, .01); let seed = i.N.w; let lit = i.lit; let normal = i.N.xyz;
  let fromEye = i.world - view.eye.xyz;
  let side = (.62 + .38 * (.5 + .5 * dot(normal, SUN))) * (.55 + .6 * value);
  let warm = pow(clamp(lit.x, 0., 1.), .62) * side + (seed - .5) * .12;
  var c = mix(vec3f(.260, .044, .150), vec3f(.90, .046, .140), smoothstep(.08, .40, warm));
  c = mix(c, vec3f(1.65, .200, .200), smoothstep(.36, .72, warm));
  c = mix(c, vec3f(2.3, .98, .40), smoothstep(.76, 1.02, warm));
  c += vec3f(.11, .07, .16) * lit.y * (.45 + .55 * normal.y);
  c = mix(c, c * vec3f(.95, .34, .40), throat * .75);
  let soaked = smoothstep(.3, .9, warm); let petal = mix(mix(.10, .4, soaked), 1.2, pow(value, 1.9));
  c *= petal * mix(mix(.50, 1., smoothstep(.05, .75, fract(seed * 7.31))), 1., soaked);
  let toward = max(dot(normalize(vec3f(fromEye.x, abs(fromEye.y), fromEye.z)), SUN), 0.);
  c *= 1. + .3 * pow(toward, 4.) + 1.1 * pow(toward, 50.);
  c += mix(vec3f(1., .07, .08), vec3f(1.6, .30, .14), smoothstep(.25, 1.1, lit.z)) * min(lit.z, 1.6) * .8 * petal;
  c += vec3f(1., .14, .20) * .16 * exp(-max(i.world.y - 1.5, 0.) * .62) * (.6 - .4 * normal.y) * petal;
  let sun = clamp(lit.x, 0., 1.) * side + (seed - .5) * .07;
  return Lit(vec4f(atmosphere(toDisplay(c), fromEye), 1.), vec4f(value, throat, (.50 + .85 * smoothstep(.05, .75, sun) + .25 * lit.y) / 1.6, 1.));
}
// Depth goes down first, so only what shows is shaded.
@fragment fn cutBlossom(i: Spray) -> @builtin(sample_mask) u32 {
  let s = textureSample(sprays, edge, i.uv); let sharp = fwidth(s.a);
  let alpha = clamp((s.a - .42) / max(sharp, .0001) + .5, 0., 1.);
  // Turn how much of the pixel a petal covers into that many of its four samples, a different set each time.
  let dither = screenHash(i.at.xy + frame.jitter.x * 7.1 + i.N.w * 90.);
  let kept = u32(floor(alpha * 4. + dither * .999)); let turn = u32(dither * 4.) & 3u;
  let bits = (1u << kept) - 1u; let mask = ((bits << turn) | (bits >> (4u - turn))) & 15u;
  if (mask == 0u) { discard; }
  return mask;
}
/** The wood between the eye and the piano dissolves one sample at a time, so a frame has five steps between there and gone. */
@fragment fn cutWood(i: Wood) -> @builtin(sample_mask) u32 {
  if (i.world.y < 0.) { discard; }
  let dither = screenHash(i.at.xy + frame.jitter.x * 5.3); let kept = u32(floor(clamp(i.seen, 0., 1.) * 4. + dither * .999)); let turn = u32(dither * 4.) & 3u;
  let bits = (1u << kept) - 1u; let mask = ((bits << turn) | (bits >> (4u - turn))) & 15u;
  if (mask == 0u) { discard; }
  return mask;
}
@fragment fn silentWood(i: Wood) -> @location(0) vec4f { return vec4f(packed(bark(i).c.rgb), 1.); }
@fragment fn silentBlossom(i: Spray) -> @location(0) vec4f { return vec4f(packed(blossom(i).c.rgb), 1.); }
@fragment fn litWood(i: Wood) -> Lit { let o = bark(i); return Lit(vec4f(grained(o.c.rgb, i.at.xy), 1.), o.facts); }
@fragment fn litBlossom(i: Spray) -> Lit { let o = blossom(i); return Lit(vec4f(grained(o.c.rgb, i.at.xy), 1.), o.facts); }
