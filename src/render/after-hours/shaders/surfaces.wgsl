// What every surface of the room shares. finishes.wgsl dresses them.
struct Paint {
  albedo: vec3f, rough: f32,
  glow: vec3f, metal: f32,
  shade: f32,       // whether what stands on it leaves a contact shadow
  kind: u32,        // which variant of its finish it is
  printed: u32,     // whether its colour comes from a picture
}
@group(0) @binding(16) var contact: texture_2d<f32>;
@group(0) @binding(17) var<storage, read> paints: array<Paint>;
/** The room's fixed light, laid out flat: a sharp map of the lamp and the sun, and one half as wide for the soft light of the cove and the room. */
@group(2) @binding(0) var sharpLight: texture_2d<f32>;
@group(2) @binding(1) var softLight: texture_2d<f32>;
@group(1) @binding(0) var picture: texture_2d<f32>;
@group(1) @binding(1) var relief: texture_2d<f32>;

/** `first` and `second` mean something else for each finish: a tint, a tangent, or where on its box a book is. */
struct Placed {
  @builtin(position) @invariant at: vec4f, @location(0) world: vec3f, @location(1) N: vec3f, @location(2) uv: vec2f,
  @location(3) first: vec4f, @location(4) second: vec4f, @location(5) @interpolate(flat) paint: u32, @location(6) @interpolate(perspective, centroid) kept: vec2f,
}
/** The normal's fourth number says which paint. */
fn placed(position: vec3f, normal: vec4f, uv: vec2f, first: vec4f, second: vec4f, kept: vec2f) -> Placed {
  return Placed(view.vp * vec4f(position, 1.), position, normal.xyz, uv, first, second, u32(round(normal.w * 32767.)), kept);
}
@vertex fn plain(@location(0) position: vec3f, @location(1) normal: vec4f, @location(2) uv: vec2f, @location(5) kept: vec2f) -> Placed { return placed(position, normal, uv, vec4f(0.), vec4f(0.), kept); }
@vertex fn tinted(@location(0) position: vec3f, @location(1) normal: vec4f, @location(2) uv: vec2f, @location(3) first: vec4f, @location(5) kept: vec2f) -> Placed { return placed(position, normal, uv, first, vec4f(0.), kept); }
@vertex fn detailed(@location(0) position: vec3f, @location(1) normal: vec4f, @location(2) uv: vec2f, @location(3) first: vec4f, @location(4) second: vec4f, @location(5) kept: vec2f) -> Placed { return placed(position, normal, uv, first, second, kept); }
/** A number for each record and book, from where it stands. */
fn numbered(at: vec3f) -> f32 { return fract(dot(at, vec3f(12.9898, 78.233, 37.719))); }
@vertex fn filed(@location(0) position: vec3f, @location(1) normal: vec4f, @location(2) uv: vec2f, @location(3) first: vec4f, @location(4) second: vec4f, @location(5) kept: vec2f) -> Placed {
  return placed(position, normal, uv, vec4f(first.x, numbered(second.xyz), first.z, 0.), vec4f(0.), kept);
}
@vertex fn bound(@location(0) position: vec3f, @location(1) normal: vec4f, @location(2) uv: vec2f, @location(3) first: vec4f, @location(4) second: vec4f, @location(5) kept: vec2f) -> Placed {
  let side = u32(round(first.w)); var face = vec3f(0.); face[side % 3u] = select(1., -1., side > 2u);
  return placed(position, normal, uv, vec4f(first.xyz, numbered(second.xyz)), vec4f(face, 0.), kept);
}
@vertex fn bare(@location(0) position: vec3f) -> @builtin(position) @invariant vec4f { return view.vp * vec4f(position, 1.); }
/** The room laid out flat, once in the middle of each texel and then a little beside it, for the texels that the edge of a chart only touches. */
/** Nearest first. Few share a row or a column, so even a needle of a triangle crosses the middle of a texel in one of them. */
const BESIDE = array(vec2f(0, 0), vec2f(.156, .235), vec2f(.117, -.324), vec2f(-.412, .257), vec2f(-.451, -.302), vec2f(.039, .559), vec2f(.568, -.0222), vec2f(.529, -.581), vec2f(.607, .536), vec2f(-.863, -.0445), vec2f(.078, -.883), vec2f(-.373, .816), vec2f(-.49, -.86), vec2f(-1, 0), vec2f(0, -1), vec2f(0, 1), vec2f(1, 0), vec2f(-.98, .279), vec2f(-.902, -.603), vec2f(.646, -.905), vec2f(-.941, .838), vec2f(-1, -1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1));
/** How many texels of the sharp map each of these is wide. */
override WIDE: f32 = 1.;
@vertex fn laid(@builtin(instance_index) turn: u32, @location(0) position: vec3f, @location(1) normal: vec4f, @location(2) uv: vec2f, @location(5) kept: vec2f) -> Placed {
  var o = placed(position, normal, uv, vec4f(0.), vec4f(0.), kept);
  let at = kept + BESIDE[turn] * WIDE / room.map; o.at = vec4f(at.x * 2. - 1., 1. - at.y * 2., .5, 1.); return o;
}
@fragment fn keepSharp(i: Placed) -> @location(0) vec4f { pixel = i.at.xy; let n = normalize(i.N); return vec4f(lampVisibility(i.world, n), select(128. / 255., 1., sunlit(i.world, n) > 0.), 0., 1.); }
@fragment fn keepSoft(i: Placed) -> @location(0) vec4f { let n = normalize(i.N); return vec4f(coveFrom(i.world, n), furnitureShade(i.world, n)); }
@fragment fn nothing() -> @location(0) vec4f { return vec4f(0.); }

