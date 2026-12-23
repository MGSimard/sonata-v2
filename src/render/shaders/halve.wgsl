@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var smooth_: sampler;
struct Screen { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn screen(@builtin(vertex_index) i: u32) -> Screen { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return Screen(vec4f(p * 2. - 1., 0., 1.), vec2f(p.x, 1. - p.y)); }
@fragment fn halve(i: Screen) -> @location(0) vec4f { return textureSampleLevel(source, smooth_, i.uv, 0.); }
