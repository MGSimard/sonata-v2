// The piano's cast frame: sprayed bronze in a binder beneath a thinner, colourless clear coat.
struct Cast { n: vec3f, rough: f32, base: vec3f, visibility: f32 }
/** The frame's own relief. The look-ups take their steps from outside, because only some pixels come here. */
fn castSurface(world: vec3f, dx: vec3f, dy: vec3f, normal: vec3f, roughness: f32, pigment: vec3f, pins: bool) -> Cast {
  var o = Cast(normal, roughness, pigment, 1.); let p = vec3f(.20 - world.z, world.y + .0334, world.x); let px = vec2f(-dx.z, dx.x); let py = vec2f(-dy.z, dy.x);
  let sheet = vec2f(2.56, 1.44); let relief = textureSampleGrad(plateRelief, edge, (p.xz + vec2f(-.16, .72)) / sheet, px / sheet, py / sheet).rg;
  o.visibility = 1. - 1.08 * relief.r * (1. - smoothstep(.012, .06, abs(.79 + .22 * relief.g - p.y))) * smoothstep(.05, .55, o.n.y);
  if (pins) {
    let bank = vec2f(.36, 1.44); let turn = vec2f(1., -1.);
    let pin = textureSampleGrad(pinBank, edge, (p.xz * turn - vec2f(.22, -.72)) / bank, px * turn / bank, py * turn / bank).rgb;
    let slope = (pin.rg * 255. - 128.) / 127.; o.n = normalize(vec3f(-slope.y, sqrt(max(.001, 1. - dot(slope, slope))), -slope.x)); o.visibility *= pin.b;
  }
  // The same finish across webs and rounded beams, on two scales.
  let q = world / .068; let qx = dx / .068; let qy = dy / .068; let lean = vec2f(.67, -.81); let tilt = vec2f(.45, .65);
  let grain = textureSampleGrad(grains, tiled, q.xz + q.y * lean, qx.xz + qx.y * lean, qy.xz + qy.y * lean) - .5
    + (textureSampleGrad(grains, tiled, (q.zx + q.y * tilt) * .21, (qx.zx + qx.y * tilt) * .21, (qy.zx + qy.y * tilt) * .21) - .5) * .38;
  let slope = vec3f(grain.r, .67 * grain.r - .81 * grain.g, grain.g); o.n = normalize(o.n + .058 * (slope - o.n * dot(o.n, slope)));
  o.rough = clamp(o.rough + .12 * grain.a + .048 * grain.b, .16, .36); o.base *= 1. + .32 * grain.b + .11 * grain.a;
  return o;
}
fn castLight(world: vec3f, cast_: Cast, ray: vec3f, metal: f32, fresnel: f32, around: vec3f, spread: f32, nearby: vec3f) -> vec3f {
  let n = cast_.n; let up = .5 + .5 * n.y; let key = keylight();
  let incident = skylight() * (.22 + 1.65 * up) + key * (.09 + .78 * max(0., dot(n, SUN))) + .46 * nearby;
  // The metallic powder catches a broad band of sky. The varnish above it mirrors the sun itself with a tighter highlight.
  let sun = max(dot(ray, SUN), 0.);
  // The open side of the lid frames a long strip of sky, which follows the eye across the casting.
  let window = max(dot(ray, normalize(vec3f(.776 - world.x, .86, -.48 - world.z))), 0.);
  let band = smoothstep(.04, .48, ray.y) * (1. - smoothstep(.66, .97, ray.y)); let above = skylight() * 2.2 + key * .19;
  // Below the lip the flakes mostly see the dark inner case.
  let opening = smoothstep(-.12, .52, ray.y); let sweep = dot(ray, normalize(vec3f(-.16, .74, -.65))); let strip = exp(-38. * (sweep - .95) * (sweep - .95)) * opening;
  let broad = around * (.26 + .84 * opening) + key * pow(sun, mix(46., 10., cast_.rough)) + above * (.08 + 1.6 * pow(window, 8.) + .42 * band + .68 * strip);
  let pigmentLight = cast_.base * (incident * (1. - .52 * metal) * (.52 + .48 * up) + metal * broad); let roll = 4. * up * (1. - up);
  let glint = exp(-180. * (ray.y - .78) * (ray.y - .78));
  let coat = surroundingsAt(world, ray, .085, spread) + 4. * key * pow(sun, 136.) + plateLamp(world, ray)
    + (above + .24 * nearby) * (7. * pow(window, 64.) + 6. * band * roll) + (above + .18 * nearby) * (10. * glint * roll + 4. * pow(max(0., sweep), 64.));
  let lit = (pigmentLight + (.082 + .42 * fresnel) * coat) * max(.12, cast_.visibility);
  return lit / (1. + .43 * lit);
}
