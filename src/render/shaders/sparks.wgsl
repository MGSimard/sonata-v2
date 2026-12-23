struct Point { from_: vec4f, way: vec4f, tint: vec4f, kind: vec4f, move_: vec4f }
@group(1) @binding(0) var<storage, read> points: array<Point>;
struct Spark { @builtin(position) at: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) tint: vec4f, @location(2) @interpolate(flat) kind: vec2f }
const CORNERS = array(vec2f(-1., -1.), vec2f(1., -1.), vec2f(-1., 1.), vec2f(1., 1.));
@vertex fn spark(@builtin(vertex_index) corner: u32, @builtin(instance_index) which: u32) -> Spark {
  let i = points[which]; let P = CORNERS[corner]; let kind = i.kind; let move_ = i.move_;
  var o: Spark; o.at = vec4f(2., 2., 2., 1.); o.p = P; o.kind = vec2f(kind.x, 0.); o.tint = vec4f(i.tint.rgb, kind.w); var W = i.from_.xyz; let size = i.tint.w;
  if (i.way.w > 0.) {
    let age = frame.eye.w - i.from_.w; let x = age / i.way.w; if (x < 0. || x >= 1.) { return o; }
    let own = kind.y * 131. + kind.z * 17.; let reach = length(i.way.xyz); let s = kind.y * (1. - exp(-age * move_.z));
    let up = i.way.xyz / max(reach, .0001); let side = normalize(cross(vec3f(hash(kind.z), hash(kind.z + 1.), hash(kind.z + 2.)) - .5, up)); let over = cross(up, side);
    let spin = select(-1., 1., hash(kind.z + 3.) > .5); let angle = hash(kind.z + 4.) * 6.283 + spin * (s * move_.y * 6.283 + age * .35); let r = move_.x * reach * (.10 + s) * .6 * (1. + .25 * sin(s * 9. + kind.z));
    let loose = normalize(vec3f(hash(own), hash(own + 1.), hash(own + 2.)) * 2. - 1. + .001) * 1.15 * pow(hash(own + 7.), .6);
    W += up * s * reach + side * (cos(angle) * r + (hash(kind.z + 5.) - .5) * s * s * reach * .6) + over * sin(angle) * r;
    W += loose * (reach * (.035 + .17 * s * hash(own + 3.)) + age * .05);
    W.y += move_.w * age * (.5 + hash(own + 4.)) + min(move_.w, 0.) * age * age * .8;
    W.x += .34 * .22 * age * hash(own + 5.); W.z += .50 * .22 * age * hash(own + 5.);
    if (W.y < .01) { return o; }
    o.tint.a *= smoothstep(0., .10, age) * (1. - smoothstep(.45, 1., x)) * (.72 + .28 * sin(age * (3. + 5. * hash(own + 6.)) + own));
    o.kind.y = own + age * select(0., 1.4, kind.x > .5 && kind.x < 1.5);
  }
  var at = view.vp * vec4f(W, 1.); let least = at.w * .00078; var off = P * size;
  o.tint.a *= smoothstep(.4, 1.6, at.w); if (o.tint.a <= .002) { return o; }
  if (kind.x < .5) { off = P * max(size, least) * 2.2; o.tint.a *= min(1., .3 + size / least); }
  else if (kind.x < 1.5) { let flip = cos(o.kind.y * 1.7); let q = vec2f(P.x * (.3 + .7 * abs(flip)), P.y) * size; let c = cos(o.kind.y); let s = sin(o.kind.y); off = vec2f(c * q.x - s * q.y, s * q.x + c * q.y); }
  at.x += off.x / length(frame.rayX.xyz); at.y += off.y / length(frame.rayY.xyz); o.at = at; return o;
}
@fragment fn glint(i: Spark) -> @location(0) vec4f {
  let P = i.p; let T = i.tint; let d = length(P); let shape = length(vec2f(P.x * (1.6 - .5 * P.y), P.y)) + .4 * smoothstep(.2, 0., abs(P.x)) * smoothstep(.4, .95, P.y); let w = fwidth(shape);
  if (d >= 1. && (i.kind.x < .5 || i.kind.x > 1.5)) { discard; }
  let f = 1. - d;
  if (i.kind.x < .5) { let core = 1. - smoothstep(.20, .46, d); let halo = f * f; return vec4f(mix(T.rgb * halo, T.rgb * .55 + .95, core), max(core, halo * .6)) * T.a; }
  if (i.kind.x < 1.5) { let a = (1. - smoothstep(.86 - w, .88, shape)) * T.a; return vec4f(T.rgb * (.8 + .25 * P.y) * a, a * .9); }
  if (i.kind.x < 2.5) { let core = exp(-d * d * 260.); let q = abs(P); let ray = (exp(-q.x * 70.) * f * f + exp(-q.y * 70.) * f * f) * .8; return vec4f((T.rgb * (f * f * f * .28) + (T.rgb * .45 + .6) * (core * 2.6 + ray)) * T.a, (core + ray * .6) * T.a * .8); }
  return vec4f(T.rgb * f * f * T.a, f * f * T.a * .25);
}
