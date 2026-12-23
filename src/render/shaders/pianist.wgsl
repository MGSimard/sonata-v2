// The Pianist stands against the light: dim toward the eye, warm along the sunlit edge, with the blossom above and the glowing water below.
fn lamplight(n: vec3f, v: vec3f, l: vec3f, colour: vec3f, base: vec3f, specular: vec3f, rough: f32) -> vec3f {
  let h = normalize(l + v); let nl = clamp(dot(n, l), 0., 1.); let nv = clamp(dot(n, v), 0., 1.); let nh = clamp(dot(n, h), 0., 1.); let vh = clamp(dot(v, h), 0., 1.);
  let a = rough * rough; let a2 = a * a; let f = specular + (1. - specular) * exp2((-5.55473 * vh - 6.98316) * vh);
  let masked = .5 / max(nl * sqrt(a2 + (1. - a2) * nv * nv) + nv * sqrt(a2 + (1. - a2) * nl * nl), 1e-6); let d = nh * nh * (a2 - 1.) + 1.;
  return colour * nl * (base + f * masked * a2 / (d * d)) / 3.14159265;
}
fn figure(world: vec3f, n: vec3f, v: vec3f, colour: vec3f, roughness: f32, metal: f32, bend: vec3f) -> vec3f {
  let rough = min(max(roughness, .0525) + max(bend.x, max(bend.y, bend.z)), 1.); let base = colour * (1. - metal); let specular = mix(vec3f(.04), colour, metal);
  var c = lamplight(n, v, normalize(vec3f(.35, 1., .45)), vec3f(.738, .745, 1.) * .55, base, specular, rough) + lamplight(n, v, normalize(SUN), vec3f(1., .381, .231) * 4., base, specular, rough);
  c += base / 3.14159265 * .85 * mix(vec3f(.352, .144, .238), vec3f(.451, .445, .791), .5 + .5 * n.y);
  // Glaze: a soft image of the surroundings, strongest at a glancing angle. Metal mirrors only how bright the sky is, or it turns grey.
  let turned = 1. - clamp(dot(n, v), 0., 1.); let graze = pow(turned, 5.); let seen = surroundings(world, reflect(-v, n), .22);
  c += mix(seen * (.04 + .5 * graze), colour * vec3f(1.2, .95, .75) * (.08 + 2.2 * dot(seen, vec3f(.3, .6, .1))), metal);
  let into = max(dot(-v, SUN), 0.);
  return c + vec3f(1., .46, .32) * smoothstep(-.25, .6, dot(n, SUN)) * graze * (.15 + 1.8 * into * into * into);
}
