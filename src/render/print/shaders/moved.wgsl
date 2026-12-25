fn bezier(limb: i32, a: f32) -> vec2f {
  let p = print.limbs[limb * 3]; let q = print.limbs[limb * 3 + 1]; let b = 1. - a;
  return b * b * b * p.xy + 3. * b * b * a * p.zw + 3. * b * a * a * q.xy + a * a * a * q.zw;
}
fn spine(limb: i32, a: f32) -> vec2f {
  let wave = print.limbs[limb * 3 + 2]; let far = wave.x * (1. + print.clock.z * .9); let loose = select(pow(max(a, 0.), 1.35), .18 + a * a, limb == 0);
  let turn = wave.y * a - wave.z * print.clock.x + wave.w;
  return bezier(limb, a) + far * loose * vec2f(.25 * cos(turn), sin(turn));
}
fn beside(limb: i32, p: vec2f) -> vec2f {
  let t = normalize(spine(limb, p.x + .006) - spine(limb, p.x - .006));
  return spine(limb, p.x) + vec2f(-t.y, t.x) * p.y;
}
/** Where a point of the drawing is now. */
fn moved(p: vec2f, group: f32) -> vec2f {
  let time = print.clock.x;
  if (group > 9.5) {
    let part = i32(group + .5) - 10; let sunk = 1. - print.wake.x; let drift = vec2f(26. * sin(time * .11) + 70. * sunk, 12. * sin(time * .17) + 235. * sunk - print.life.x * (10. - 3. * sunk));
    if (part == 0 || part == 3) { return beside(0, p) + drift; }
    var e = p; let eye = print.roots[1];
    if (part == 2) { e += mix(vec2f(2.2, -1.4), vec2f(-2.6, 1.3), print.wake.z); }
    let arc = max(0., 1. - pow((e.x - 1.) / 13.5, 2.)); let low = 5.4 * arc;
    return beside(0, eye.xy + vec2f(e.x, clamp(e.y, mix(low, -6.2 * arc, print.wake.y), low)) * eye.zw) + drift;
  }
  if (group > 4.5) { return p + vec2f(30. * sin(time * .09), 5. * sin(time * .23 + p.x * .008) - 78. * (1. - print.wake.x) - 4. * print.life.x); }
  if (group > 3.5) { return p + vec2f(sin(time * .9 + p.x * .012 + p.y * .007), .5 * sin(time * 1.3 + p.x * .02)) * 2.6 * (1. + print.clock.z); }
  if (group > .5) { return p + vec2f(sin(time * .176 / group + group * 2.) * (10. + 9. * group), 0.) + vec2f(sin(time * .37 + p.y * .021 + p.x * .006), sin(time * .31 + p.x * .013)) * (1.2 + group); }
  return p;
}
