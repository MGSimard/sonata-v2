@group(1) @binding(0) var shown: texture_2d<f32>;
@fragment fn show(i: Screen) -> @location(0) vec4f { return textureLoad(shown, vec2i(i.at.xy), 0); }
