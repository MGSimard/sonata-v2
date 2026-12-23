@group(1) @binding(0) var frontDepth: texture_2d<f32>;
@group(1) @binding(1) var waterDepth: texture_2d<f32>;
override MANY: f32 = 1100.;
struct Petal { @builtin(position) at: vec4f, @location(0) P: vec2f, @location(1) world: vec3f, @location(2) @interpolate(flat) tint: vec3f, @location(3) @interpolate(flat) soft: vec3f }
const CORNERS = array(vec2f(-1., -1.), vec2f(1., -1.), vec2f(-1., 1.), vec2f(1., 1.));
fn wrap(a: vec3f, b: vec3f) -> vec3f { return a - b * floor(a / b); }
@vertex fn petal(@builtin(vertex_index) corner: u32, @builtin(instance_index) which: u32) -> Petal {
  var o: Petal; o.at = vec4f(2., 2., 2., 1.); let n = f32(which >> 1u); let flipped = f32(which & 1u); let time = frame.eye.w;
  let a = vec4f(hash(n + .37), hash(n * 1.31 + 7.1), hash(n * .77 + 19.4), n / MANY); let camera = vec3f(frame.eye.x, frame.eye.y * (1. - 2. * flipped), frame.eye.z);
  let s = a.w * 977. + a.x * 31.; var show = 1.; var flat_ = 0.; var size = mix(.036, .072, hash(s + 1.)); let wind_ = vec3f(.34, 0., .50); var at: vec3f;
  let sway = vec3f(sin(time * .9 + s * 3.), .35 * sin(time * 1.7 + s * 5.), cos(time * .7 + s * 4.)) * mix(.12, .34, a.y);
  if (a.w < .62) {
    // From the crown to the water, where a petal floats for a while.
    let life = mix(15., 25., hash(s + 2.)); let age = fract(time / life + hash(s + 3.)) * life;
    let angle = a.x * 6.2832; let reach = sqrt(a.y) * 6.6 * GROWN; let speed = mix(.42, .72, hash(s + 4.));
    let height = mix(2.9, 6.4 - reach * .35 / GROWN, a.z) * GROWN; let landed = height / speed; let air = min(age, landed); let afloat = max(age - landed, 0.);
    at = vec3f(TREE.x, height - air * speed, TREE.z) + vec3f(cos(angle) * reach, 0., sin(angle) * reach) + wind_ * air * mix(.5, 1.5, hash(s + 5.)) + wind_ * .12 * afloat;
    flat_ = smoothstep(0., .5, afloat); at += sway * smoothstep(0., 1.5, air) * (1. - flat_); at.y = max(at.y, .012);
    show = smoothstep(0., .7, age) * (1. - smoothstep(life - 2.5, life, age));
  } else if (a.w < .92) {
    // A fine drift across the whole distance.
    let box = vec3f(44., 9., 44.);
    at = wrap(a.xyz * box + wind_ * time * mix(.6, 1.3, hash(s + 5.)) - vec3f(0., time * mix(.25, .5, hash(s + 6.)), 0.), box) - vec3f(22., 0., 30.);
    show = smoothstep(0., .6, at.y) * smoothstep(9., 7.5, at.y) * smoothstep(22., 18., abs(at.x)) * smoothstep(22., 18., abs(at.z + 8.)); at += sway; size *= 1.15;
  } else {
    // Close to the eye. The mirror does not need them.
    if (flipped > 0.) { return o; }
    let box = vec3f(4.6, 3.4, 4.6); at = a.xyz * box + wind_ * time * .8 - vec3f(0., time * .34, 0.) + sway * .6; at = camera + wrap(at - camera, box) - box * .5;
    if (at.y < .05) { return o; }
    let off = abs(at - camera) / box * 2.; show = smoothstep(1., .8, max(off.x, max(off.y, off.z))) * smoothstep(.35, .6, distance(at, camera)); size = mix(.026, .046, hash(s + 1.));
  }
  if (show <= 0.) { return o; }
  // Tumble in three dimensions, and lie flat once on the water.
  let q = time * mix(.7, 1.9, hash(s + 7.)) + s; let r = time * mix(.4, 1.1, hash(s + 8.)) + s * 2.;
  var u = vec3f(cos(q), sin(q) * cos(r), sin(q) * sin(r)); var v = normalize(cross(u, vec3f(sin(r), .4, cos(r))));
  u = normalize(mix(u, vec3f(cos(s), 0., sin(s)), flat_)); v = normalize(mix(v, vec3f(-sin(s), 0., cos(s)), flat_)); let far = distance(at, camera);
  // Out of focus when close. Never smaller than a pixel: dim instead.
  let blur = clamp(.020 * (1.15 / max(far, .3) - .42), 0., .05) * far; let least = far * .0013; let drawn = max(size, least);
  o.soft = vec3f(blur / drawn, show * min(1., .35 + size / least * .65) / (1. + 1.6 * blur / drawn), flipped);
  o.P = CORNERS[corner] * (1. + o.soft.x * 1.2); o.world = at + (u * o.P.x + v * o.P.y) * drawn;
  let through = pow(max(dot(normalize(at - vec3f(camera.x, abs(camera.y), camera.z)), SUN), 0.), 6.);
  let lit = .45 + .55 * abs(dot(cross(u, v), normalize(vec3f(-.8, .5, -.4))));
  o.tint = mix(vec3f(.50, .045, .15), vec3f(1., .24, .36), lit * mix(.55, 1., hash(s + 9.))) * (1. + .9 * through) + vec3f(.9, .34, .12) * exp(-length(at - TREE) * .55 / GROWN);
  o.at = frame.viewProj * vec4f(o.world.x, o.world.y * (1. - 2. * flipped), o.world.z, 1.); return o;
}
@fragment fn drift(i: Petal) -> @location(0) vec4f {
  let pixel = vec2i(i.at.xy); let front = textureLoad(frontDepth, pixel, 0).r; let P = i.P;
  let shape = length(vec2f(P.x * (1.55 - .5 * P.y), P.y)) + .34 * smoothstep(.2, 0., abs(P.x)) * smoothstep(.45, .95, P.y); let soft = max(fwidth(shape), i.soft.x);
  if (i.soft.z < .5) { if (front > i.at.z) { discard; } }
  else if (front > 0. || textureLoad(waterDepth, vec2i(i.at.xy * vec2f(textureDimensions(waterDepth)) * frame.size.zw), 0).r > i.at.z) { discard; }
  let a = (1. - smoothstep(.86 - soft, .86 + soft * .6, shape)) * i.soft.y; if (a < .004) { discard; }
  let seen = vec3f(i.world.x, i.world.y * (1. - 2. * i.soft.z), i.world.z) - frame.eye.xyz;
  var c = atmosphere(toDisplay(i.tint * (.72 + .34 * P.y + .12 * abs(P.x))), seen);
  // The finish has been: the same shoulder here.
  c = min(c, vec3f(.78)) + .22 * (1. - exp(-max(c - .78, vec3f(0.)) / .22));
  return vec4f(toDisplay(c) * a, a * select(.9, 1., i.soft.z > .5));
}
