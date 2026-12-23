struct Way { p: vec3f, way: vec3f, up: vec3f }
fn stop(i: i32, row: i32) -> vec3f { return routes[row * 128 + clamp(i, 0, 127)].xyz; }
/** Place, direction of travel and up, at a distance along a route. */
fn follow(row: f32, distance: f32, total: f32) -> Way {
  let r = i32(row + .5) * 2; let x = clamp(distance / total, 0., 1.) * 127.; let i = min(i32(x), 126); let w = x - f32(i);
  let a = stop(i - 1, r); let b = stop(i, r); let c = stop(i + 1, r); let d = stop(i + 2, r); var o: Way;
  o.p = .5 * (2. * b + w * (c - a + w * (2. * a - 5. * b + 4. * c - d + w * (3. * b - a - 3. * c + d))));
  o.way = normalize(c - a + w * (2. * (2. * a - 5. * b + 4. * c - d) + w * 3. * (3. * b - a - 3. * c + d)));
  o.p += o.way * (distance - clamp(distance, 0., total));
  let up = mix(stop(i, r + 1), stop(i + 1, r + 1), w); o.up = normalize(up - o.way * dot(up, o.way)); return o;
}
fn hazy(c: vec3f, at: vec3f) -> vec3f { return toDisplay(atmosphere(c, at - view.eye.xyz)); }
override RIBBON: bool = false;
struct Strip { @location(0) place: vec3f, @location(1) span: vec4f, @location(2) tail: vec4f, @location(3) head: vec4f, @location(4) look: vec4f }
struct Cloth {
  @builtin(position) at: vec4f, @location(0) W: vec3f, @location(1) U: vec3f, @location(2) @interpolate(flat) tail: vec3f,
  @location(3) @interpolate(flat) head: vec3f, @location(4) @interpolate(flat) look: vec4f, @location(5) @interpolate(flat) weave: vec2f,
}
fn lay(i: Strip, wide: f32, angle: f32, bow: f32, away: vec2f) -> vec3f {
  let r = follow(i.span.x, mix(i.span.w, i.span.z, i.place.y), i.span.y); let side = cross(r.way, r.up);
  let a = side * cos(angle) + r.up * sin(angle); let b = r.up * cos(angle) - side * sin(angle);
  return r.p + side * away.x + r.up * away.y + a * i.place.x * wide + b * bow * wide;
}
@vertex fn weave(i: Strip) -> Cloth {
  let u = i.place.x; let s = i.place.y; let part = i.place.z; let span = i.span.z - i.span.w; let m = (1. - s) * span; let t = frame.eye.w;
  var o: Cloth; o.U = vec3f(u, s, -m); o.tail = i.tail.rgb; o.head = i.head.rgb;
  if (!RIBBON) {
    let sd = i.look.y * 17.; let w = i.tail.w; let drift = t * .55; let open = min(1., .35 + span * .25);
    let taper = w * pow(sin(3.1416 * min(.985, .04 + s * .93)), .55) * (.78 + .32 * sin(m * 1.3 + sd));
    o.look = vec4f(i.look.x, i.head.w, i.look.y, 1.); o.weave = vec2f(.8, .12);
    if (part < .5) {
      let bow = .55 * (sin(u * 2.1 + m * .9 + sd + drift) * .5 + .25 * sin(u * 4.3 - m * 1.4 + sd * 2. - drift));
      o.W = lay(i, taper, sd + 1.25 * m + .5 * sin(m * 1.1 + sd * 4.) + drift * .8, bow, vec2f(sin(m * 1.1 - drift * 2. + sd), cos(m * .8 - drift * 1.6 + sd)) * .14 * smoothstep(0., .2, s));
    } else {
      o.head = mix(o.head, vec3f(.96, .90, 1.), .5); o.look.x *= .9; o.look.z += part * .31; o.weave.x = .3;
      let q = part * 3. + sd;
      o.W = lay(i, .007 + .010 * taper / w, 0., 0., w * open * smoothstep(0., .12, s) * vec2f((.8 + .4 * part) * sin(m * 1.6 + q + drift), cos(m * 1.25 + q * .7 - drift)));
    }
  } else {
    let flow = t * .9; let breathe = i.tail.w * (.35 + .65 * smoothstep(0., .18, s) * (1. - .55 * smoothstep(.82, 1., s))) * min(1., .25 + span * .12);
    o.look = vec4f(i.look.x, i.head.w, i.look.y + part * .21, .5);
    if (part < 2.5) {
      let phase = part / 3. * 6.2832; let turn = m * .36 + phase - flow;
      if (part < .5) { o.tail = vec3f(1., .60, .34); o.head = vec3f(.96, .40, .74); } else if (part < 1.5) { o.tail = vec3f(1., .44, .62); o.head = vec3f(.46, .46, 1.); } else { o.tail = vec3f(1., .62, .70); o.head = vec3f(.40, .74, 1.); }
      o.weave = vec2f(1.5, 0.);
      let bow = .7 * (sin(u * 2.1 + m * .12 + part * 3. + flow * .7) * .5 + .25 * sin(u * 4.3 - m * .17 - flow));
      o.W = lay(i, (1.05 - .17 * part) * breathe, phase + .30 * m + .5 * sin(m * .13 + part * 2.) - flow * .4, bow, .55 * breathe * vec2f(cos(turn), sin(turn)));
    } else {
      let k = part - 3.; let r = (1.05 + .35 * sin(k * 2.1 + m * .25)) * breathe; let q = m * (.28 + k * .02) + k * 1.7 - flow * 1.3;
      o.tail = vec3f(1., .74, .42); o.head = vec3f(.80, .80, 1.); o.weave = vec2f(.2, 0.); o.look.w = .6;
      o.W = lay(i, .013, 0., 0., r * vec2f(cos(q), sin(q)));
    }
  }
  o.at = view.vp * vec4f(o.W, 1.); return o;
}
@fragment fn cloth(i: Cloth) -> @location(0) vec4f {
  let W = i.W; let u = i.U.x; let s = i.U.y; let along = i.U.z; let burnt = i.look.x; let seed = i.look.z; let lines = i.weave.x;
  let n = normalize(cross(dpdx(W), dpdy(W))); let eye = normalize(W - view.eye.xyz);
  let facing = abs(dot(n, eye)); let thick = min(1. / max(facing, .12), 5.); let w = fwidth(u);
  let left = s * 1.25 + textureSample(wind, tiled, vec2f(u * .35, along * .16) + seed).r * .42 - .1 - burnt * 1.35;
  let drift = (textureSample(wind, tiled, vec2f(along * .045, seed)).r - .5) * .35;
  let t1 = textureSample(wind, tiled, vec2f(u * .42 * lines + drift, along * .012 + seed)).r;
  let t2 = textureSample(wind, tiled, vec2f(u * .95 * lines - drift * 1.4, along * .021 + seed * 1.7)).g;
  if (W.y < 0. || (burnt > 0. && left < 0.)) { discard; }
  let tint = mix(i.tail, i.head, smoothstep(0., 1., s));
  let threads = smoothstep(.50, .74, t1) * .65 + smoothstep(.54, .70, t2) * .75;
  let e = 1. - abs(u); let hem = 1. - smoothstep(0., max(.030, 1.4 * w), e);
  let soft = smoothstep(0., .25, e) * .6 + .4; let ends = smoothstep(1., .93, s) * smoothstep(0., .03, s); let young = smoothstep(.45, 1., s);
  var a = 1. - exp(-(.20 + i.weave.y + .50 * threads) * thick * soft * 1.2);
  a = max(a, hem * .62) * i.look.y * ends;
  var c = tint * (.80 + .42 * threads) + (tint * .55 + .45) * (hem * .42 + threads * threads * .26 + .05 * (thick - 1.));
  c += (tint * .5 + .6) * young * young * .5 * i.look.w;
  let burn = step(.001, burnt) * (1. - smoothstep(0., .055, left));
  c = mix(c, tint * 1.5 + vec3f(.75), burn); a = max(a, burn * .95 * i.look.y);
  // One sample a pixel here, so the edge itself fades over the last pixel.
  if (w < .8) { a *= smoothstep(0., 1.3 * w, e); }
  return vec4f(hazy(c, W) * a, a * select(.62, 1., view.eye.y < 0.));
}
