@group(1) @binding(0) var drawn: texture_multisampled_2d<f32>;
@group(1) @binding(1) var depths: texture_depth_multisampled_2d;
/** Averages what stands still. An alpha of 2 marks what is drawn in every frame, and leaves the picture open there. */
@fragment fn settle(i: Screen) -> @location(0) vec4f {
  var c = vec4f(0.);
  for (var k = 0; k < 4; k++) { let one = textureLoad(drawn, vec2i(i.at.xy), k); if (one.a < 1.5) { c += one / 4.; } }
  return c;
}
/** How much of each pixel it covers. */
@fragment fn cover(i: Screen) -> @location(0) vec4f {
  var share = 0.;
  for (var k = 0; k < 4; k++) { share += select(0., .25, textureLoad(drawn, vec2i(i.at.xy), k).a < 1.5); }
  return vec4f(share);
}
@fragment fn nearest(i: Screen) -> @location(0) vec4f {
  var depth = 0.;
  for (var k = 0; k < 4; k++) { if (textureLoad(drawn, vec2i(i.at.xy), k).a < 1.5) { depth = max(depth, textureLoad(depths, vec2i(i.at.xy), k)); } }
  return vec4f(depth);
}
