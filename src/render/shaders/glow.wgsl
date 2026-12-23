struct Step { texel: vec4f, tint: vec4f, wide: vec4f }
@group(1) @binding(0) var source: texture_2d<f32>;
@group(1) @binding(1) var wide: texture_2d<f32>;
@group(1) @binding(2) var<uniform> level: Step;
@fragment fn extract(i: Screen) -> @location(0) vec4f {
  var sum = vec3f(0.);
  for (var y = 0; y < 2; y++) { for (var x = 0; x < 2; x++) {
    let c = toLight(textureSampleLevel(source, edge, i.uv + (vec2f(f32(x), f32(y)) - .5) / 2. * level.texel.xy, 0.).rgb); let peak = max(c.r, max(c.g, c.b));
    sum += c * max(peak - .62, 0.) / max(peak, .001) / (1. + peak / 9.);
  } }
  return vec4f(sum / 4., 1.);
}
@fragment fn shrink(i: Screen) -> @location(0) vec4f {
  var c = textureSampleLevel(source, edge, i.uv, 0.).rgb * .125;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    c += textureSampleLevel(source, edge, i.uv + vec2f(f32(x), f32(y)) * level.texel.xy * .5, 0.).rgb * select(select(.0875, .1, x == 0 || y == 0), .125, x == 0 && y == 0);
  } }
  return vec4f(c, 1.);
}
@fragment fn grow(i: Screen) -> @location(0) vec4f {
  var c = vec3f(0.);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    c += textureSampleLevel(wide, edge, i.uv + vec2f(f32(x), f32(y)) * level.texel.xy, 0.).rgb * f32((2 - abs(x)) * (2 - abs(y))) / 16.;
  } }
  return vec4f(textureSampleLevel(source, edge, i.uv, 0.).rgb * level.tint.rgb + c * level.wide.rgb, 1.);
}
