fn forestLight(p: vec3f, n: vec3f, base: vec3f, access: f32) -> vec3f {
  let sky = smoothstep(-.55, .85, n.y); let edge_ = smoothstep(.12, .53, base.g) * pow(1. - abs(dot(n, normalize(view.eye.xyz - p))), 2.);
  let fill = skyglow() * (.24 + .61 * sky) * mix(.6, 1., access) + skyglow() * exp(-max(0., p.y) * 1.35);
  let key = vec3f(.075, .099, .17) * max(0., dot(KEY, n)) * mix(.27, 1., access);
  return atmosphere(toDisplay(base * (fill + key + lanternLight(p, n) * (1. + 2.5 * edge_)) + skyglow() * access * (edge_ * .39 + .06 * sky)), p - view.eye.xyz);
}
