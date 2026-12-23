@group(1) @binding(0) var depths: texture_depth_multisampled_2d;
const HEIGHT = 15.;
struct Flake { @builtin(position) at: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) c: vec3f }
@vertex fn flake(@builtin(vertex_index) i: u32, @location(0) one: vec4f) -> Flake {
  let time = night.state.w; let seed = one.w; let y = HEIGHT * (1. - fract(one.z + time * (.45 + .4 * seed) / HEIGHT));
  // Each flake drifts on its own lazy curl.
  let p = vec3f(one.x + .35 * sin(time * .5 + seed * 31.) + .22 * sin(y * .8 + seed * 11.), y, one.y + .35 * cos(time * .43 + seed * 23.) + .22 * cos(y * .7 + seed * 7.));
  let depth = (view.vp * vec4f(p, 1.)).w; let size = .006 * (.6 + .8 * seed); let corner = vec2f(f32(i & 1u) * 2. - 1., f32(i >> 1u) * 2. - 1.);
  // Never smaller than about a pixel. A flake that would be smaller keeps its light by growing dimmer instead.
  let pixels = size * frame.size.y * .5 / length(frame.rayY.xyz) / max(depth, .05); let shown = max(pixels, .9); let wide = size * shown / pixels;
  let seen = smoothstep(.8, 3., depth) * exp(-depth * .03) * min(1., pixels * pixels / (shown * shown) * 3.);
  return Flake(view.vp * vec4f(p + (normalize(view.rayX.xyz) * corner.x + normalize(view.rayY.xyz) * corner.y) * wide, 1.), corner, (skyglow() * .5 + nightsky() + lanternGlow(p) * 1.6) * seen);
}
fn falling(i: Flake) -> vec4f { return vec4f(toDisplay(i.c) * smoothstep(.1, .7, max(1. - length(i.p), 0.)), 0.); }
@fragment fn mirrored(i: Flake) -> @location(0) vec4f { return falling(i); }
/** Over the finished picture, behind whatever stands in front. */
@fragment fn drifting(i: Flake) -> @location(0) vec4f {
  if (textureLoad(depths, vec2i(i.at.xy), 0) > i.at.z) { discard; }
  return falling(i);
}
