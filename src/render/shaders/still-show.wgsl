@group(1) @binding(0) var share: texture_2d<f32>;
@group(1) @binding(1) var keptDepth: texture_2d<f32>;
@group(2) @binding(0) var first: texture_2d<f32>;
@group(2) @binding(1) var second: texture_2d<f32>;
@group(2) @binding(2) var third: texture_2d<f32>;
fn whole(p: vec2i) -> f32 { return 1. / max(textureLoad(share, p, 0).r, .001); }
@fragment fn paint(i: Screen) -> @location(0) vec4f { let p = vec2i(i.at.xy); return textureLoad(first, p, 0) * whole(p); }
struct Stood { @location(0) c: vec4f, @builtin(frag_depth) depth: f32, @builtin(sample_mask) mask: u32 }
/** What stands still takes only its share of the samples. What is drawn in every frame fills the others. */
@fragment fn stand(i: Screen) -> Stood {
  let p = vec2i(i.at.xy); let filled = u32(round(textureLoad(share, p, 0).r * 4.)); if (filled == 0u) { discard; }
  return Stood(vec4f(0.), textureLoad(keptDepth, p, 0).r, (1u << filled) - 1u);
}
