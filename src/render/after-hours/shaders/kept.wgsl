/** How much of the sun gets past the Pianist to a point of the room, blurred as in sunlit(). */
fn pastPianist(p: vec3f) -> f32 {
  let q = onPane(p); let r = .0015 + .024 * q.z; var lit = 0.;
  for (var i = 0; i < 9; i++) {
    let a = f32(i) * 2.39996; let tap = q.xy + vec2f(cos(a), sin(a)) * r * sqrt(f32(i) / 8.) / BEAM_SIZE.xy;
    lit += step(q.z - .005 / BEAM_SIZE.z, 1. - textureLoad(playerDepth, vec2i(clamp(tap * SUN_MAP, vec2f(0.), SUN_MAP - 1.)), 0));
  }
  return lit / 9.;
}
/** The room was kept in the evening, in the morning's shade and in its sun. The Pianist's shadow turns the sun back into shade. */
fn relit(evening: vec4f, shade: vec4f, sunny: vec4f, p: vec3f, at: vec2f) -> vec4f {
  if (room.dawn <= 0.) { return evening; }
  pixel = at; let dim = toLight(shade.rgb); let sun = toLight(sunny.rgb) - dim; var lit = 1.; if (max(sun.r, max(sun.g, sun.b)) > .0004) { lit = pastPianist(p); }
  let c = room.electric * toLight(evening.rgb) + room.dawn * (dim + sun * lit);
  return vec4f(toDisplay(c + sunShaft(view.eye.xyz, p - view.eye.xyz)), max(evening.a, sunny.a));
}
