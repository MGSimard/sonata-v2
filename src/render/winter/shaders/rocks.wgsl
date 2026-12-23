@group(1) @binding(0) var colour: texture_2d<f32>;
@group(1) @binding(1) var bumps: texture_2d<f32>;
@group(1) @binding(2) var shade: texture_2d<f32>;
struct Rock { @builtin(position) @invariant at: vec4f, @location(0) world: vec3f, @location(1) N: vec3f, @location(2) uv: vec2f, @location(3) above: f32 }
@vertex fn rock(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) x: vec4f, @location(4) y: vec4f, @location(5) z: vec4f, @location(6) place: vec4f) -> Rock {
  let turn = mat3x3f(x.xyz, y.xyz, z.xyz); let world = turn * position + place.xyz;
  return Rock(view.vp * vec4f(world, 1.), world, turn * normal, uv, world.y - place.w);
}
fn lightOn(world: vec3f, n: vec3f) -> vec3f { return nightsky() * (.55 + .45 * n.y) + skyglow() * max(dot(n, KEY), 0.) + lanternLight(world, n); }
fn snowOn(world: vec3f, n: vec3f) -> vec3f {
  let g = vec2f(textureSample(noise, tiled, world.xz * .9 + world.y).r, textureSample(noise, tiled, world.xz * .9 + .5 + world.y).g) - .5;
  // Crumbs and hollows, fading out before they are too small to draw.
  let f = vec2f(textureSample(noise, tiled, world.xz * 3.7 + world.y * 2.).r, textureSample(noise, tiled, world.zx * 3.7 - world.y * 2.).g) - .5;
  return vec3f(.86, .90, 1.) * lightOn(world, normalize(n + vec3f(g.x, 0., g.y) * .5 + vec3f(f.x, f.x + f.y, f.y) * .55));
}
@fragment fn stone(i: Rock) -> @location(0) vec4f {
  let world = i.world; let n = normalize(i.N); let v = normalize(view.eye.xyz - world);
  // The scan's own relief, laid over the surface without stored tangents.
  let px = dpdx(world); let py = dpdy(world); let ux = dpdx(i.uv); let uy = dpdy(i.uv);
  let t = cross(py, n) * ux.x + cross(n, px) * uy.x; let b = cross(py, n) * ux.y + cross(n, px) * uy.y;
  let size = inverseSqrt(max(max(dot(t, t), dot(b, b)), 1e-20)) * handed(px, py, world) * 1.9; let bump = textureSample(bumps, tiled, i.uv).xyz * 2. - 1.;
  let m = normalize(t * size * bump.x + b * size * bump.y + n * bump.z);
  // Cold, damp granite: the desert colour of the scans stays only as a trace.
  let scan = textureSample(colour, tiled, i.uv).rgb; let dark = textureSample(shade, tiled, i.uv).r;
  let albedo = mix(dot(scan, vec3f(.3, .59, .11)) * vec3f(.88, .95, 1.08), scan, .20) * .78;
  var c = albedo * lightOn(world, m) * dark;
  c += toLight(textureSampleLevel(environment, edge, reflect(-v, m), 5.).rgb) * pow(1. - max(dot(m, v), 0.), 4.) * .10 * dark;
  // Damp faces catch the lantern.
  let d = LANTERN.xyz - world; let r2 = dot(d, d); let l = d * inverseSqrt(r2);
  c += mix(EMBER, CREAM, .3) * LANTERN.w * max(dot(m, l), 0.) / (r2 + .4) * pow(max(dot(m, normalize(l + v)), 0.), 22.) * .16 * dark;
  // Snow caught on small ledges and blown against the foot.
  let torn = textureSample(noise, tiled, world.xz * .7 + world.y * .4).r * .6 + textureSample(noise, tiled, world.zy * 2.6).g * .4;
  let ledge = smoothstep(.80, .95, m.y * .75 + torn * .42 + n.y * .12); let drift = smoothstep(.10, -.03, i.above - (torn - .5) * .42);
  c = mix(c, snowOn(world, normalize(n + vec3f(0., .5, 0.))) * mix(.8, 1., dark), max(ledge * .85, drift));
  // Where it enters the snow, the stone and the ground share one shade.
  c *= mix(1., unshaded(world.xz).z, .75 * smoothstep(.30, 0., i.above));
  return vec4f(atmosphere(toDisplay(c), world - view.eye.xyz), 1.);
}
@fragment fn cap(i: Rock) -> @location(0) vec4f {
  let n = normalize(i.N);
  // The underside of the lip sits in its own shade.
  return vec4f(atmosphere(toDisplay(snowOn(i.world, n) * mix(.35, 1., smoothstep(-.5, .25, n.y))), i.world - view.eye.xyz), 1.);
}
