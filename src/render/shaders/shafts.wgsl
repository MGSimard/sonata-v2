@group(1) @binding(0) var bright: texture_2d<f32>;
@fragment fn shafts(i: Screen) -> @location(0) vec4f {
  var sum = vec3f(0.); let sun = frame.sun.xy; let wide = vec2f(frame.sun.w, 1.);
  for (var k = 0; k < 64; k++) {
    let p = mix(i.uv, sun, (f32(k) + .5) / 64.); let inside = step(vec2f(0.), p) * step(p, vec2f(1.));
    let near = 1. - smoothstep(.035, .062, length((p - sun) * wide));
    if (near * inside.x * inside.y > 0.) { sum += min(textureSampleLevel(bright, edge, p, 0.).rgb, vec3f(24.)) * near; }
  }
  return vec4f(sum / 64. * exp(-length((i.uv - sun) * wide) * 2.6), 1.);
}
