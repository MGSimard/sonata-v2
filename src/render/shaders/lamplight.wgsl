fn lamplight(n: vec3f, v: vec3f, l: vec3f, colour: vec3f, base: vec3f, specular: vec3f, rough: f32) -> vec3f {
  let h = normalize(l + v); let nl = clamp(dot(n, l), 0., 1.); let nv = clamp(dot(n, v), 0., 1.); let nh = clamp(dot(n, h), 0., 1.); let vh = clamp(dot(v, h), 0., 1.);
  let a = rough * rough; let a2 = a * a; let f = specular + (1. - specular) * exp2((-5.55473 * vh - 6.98316) * vh);
  let masked = .5 / max(nl * sqrt(a2 + (1. - a2) * nv * nv) + nv * sqrt(a2 + (1. - a2) * nl * nl), 1e-6); let d = nh * nh * (a2 - 1.) + 1.;
  return colour * nl * (base + f * masked * a2 / (d * d)) / 3.14159265;
}
