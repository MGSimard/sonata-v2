@group(1) @binding(0) var kept: texture_2d<f32>;
@group(1) @binding(1) var keptFacts: texture_2d<f32>;
@group(1) @binding(2) var keptDepth: texture_2d<f32>;
@group(1) @binding(3) var live: texture_2d<f32>;
@group(1) @binding(4) var liveDepth: texture_depth_multisampled_2d;
@fragment fn calm(i: Screen) -> Primed {
  let at = vec2i(i.at.xy); let c = textureLoad(kept, at, 0); let corner = i.at.xy - frame.below.xy; var over = vec4f(0.);
  if (all(corner >= vec2f(0.)) && all(corner < frame.below.zw)) { over = textureLoad(live, vec2i(corner), 0); }
  if (c.a + over.a == 0.) { discard; }
  var o = mirrored(i.uv, c, textureLoad(keptFacts, at, 0), textureLoad(keptDepth, at, 0).r);
  if (over.a > 0.) { o = Primed(o.c * (1. - over.a) + vec4f(toDisplay(over.rgb / over.a) * over.a, over.a), textureLoad(liveDepth, vec2i(corner), 0)); }
  return o;
}
