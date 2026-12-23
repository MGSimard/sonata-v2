struct Primed { @location(0) c: vec4f, @builtin(frag_depth) depth: f32 }
/** What the water shows: the mirror image, lit by the music and as deep as it was, ready for the rest to be drawn over. */
fn mirrored(uv: vec2f, c: vec4f, facts: vec4f, depth: f32) -> Primed {
  var o = c.rgb;
  if (frame.counts.y > 0. && c.a > .01 && facts.r + facts.g + facts.a > 0. && depth > 0.) {
    let far = frame.counts.w / depth; var p = frame.eye.xyz + (frame.rayZ.xyz + frame.rayX.xyz * (uv.x * 2. - 1.) + frame.rayY.xyz * (1. - uv.y * 2.)) * far; p.y = -p.y;
    o = relit(c, facts, p, far);
  }
  return Primed(vec4f(toDisplay(o / max(c.a, .001)) * c.a, c.a), depth);
}
