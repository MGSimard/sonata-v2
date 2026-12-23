fn climbing(p: vec3f) -> vec3f {
  var sum = vec3f(0.); let q = (p - TREE) / GROWN;
  for (var k = 0u; k < u32(music.counts.z); k++) {
    let sap = music.sap[k]; let behind = sap.y - (q.y - .22 * max(length(q.xz) - .6, 0.));
    if (behind < -.12 || sap.w == 0.) { continue; }
    let turn = atan2(q.z, q.x) + .35 * sin(q.y * 1.7 + sap.x * 3.); let off = atan2(sin(turn - sap.x), cos(turn - sap.x)); let wide = .34 + .25 * exp(-q.y * 1.2);
    sum += music.sapTint[k].rgb * sap.w * exp(-off * off / (wide * wide)) * smoothstep(-.12, .10, behind) * exp(-max(behind, 0.) / sap.z);
  }
  return sum;
}
fn relit(c: vec4f, facts: vec4f, p: vec3f, away: f32) -> vec3f {
  let lamp = textureSampleLevel(lamps, edge, (p - GRID_AT) * GRID_FIT / GRID_SIZE, 0.); let most = max(lamp.r, max(lamp.g, lamp.b)); let cover = max(c.a, .02);
  let f = facts / cover; let petals = clamp(f.a, 0., 1.); var add = vec3f(0.); var keep = 1.;
  if (most > .003 && petals > .01) {
    let lit_ = 1. - exp(-most * most * 1.8 - most * .3); keep = 1. - .86 * lit_ * petals;
    add = (lamp.rgb * (.10 + 1.05 * f.r * f.r) * (1. - .55 * f.g) * f.b * 1.6 + mix(lamp.rgb, vec3f(most), .55) * pow(f.r, 7.) * .9) * petals;
  }
  if (petals < .99 && f.g > 0.) {
    add += (vec3f(.060, .034, .040) * f.g * lamp.rgb * lamp.a * 8.) * (1. - petals);
    if (music.counts.z > 0.) { add += climbing(p) * f.r * 5.4 * (1. - petals); }
  }
  return c.rgb * keep + add * c.a * exp(-away * .0065);
}
