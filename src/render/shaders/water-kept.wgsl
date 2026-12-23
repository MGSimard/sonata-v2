@group(1) @binding(0) var kept: texture_2d<f32>;
@group(1) @binding(1) var keptFacts: texture_2d<f32>;
@group(1) @binding(2) var keptDepth: texture_2d<f32>;
@fragment fn calm(i: Screen) -> Primed {
  let at = vec2i(i.at.xy); let c = textureLoad(kept, at, 0); if (c.a == 0.) { discard; }
  return mirrored(i.uv, c, textureLoad(keptFacts, at, 0), textureLoad(keptDepth, at, 0).r);
}
