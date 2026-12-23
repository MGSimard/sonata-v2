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
override WHALE: bool = false;
struct Skin {
  @location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) part: vec3f, @location(4) sheet: vec3f,
  @location(5) route: vec4f, @location(6) tail: vec4f, @location(7) head: vec4f, @location(8) swim: vec4f,
}
struct Body {
  @builtin(position) at: vec4f, @location(0) W: vec3f, @location(1) N: vec3f, @location(2) U: vec2f, @location(3) @interpolate(flat) tail: vec3f,
  @location(4) @interpolate(flat) head: vec3f, @location(5) @interpolate(flat) part: vec4f, @location(6) @interpolate(flat) life: vec4f,
}
fn hash2(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
@vertex fn swim(i: Skin) -> Body {
  let a = i.position.x; let L = i.route.w; let stroke = i.swim.x; let v = i.uv.y; let fin = i.part.x > .5;
  let r = follow(i.route.x, i.route.z - a * L, i.route.y); let back = -r.way; let side = normalize(cross(back, r.up));
  var body = i.position; var bent = i.normal; var roll = i.swim.y; var lift = 0.; var tilt = 0.;
  if (WHALE) {
    roll -= 1.15 * smoothstep(.52, 1., min(a, 1.));
    lift = .075 * a * a * sin(stroke - a * 3.0); tilt = .075 * (2. * a * sin(stroke - a * 3.0) - 3.0 * a * a * cos(stroke - a * 3.0));
    if (fin) { let beat = v * v * sin(stroke - 1.1 - v * 1.2); body.y += abs(i.part.z) * .8 * beat; body.z += i.part.z * beat; }
  } else {
    let t = min(a, 2.6); let reach = .012 + .085 * t * t / (1. + .45 * t * t); let bend = reach * sin(stroke - t * 4.2);
    if (fin) { body.z += i.part.z * v * sin(v * 4.6 + i.uv.x * 3.2 + i.part.y - stroke * .8); body.y += i.part.z * v * .5 * sin(v * 5.2 - i.uv.x * 4. + i.part.y * 2. - stroke * .65); }
    body.z += bend; bent = normalize(vec3f(i.normal.x + i.normal.z * reach * 4.2 * cos(stroke - t * 4.2), i.normal.yz));
  }
  let c = cos(roll); let s = sin(roll); let u2 = r.up * c + side * s; let s2 = side * c - r.up * s; var o: Body;
  o.W = r.p + (u2 * body.y + s2 * body.z) * L; o.N = back * bent.x + u2 * bent.y + s2 * bent.z;
  if (WHALE) { o.W += r.up * lift * L; o.N = normalize(o.N - back * dot(o.N, r.up) * tilt); }
  o.U = i.uv; o.tail = i.tail.rgb; o.head = i.head.rgb; o.part = vec4f(i.part.xy, i.sheet.xy); o.life = vec4f(i.tail.w, i.head.w, i.swim.z, i.sheet.z);
  o.at = view.vp * vec4f(o.W, 1.); return o;
}
@fragment fn skin(i: Body) -> @location(0) vec4f {
  let W = i.W; let burnt = i.life.x; let seed = i.life.z; let u = i.U.x; let v = i.U.y; let t = frame.eye.w;
  let n = normalize(i.N); let eye = normalize(W - view.eye.xyz); let facing = abs(dot(n, eye)); let rim = pow(max(1. - facing, 0.), 2.2);
  let nearSide = step(dot(n, eye), 0.); let fu = fwidth(u); let fv = fwidth(v);
  if (W.y < 0.) { discard; }
  var c: vec3f; var a: f32; var left = 1.;
  if (i.part.x > .5) {
    let low = select(mix(i.head, i.tail, .35), vec3f(.26, .24, .78), WHALE); let high = select(mix(i.head, vec3f(.88, .76, 1.), .66), vec3f(.58, .64, 1.), WHALE);
    let own = seed + i.part.y; let ragged = textureSample(wind, tiled, vec2f(u * .9, v * .7) * select(.8, .7, WHALE) + own).r; let gone = i.part.w + burnt * 1.8;
    left = (1.02 - v) * 1.25 + (ragged - .5) * .9 * smoothstep(.15, 1., v) - gone;
    let web = textureSample(wind, tiled, vec2f(u * 1.4, v * .4) + own).g;
    if (left < 0.) { discard; }
    let rays = pow(max(.5 + .5 * cos(u * 6.2832 * 10. + sin(v * 5. + own) * .8), 0.), 7.) * i.part.z; let fine = pow(max(.5 + .5 * cos(u * 6.2832 * 33.), 0.), 2.);
    a = (.46 + .16 * rays + .05 * fine + .30 * smoothstep(.40, .70, web)) * mix(1., .62, v) + .25 * rim;
    c = mix(low, high, smoothstep(0., .9, v)) * (.86 + .22 * rays + .25 * web) + (high * .5 + .5) * (rays * .16 * (1. - v * .5) + rim * .28);
    let side = min(u, 1. - u); a = max(a, (1. - smoothstep(0., max(.012, fu * 1.3), side)) * .45 * (1. - v));
    let burn = 1. - smoothstep(0., .07, left); c = mix(c, high * 1.1 + .40, burn); a = max(a, burn * .70);
    a *= smoothstep(0., .05, v) * .5 + .5;
  } else {
    let back = cos(u * 6.2832) * .5 + .5; let scale = select(1., 2., WHALE);
    left = 1.22 - v * 1.1 + (textureSample(wind, tiled, vec2f(u * .9, v * .7) * scale + seed).r - .5) * .55 - burnt * 1.5;
    if (!WHALE) {
      let patches = smoothstep(.49, .53, textureSample(wind, tiled, vec2f(v * .62, abs(u - .5) * .42) + seed).r + back * .16 - .09 - .25 * smoothstep(.12, 0., v));
      var g = vec2f(abs(u - .5) * 2. * 13., v * 34.); g.x += .5 * (floor(g.y) % 2.); let k = fract(g) - vec2f(.5, 0.);
      let scales = smoothstep(.10, 0., abs(length(k * vec2f(1., .85)) - .62)) * smoothstep(.18, .26, v) * smoothstep(.95, .8, v) * smoothstep(.6, .2, fv * 34.);
      c = mix(i.tail, i.head, patches) * (.55 + .5 * facing); c += (i.tail * .5 + .5) * (scales * .30 + rim * .85); c = mix(c, i.tail * .75 + vec3f(.10, .04, .16), .35 * (1. - back)); a = .60 + .24 * patches + .40 * rim + .18 * scales;
      if (v < .12) { let e = vec2f((v - .085) * 2.6, (abs(abs(u - .5) * 2. - .60)) * .55); let dotted = length(e) + (1. - nearSide);
      c = mix(c, vec3f(.03, .02, .09), smoothstep(.034, .026, dotted)); c += smoothstep(.012, .004, length(e - vec2f(-.008, 0.))) * 1.2; a = max(a, smoothstep(.036, .028, dotted)); }
    } else {
      let DEEP = vec3f(.15, .14, .52); let EDGE = vec3f(.62, .72, 1.); let BELLY = vec3f(.80, .48, .82);
      let low = smoothstep(.55, .1, back); let jaw = smoothstep(.60, .30, v) * smoothstep(.02, .07, v) * smoothstep(.40, .24, back);
      let g = abs(fract(abs(u - .5) * 46.) - .5) * 2.; let pleat = smoothstep(.55, .95, g) * jaw * (.35 + .65 * nearSide);
      let swirl = vec2f(v * 1.3, abs(u - .5) * 1.1) + seed; let cloud = textureSample(wind, tiled, swirl + .25 * textureSample(wind, tiled, swirl * .6).rg + t * .004).r; let milk = smoothstep(.42, .72, cloud);
      c = mix(DEEP, EDGE, .55 * milk + .5 * rim); c = mix(c, BELLY, low * .62 + .12 * milk);
      c *= .62 + .5 * facing + .35 * low; c += (EDGE * .5 + .5) * (rim * 1.05 + pleat * .42);
      a = .50 + .22 * milk + .46 * rim + .25 * pleat + .10 * low;
      for (var k = 0; k < 2; k++) {
        let q = vec2f(u * 60., v * 95.) * (1. + f32(k)); let id = floor(q); let h = hash2(id + seed * 9.); if (h < .8) { continue; } let off = vec2f(hash2(id + 2.), hash2(id + 5.)) * .6 + .2; let dd = (fract(q) - off) * vec2f(.9, 1.);
        let w = max(.07 + .09 * h * h, fv * 95. * (1. + f32(k)) * .55); let star = step(.80, h) * exp(-dot(dd, dd) / (w * w)) * (.7 + .3 * sin(t * 2. + h * 400.)); c += star * (EDGE * .3 + .9) * (.5 + 2.4 * pow(hash2(id + 8.), 5.)); a = max(a, star * .9);
      }
      if (v < .34) { let b = abs(u - .5) * 2.; let mouth = .50 - .15 * smoothstep(.06, .20, v) + .03 * sin(v * 22.); let gape = nearSide * (1. - smoothstep(.004, .014, abs(b - mouth))) * smoothstep(.215, .20, v) * smoothstep(0., .02, v); c = mix(c, EDGE * .5 + .55, gape * .8); a = max(a, gape * .85);
      let ee = vec2f((v - .232) * 6.2, (b - .47) * 1.35); let dotted = length(ee) + (1. - nearSide); c = mix(c, vec3f(.02, .02, .10), smoothstep(.052, .040, dotted)); c += nearSide * smoothstep(.016, .006, length(ee - vec2f(-.012, .014))) * 1.5; c += smoothstep(.078, .060, dotted) * smoothstep(.046, .060, dotted) * (EDGE * .3 + .25); a = max(a, smoothstep(.075, .05, dotted)); }
    }
    if (burnt > 0. && left < 0.) { discard; }
    let burn = step(.001, burnt) * (1. - smoothstep(0., .06, left)); c = mix(c, i.head * .6 + vec3f(1.), burn); a = max(a, burn * .9);
  }
  let wet = exp(-W.y * 14.); c += vec3f(.5, .65, 1.) * wet * .4; a = max(a, wet * .45);
  a = clamp(a * i.life.w, 0., 1.) * i.life.y;
  return vec4f(hazy(c, W) * a, a * select(.78, 1., view.eye.y < 0.));
}
