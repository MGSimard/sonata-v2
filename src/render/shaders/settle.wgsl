// One more frame of a parked picture, averaged from its samples and blended into what was kept.
@group(1) @binding(0) var drawn: texture_multisampled_2d<f32>;
@group(1) @binding(1) var drawnFacts: texture_multisampled_2d<f32>;
@group(1) @binding(2) var drawnDepth: texture_depth_multisampled_2d;
struct Settled { @location(0) c: vec4f, @location(1) facts: vec4f }
fn average(at: vec2i) -> Settled {
  var c = vec3f(0.); var facts = vec4f(0.); var petals = 0.;
  for (var s = 0; s < 4; s++) { let f = textureLoad(drawnFacts, at, s); c += textureLoad(drawn, at, s).rgb * f.a * .25; facts += f * .25; petals += min(f.a, f.b * 3.2) * .25; }
  return Settled(vec4f(c, facts.a), vec4f(facts.rgb, petals));
}
@fragment fn settle(i: Screen) -> Settled { return average(vec2i(i.at.xy)); }
@fragment fn settleSolid(i: Screen) -> @location(0) vec4f { return average(vec2i(i.at.xy)).c; }
@fragment fn depth(i: Screen) -> @location(0) vec4f { return vec4f(textureLoad(drawnDepth, vec2i(i.at.xy), 0), 0., 0., 1.); }