var<private> world: vec3f;
var<private> uv: vec2f;
var<private> eye: vec3f;
var<private> N: vec3f;
var<private> paint: Paint;
var<private> shades: Shades;
struct Surface {
  albedo: vec3f, // diffuse colour, linear
  n: vec3f,      // shading normal
  gloss: vec3f,  // how much of the room it mirrors face on, 0 for none
  blur: f32,     // how soft that reflection is, 0 sharp to 1 a haze
  sheen: f32,    // light gathered at a glancing angle, for pile and fuzz
}
fn seen(i: Placed, front: bool) -> Surface {
  pixel = i.at.xy; world = i.world; uv = i.uv; paint = paints[i.paint]; eye = normalize(world - view.eye.xyz); N = normalize(i.N);
  // The maps hold the light on the front of each surface.
  if (front) { let sharp = textureSampleLevel(sharpLight, edge, i.kept, 0.); let soft = textureSampleLevel(softLight, edge, i.kept, 0.); shades = Shades(sharp.r, soft.rgb, soft.a, sharp.g - .51); } else { shades = shadesAt(world, -N); }
  return Surface(paint.albedo, N * select(-1., 1., front), vec3f(0.), .5, 0.);
}
struct Lit { direct: vec3f, open: f32, lamp: f32, facing: f32 }
fn lighted(s: Surface) -> Lit {
  let open = mix(1., textureSampleLevel(contact, edge, (world.xz - CONTACT_AT) / CONTACT_SIZE, 0.).r, paint.shade);
  return Lit(directFrom(world, s.n, shades), open, shades.lamp, clamp(dot(s.n, -eye), 0., 1.));
}
fn diffuse(s: Surface, l: Lit) -> vec3f { return s.albedo * (l.direct + bounced(world, s.n) * shades.fill * cornerShade(world, s.n)) * (1. + s.sheen * pow(1. - l.facing, 3.)); }
/** Light it mirrors, held back at a glancing angle on soft finishes. */
fn mirrors(s: Surface, l: Lit) -> vec3f { return s.gloss + (max(vec3f(1. - s.blur), s.gloss) - s.gloss) * pow(1. - l.facing, 5.); }
/** The lamp's bulb on a glossy surface, seen through its shade: a tight highlight on a polished finish, broad on a soft one. */
fn glint(n: vec3f, power: f32) -> vec3f {
  let d = LAMP - world; let r2 = dot(d, d); let l = d * inverseSqrt(r2); let spec = pow(max(dot(n, normalize(l - eye)), 0.), power) * (power + 2.) / 8.;
  let open = max(1. - smoothstep(-.72, -.36, -l.y), smoothstep(.56, .86, -l.y)); return bulb() * mix(.4, 1., open) * spec * max(dot(n, l), 0.) / (r2 + .02);
}
fn polished(blur: f32) -> f32 { return mix(500., 14., blur); }
/** How a glossy surface looks: its own colour, the room around it along `n`, and the lamp. */
fn glossy(s: Surface, l: Lit, n: vec3f, power: f32) -> vec3f { return diffuse(s, l) + mirrors(s, l) * (surroundings(world, reflect(eye, n), s.blur) + l.lamp * glint(s.n, power)); }
fn shown(c: vec3f, wrap_: f32) -> vec4f { return vec4f(toDisplay(c + sunShaft(view.eye.xyz, world - view.eye.xyz)), wrap_); }
/** What a surface sends to the grid of bounced light: how bright it is, and how far away. */
fn measured(s: Surface, l: Lit) -> vec4f { return vec4f(s.albedo * l.direct * l.open, length(world - view.eye.xyz)); }

