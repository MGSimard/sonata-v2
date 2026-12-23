@group(1) @binding(0) var drawn: texture_multisampled_2d<f32>;
@group(1) @binding(1) var depths: texture_depth_multisampled_2d;
struct Settled { @location(0) c: vec4f, @location(1) share: vec4f }
/** Averages what stands still. An alpha of 2 marks what is drawn in every frame, and leaves the picture open there. */
@fragment fn settle(i: Screen) -> Settled {
  var c = vec4f(0.); var share = 0.;
  for (var k = 0; k < 4; k++) { let one = textureLoad(drawn, vec2i(i.at.xy), k); if (one.a < 1.5) { c += one; share += 1.; } }
  return Settled(c / 4., vec4f(share / 4.));
}
@fragment fn nearest(i: Screen) -> @location(0) vec4f {
  var depth = 0.;
  for (var k = 0; k < 4; k++) { if (textureLoad(drawn, vec2i(i.at.xy), k).a < 1.5) { depth = max(depth, textureLoad(depths, vec2i(i.at.xy), k)); } }
  return vec4f(depth);
}
