@group(1) @binding(0) var kept: texture_multisampled_2d<f32>;
@group(1) @binding(1) var keptFacts: texture_multisampled_2d<f32>;
@group(1) @binding(2) var keptDepth: texture_depth_multisampled_2d;
// The picture starts out empty, so where the water mirrors only sky there is nothing to write.
@fragment fn silent(i: Screen) -> Primed {
  let at = vec2i(i.at.xy); var c = vec4f(0.);
  for (var s = 0; s < 4; s++) { let one = textureLoad(kept, at, s); c += vec4f(unpacked(one.rgb), step(.1, one.a)) * .25; }
  if (c.a == 0.) { discard; }
  return mirrored(i.uv, c, vec4f(0.), textureLoad(keptDepth, at, 0));
}
@fragment fn lit(i: Screen) -> Primed {
  let at = vec2i(i.at.xy); var c = vec4f(0.); var facts = vec4f(0.);
  for (var s = 0; s < 4; s++) { facts += textureLoad(keptFacts, at, s) * .25; }
  if (facts.a == 0.) { discard; }
  for (var s = 0; s < 4; s++) { c += textureLoad(kept, at, s) * .25; }
  c.a = facts.a; facts.a = min(facts.a, facts.b * 3.2);
  return mirrored(i.uv, c, facts, textureLoad(keptDepth, at, 0));
}