fn hash11(x: f32) -> f32 { var p = fract(x * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
fn hash12(p: vec2f) -> f32 { var q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hash13(x: vec3f) -> f32 { var p = fract(x * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
fn noise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2f(1., 0.)), u.x), mix(hash12(i + vec2f(0., 1.)), hash12(i + vec2f(1., 1.)), u.x), u.y);
}
fn noise3(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f); let o = vec2f(0., 1.);
  return mix(mix(mix(hash13(i), hash13(i + o.yxx), u.x), mix(hash13(i + o.xyx), hash13(i + o.yyx), u.x), u.y),
    mix(mix(hash13(i + o.xxy), hash13(i + o.yxy), u.x), mix(hash13(i + o.xyy), hash13(i + o.yyy), u.x), u.y), u.z);
}
fn fbm(x: vec2f) -> f32 { var p = x; var sum = 0.; var amp = .5; for (var i = 0; i < 4; i++) { sum += amp * noise(p); p = p * 2.03 + 17.1; amp *= .5; } return sum / .9375; }
/** 1 while a pattern of this many cycles per unit of x is larger than a pixel, falling to 0 as it shrinks past one. */
fn resolved(x: f32, cycles: f32) -> f32 { return 1. - smoothstep(.35, 1., fwidth(x) * cycles); }
/** 1 between a and b, softened over a pixel at each end. */
fn within(x: f32, a: f32, b: f32) -> f32 { let w = fwidth(x) * .75 + 1e-5; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }
/** Tilts a normal by a height field over the surface, in metres, from how it changes across the pixel. */
fn bump(n: vec3f, height: f32) -> vec3f {
  let dx = dpdx(world); let dy = dpdy(world); let r1 = cross(dy, n); let r2 = cross(n, dx); let det = dot(dx, r1);
  return normalize(abs(det) * n - sign(det) * (dpdx(height) * r1 + dpdy(height) * r2));
}
/** Walnut's grain, running along g.x: long streaks, fine lines and a broad figure. A tint about 1. */
fn walnut(g: vec2f) -> vec3f {
  let streaks = fbm(vec2f(g.x * .9, g.y * 30.)); let lines = noise(vec2f(g.x * 2., g.y * 260.)) * resolved(g.y, 260.); let figure = fbm(vec2f(g.x * .35 + streaks * .6, g.y * 6.));
  return (1. + .42 * (streaks - .5) + .14 * (lines - .5) + .2 * (figure - .5)) * mix(vec3f(.95, .97, 1.04), vec3f(1.05, 1., .9), streaks);
}

// Metal and leather mirror the lamp at their own roughness, with GGX microfacets of roughness a, which is Blender's roughness squared.
fn specular(n: vec3f, l: vec3f, a: f32) -> f32 {
  let nl = max(dot(n, l), 0.); let nv = max(dot(n, -eye), 1e-4); let nh = max(dot(n, normalize(l - eye)), 0.); let a2 = a * a; let d = nh * nh * (a2 - 1.) + 1.;
  // The room's diffuse light carries no 1/pi, so neither does this.
  return a2 / (d * d) * .5 / max(nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2), 1e-5) * nl;
}
/** A glowing ball in a rough finish: the point on it nearest the mirrored ray, with the highlight spread by the ball's size to keep its energy (Karis 2013). */
fn ballGloss(n: vec3f, a: f32, centre: vec3f, radius: f32) -> f32 {
  let to = centre - world; let r = reflect(eye, n); let toRay = dot(to, r) * r - to; let l = normalize(to + toRay * min(1., radius / max(length(toRay), 1e-5)));
  let k = a / min(1., a + .5 * radius / length(to)); return specular(n, l, a) * k * k;
}
/** The same for a flat disc of light facing up or down, such as an open end of the shade. */
fn discGloss(n: vec3f, a: f32, centre: vec3f, radius: f32) -> f32 {
  let r = reflect(eye, n); let t = (centre.y - world.y) * r.y / max(r.y * r.y, 1e-6); var at = world.xz + r.xz * select(64., min(t, 64.), t > 0.) - centre.xz;
  at *= min(1., radius / max(length(at), 1e-5)); let k = a / min(1., a + .5 * radius / distance(centre, world));
  return specular(n, normalize(vec3f(centre.x + at.x, centre.y, centre.z + at.y) - world), a) * k * k;
}
/** The lamp without Fresnel or shadow. Below or above the shade a finish sees the lit lining through the open end, and from the side the pleated linen. */
fn lampInGloss(n: vec3f, a: f32) -> vec3f {
  let d = LAMP - world; let r2 = dot(d, d); let vertical = -d.y * inverseSqrt(r2); let open = max(1. - smoothstep(-.56, -.4, vertical), smoothstep(.7, .82, vertical));
  let below = world.y < LAMP.y; let end = discGloss(n, a, LAMP + vec3f(0., select(.129, -.105, below), 0.), select(.11, .192, below));
  return bulb() * transmission(vertical) * mix(ballGloss(n, a, LAMP + vec3f(0., .012, 0.), .15), end, open) / (r2 + .02);
}
/** The blur of the room's photograph as wide as the highlight at half its height. */
fn lobeBlur(a: f32) -> f32 { return max(log2(210. * a), 0.) / 7.; }

/** Local x runs towards the bottom edge of the record sleeve under the headphones, y to its right. */
fn sleevePoint(xz: vec2f) -> vec2f { return SLEEVE_TURN * ((xz - SLEEVE_AT) * vec2f(1., -1.)); }
