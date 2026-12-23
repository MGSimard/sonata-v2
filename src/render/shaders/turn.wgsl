@group(1) @binding(0) var photographed: texture_2d<f32>;
/** The sides of a cube are held mirrored. */
@fragment fn turned(i: Screen) -> @location(0) vec4f { let wide = i32(textureDimensions(photographed).x); return textureLoad(photographed, vec2i(wide - 1 - i32(i.at.x), i32(i.at.y)), 0); }
