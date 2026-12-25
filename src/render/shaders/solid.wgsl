// A Scene brings the light as skylight(), keytop(), keylight(), edgelight(), lampsOn(), plateLamp(), metalLight(), LIVELY and struck() for a key that is held.
// It also brings its surroundings() and atmosphere(), the piano's own image as mirroredStrings() and the KEY colours, aligned() to steady the lid, and figure() for the Pianist.
const LID = vec3f(.511, -.860, 0.);
fn strings(world: vec3f, r: vec3f, n: vec3f, rough: f32, kind: f32) -> vec3f {
  let c = surroundings(world, r, rough);
  let hit = world.xz + r.xz * ((.86 - world.y) / min(r.y, -.001)); let wide = fwidth(hit.x);
  let inward = select(world.y > .86 && world.z < -.1 && dot(n.xz, vec2f(-.426, -1.) - world.xz) > 0., (n.y < -.5), (world.y > .997));
  if (kind > 3.5 || !inward || r.y >= -.02) { return c; }
  return mirroredStrings(hit, wide, c);
}
fn shade(i: Solid) -> vec3f {
  let world = i.world; let kind = i.finish.z;
  let v = normalize(view.eye.xyz - world);
  var n = normalize(i.N);
  let px = dpdx(world); let py = dpdy(world);
  var flatly = normalize(cross(px, py)); flatly *= sign(dot(flatly, n));
  // The Pianist is round all over, and his faces would show as streaks.
  if (kind < 6.5) { n = normalize(mix(n, flatly, smoothstep(.9990, .9997, dot(flatly, n)))); }
  n = aligned(world, normalize(i.N), n, kind);
  var rough = i.finish.x; var metal = i.finish.y; var base = i.pigment;
  let coat = select(0., 1., abs(kind - 1.) < .5);
  // The Pianist's carved porcelain, mended with gold.
  let baked = textureSample(porcelain, tiled, i.uv); let ux = dpdx(i.uv); let uy = dpdy(i.uv);
  if (i.glazed == 1u) {
    let fine = max(fwidth(baked.b) * .7, .004); let gold = smoothstep(fine, -fine, baked.b - .5); let worn = baked.a;
    base = mix(base, mix(vec3f(.88, .5, .13), vec3f(.012, .01, .01), worn), gold);
    rough = mix(rough, mix(.36, .25, worn), gold); metal = mix(metal, .7 - .7 * worn, gold);
    let q1 = cross(py, n); let q0 = cross(n, px);
    let T = q1 * ux.x + q0 * uy.x; let B = q1 * ux.y + q0 * uy.y; let long = max(dot(T, T), dot(B, B));
    // The map's green points up its picture, against the way its rows are counted.
    let carved = (baked.rg * 2. - 1.) * vec2f(1., -1.); let turn = inverseSqrt(max(long, 1e-20)) * sign(dot(cross(px, py), n));
    n = normalize((T * carved.x + B * carved.y) * turn + n * sqrt(max(0., 1. - dot(carved, carved))));
  }
  if (kind > 6.5) {
    let bend = max(abs(dpdx(i.N)), abs(dpdy(i.N))); let c = figure(world, n, v, base, rough, metal, bend);
    return atmosphere(select(12.92 * c, 1.055 * pow(max(c, vec3f(0.)), vec3f(1. / 2.4)) - .055, c > vec3f(.0031308)), world - view.eye.xyz);
  }
  let casting = kind > 3.5 && kind < 5.5; var frame_ = Cast(n, rough, base, 1.);
  if (casting) { frame_ = castSurface(world, px, py, n, rough, base, kind > 4.5); n = frame_.n; rough = frame_.rough; base = frame_.base; }
  let facing = clamp(dot(n, v), 0., 1.); let fresnel = pow(1. - facing, 4.);
  let ray = reflect(-v, n); let lacquer = metal < .5 && rough < .17;
  let reflected = strings(world, ray, n, select(rough, .03, lacquer), kind);
  let keys = world.y > .654 && world.y < .752 && world.z > 0. && world.z < .2 && abs(world.x) < .615;
  let open = skylight() * (.62 + .38 * n.y) + keytop() * select(0., max(n.y, 0.), keys);
  let nearby = lampsOn(world, n);
  let diffuse = base * (open + keylight() * max(dot(n, SUN), 0.) * select(1., 0., keys) + nearby);
  let gloss = (1. - rough) * (1. - rough); let l = normalize(vec3f(.35, 1., .45));
  let spec = pow(max(dot(n, normalize(v + l)), 0.), mix(15., 140., gloss)) * .25;
  let shine = reflected * (.028 + .051 * coat + .47 * fresnel) + .52 * spec;
  let brass = base * metalLight(max(dot(n, l), 0.), reflected, spec) * vec3f(1., .81, .61);
  var c = mix(diffuse + gloss * shine, brass, metal);
  let spread = spreadOf(ray);
  if (casting) { c = castLight(world, frame_, ray, metal, fresnel, reflected, spread, nearby); }
  // Cured polyester, refractive index about 1.54, mirrors 4.5% face on.
  else if (lacquer) { c = diffuse * .35 + reflected * (.045 + .955 * pow(1. - facing, 5.)); }
  else { c += LIVELY * max(0., dot(n, normalize(vec3f(-.5, .3, -1.)))) * .06 * (.19 + fresnel); }
  if (abs(kind - 3.) < .5 && n.z > .95 && ray.y < -.02) {
    let hit = world.xz + ray.xz * ((.717 - world.y) / ray.y); let key = (hit.x / 1.225 + .5) * 52. + .5; let gap = abs(fract(key) - .5);
    var white = smoothstep(0., .06, gap); let step_ = (floor(key) + 5.) % 7.;
    if (hit.y < .11 && step_ != 0. && step_ != 3.) { white *= smoothstep(.20, .31, gap); }
    c += KEY_MIRROR * white * (1. - smoothstep(.122, .169, hit.y)) * (1. - smoothstep(.587, .615, abs(hit.x)));
  }
  if (kind > 1.5 && kind < 2.5) { c *= mix(.34, .94, smoothstep(-.738, .511, world.x)) * mix(.52, 1., smoothstep(-2.04, -1.63, world.z)); }
  if (world.y > .673 && world.y < .737 && world.z > 0. && world.z < .2 && abs(world.x) < .615) { c *= mix(.42, 1., smoothstep(.018, .125, world.z)); }
  // The seat, in the shade of its player.
  if (kind > 5.5) { c *= mix(.3, 1., smoothstep(.095, .28, length(world.xz - vec2f(0., .61)))); }
  let into = max(dot(-v, SUN), 0.);
  if (keys) { c = c * KEY_TINT + KEY_FLOOR; }
  else { c += edgelight() * fresnel * fresnel * smoothstep(-.25, .7, dot(n, SUN)) * (.2 + 1.6 * into * into * into); }
  c = mix(c, struck(c, world), i.highlight * .88);
  return atmosphere(toDisplay(c), world - view.eye.xyz);
}
