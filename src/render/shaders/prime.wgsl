@group(1) @binding(0) var kept: texture_2d<f32>;
@group(1) @binding(1) var keptDepth: texture_2d<f32>;
struct Primed { @location(0) c: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn prime(i: Screen) -> Primed {
  let p = vec2i(i.at.xy) + vec2i(frame.rect.xy);
  return Primed(textureLoad(kept, p, 0), textureLoad(keptDepth, p, 0).r);
}
