// The spruces' own colour or normals, with no light on them. The camera looks along -z at a tree ten metres tall.
override NORMALS: bool;

struct Point { @builtin(position) at: vec4f, @location(0) world: vec3f, @location(1) normal: vec3f, @location(2) local: vec3f, @location(3) uv: vec2f }

fn placed(position: vec3f, normal: vec3f, uv: vec2f, view: u32) -> Point {
  let angle = f32(view) * .7853981633974483; let c = cos(angle); let s = sin(angle);
  let turn = mat3x3f(c, 0., -s, 0., 1., 0., s, 0., c); let world = turn * position * 10.;
  // A picture is 7 m wide and 10.5 m high.
  return Point(vec4f(world.x / 3.5, (5. - world.y) / 5.25, (19.9 - world.z) / 39.9, 1.), world, turn * normal, position, uv);
}
@vertex fn solid(@location(0) position: vec3f, @location(1) normal: vec3f, @builtin(instance_index) view: u32) -> Point { return placed(position, normal, vec2f(0.), view); }
@vertex fn needled(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @builtin(instance_index) view: u32) -> Point { return placed(position, normal, uv, view); }

fn shown(albedo: vec3f, normal: vec3f, alpha: f32) -> vec4f { return vec4f(select(sqrt(albedo), normal * .5 + .5, NORMALS), alpha); }
fn facing(p: Point, front: bool) -> vec3f { return normalize(p.normal) * select(-1., 1., front); }

fn seed_at(p: vec3f) -> f32 {
  var a = fract(p * vec3f(.1031, .1030, .0973));
  a += dot(a, a.yzx + 33.33);
  return fract((a.x + a.y) * a.z);
}
fn grain_at(p: vec3f) -> f32 {
  let cell = floor(p); let f = smoothstep(vec3f(0.), vec3f(1.), fract(p));
  let x = vec3f(1., 0., 0.); let y = x.zxy; let z = x.yzx;
  return mix(
    mix(mix(seed_at(cell), seed_at(cell + x), f.x), mix(seed_at(cell + y), seed_at(cell + x + y), f.x), f.y),
    mix(mix(seed_at(cell + z), seed_at(cell + x + z), f.x), mix(seed_at(cell + y + z), seed_at(cell + 1.), f.x), f.y), f.z);
}
fn raised(world: vec3f, normal: vec3f, relief: f32) -> vec3f {
  let across = dpdx(world); let up = dpdy(world); let bx = cross(up, normal); let by = cross(normal, across); let area = dot(across, bx);
  return normalize(abs(area) * normal - sign(area) * (bx * dpdx(relief) + by * dpdy(relief)));
}

@fragment fn bark(point: Point, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  // Irregular grey-brown plates, elongated with the grain of the trunk.
  let p = point.local * vec3f(425., 177., 425.);
  let warped = p + grain_at(p * .58) * .78 + grain_at(p * 2.5) * .26;
  let fine = grain_at(p * vec3f(3.7, 2.3, 3.7));
  let flake = grain_at(warped) + .32 * (fine - .5);
  let ridge = smoothstep(.27, .34, flake);
  let scale = floor(clamp(flake, 0., .99) * 6.) / 6.;
  let plate = mix(vec3f(.057, .035, .026), vec3f(.15, .121, .102), scale);
  let relief = .003 * (ridge * .49 + scale * .46 + fine * .25);
  return shown(mix(vec3f(.031, .021, .018), plate, ridge) * (.72 + .59 * fine), raised(point.world, facing(point, front), relief), 1.);
}

@fragment fn snow(point: Point, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  // Small, shallow undulations soften the transition from the sculpt to the baked pockets.
  let powder = grain_at(point.local * 186.); let crust = grain_at(point.local * 517.);
  let relief = .007 * powder + .0016 * crust;
  return shown(vec3f(.8, .835, .88) * (.915 + .10 * powder + .07 * crust), raised(point.world, facing(point, front), relief), 1.);
}

@group(0) @binding(0) var colours: texture_2d<f32>;
@group(0) @binding(1) var slopes: texture_2d<f32>;
@group(0) @binding(2) var shade: texture_2d<f32>;
@group(0) @binding(3) var smooth_: sampler;

@fragment fn needles(point: Point, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let uv = point.uv; let painted = textureSample(colours, smooth_, uv); let mapped = textureSample(slopes, smooth_, uv).xyz * 2. - 1.;
  let open = (textureSample(shade, smooth_, uv).r - 1.) * .65 + 1.;
  let normal = facing(point, front);
  let q0 = dpdx(point.world); let q1 = dpdy(point.world); let st0 = dpdx(uv); let st1 = dpdy(uv);
  let q1perp = cross(q1, normal); let q0perp = cross(normal, q0);
  let t = q1perp * st0.x + q0perp * st1.x; let b = q1perp * st0.y + q0perp * st1.y;
  let longest = max(dot(t, t), dot(b, b)); let size = select(inverseSqrt(longest), 0., longest == 0.) * select(-1., 1., front) * .78;
  let bent = normalize(t * size * mapped.x + b * size * mapped.y + normal * mapped.z);
  // The card turns this into how many of a pixel's samples the needles cover.
  let alpha = smoothstep(.36, .36 + fwidth(painted.a), painted.a);
  if (alpha == 0.) { discard; }
  // At a distance the tiny brown stems and needles blend into the same mip. Keep the green of the living tips in this mixture.
  let brown = 1. - smoothstep(.11, .38, painted.g); let growth = smoothstep(.014, .088, painted.g);
  let fir = mix(vec3f(.012, .041, .038), vec3f(.065, .15, .117), growth);
  return shown(mix(painted.rgb, fir, .84 * brown) * open, bent, alpha);
}
