@group(1) @binding(0) var<storage, read> embers: array<vec4f>;
struct Ember { @builtin(position) at: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) tint: vec4f }
const CORNERS = array(vec2f(-1., -1.), vec2f(1., -1.), vec2f(-1., 1.), vec2f(1., 1.));
const GOLD = vec3f(1., .50, .19); const ROSE = vec3f(1., .16, .25);
@vertex fn ember(@builtin(vertex_index) corner: u32, @builtin(instance_index) which: u32) -> Ember {
  let e = embers[which]; let P = CORNERS[corner] * .9; let t = frame.eye.w; let centre = e.xyz * GROWN + TREE;
  let power = (.75 + .25 * sin(t * (.9 + e.w) + e.w * 40.)) * cleared(centre, 1.5, 2.7); let size = GROWN * (.24 + .22 * fract(e.w * 7.));
  var at = view.vp * vec4f(centre, 1.); at.x += P.x * size / length(frame.rayX.xyz); at.y += P.y * size / length(frame.rayY.xyz);
  at.z *= at.w / max(at.w - .35, .01); return Ember(at, P, vec4f(power));
}
@fragment fn burn(i: Ember) -> @location(0) vec4f {
  let d = length(i.p); let f = max(1. - d, 0.);
  return vec4f((vec3f(1.8, 1.25, .75) * exp(-d * d * 60.) + GOLD * f * f * f * .55 + ROSE * f * f * .16) * i.tint.x * .55, 0.);
}
@vertex fn veil(@builtin(vertex_index) corner: u32) -> Ember {
  let x = array(-.93, -.75, -.5, 0., .5, .75, .93)[corner >> 1u]; let top = array(.04, .29, .5, .86, .5, .29, .04)[corner >> 1u];
  let p = vec2f(x, f32(corner & 1u) * top); let toEye = normalize(view.eye.xz - TREE.xz);
  let flat_ = TREE.xz + toEye * .9 + vec2f(toEye.y, -toEye.x) * p.x * 6.5 * GROWN;
  return Ember(view.vp * vec4f(flat_.x, p.y * 3.2 * GROWN, flat_.y, 1.), p, vec4f(0.));
}
@fragment fn mist(i: Ember) -> @location(0) vec4f {
  let p = i.p; let t = frame.eye.w; let uv = vec2f(p.x * .55, p.y * .22 - t * .006);
  let fog = textureSample(wind, tiled, uv + .08 * textureSample(wind, tiled, uv * 1.7 + t * .004).g).r;
  let wide = max(1. - p.x * p.x, 0.); let a = wide * wide * wide * (.35 + 1.1 * smoothstep(.3, .75, fog)); let body = exp(-p.y * (5. + 9. * abs(p.x))) * (1. - p.y);
  return vec4f((vec3f(1., .34, .16) * exp(-p.y * 26.) * .8 + ROSE * body * .42) * a, 0.);
}
@vertex fn mote(@builtin(vertex_index) corner: u32, @builtin(instance_index) which: u32) -> Ember {
  let n = f32(which) * 3.7 + 1.; let P = CORNERS[corner]; let t = frame.eye.w; let s = hash(n + .3); let h = fract(hash(n + 1.) + t * (.02 + s * .03));
  let c = vec3f((hash(n) - .5) * 17. + sin(t * .3 + s * 40.) * .4, h * 5.5 + .1, (hash(n + 2.) - .55) * 15.);
  let tint = mix(vec3f(.45, .5, 1.), vec3f(1., .5, .72), step(.6, fract(s * 13.))) * sin(h * 3.1416) * (.35 + .45 * sin(t * (1. + s) + s * 60.));
  var at = view.vp * vec4f(c, 1.); let size = .03 + .05 * s * s; at.x += P.x * size / length(frame.rayX.xyz); at.y += P.y * size / length(frame.rayY.xyz); return Ember(at, P, vec4f(tint, 0.));
}
@fragment fn rise(i: Ember) -> @location(0) vec4f { let h = max(1. - length(i.p), 0.); return vec4f(max(i.tint.rgb, vec3f(0.)) * (h * h + smoothstep(.65, .9, h)), 0.); }
