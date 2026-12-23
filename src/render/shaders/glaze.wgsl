@group(0) @binding(0) var carving: texture_2d<f32>;
@group(0) @binding(1) var gold: texture_2d<f32>;

@vertex fn corner(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i & 1) * 4 - 1, f32(i >> 1) * 4 - 1, 0, 1);
}

// The carving's file holds one slope above the other.
@fragment fn glaze(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let p = vec2u(at.xy);
  return vec4f(textureLoad(carving, p, 0).r, textureLoad(carving, p + vec2u(0, textureDimensions(gold).y), 0).r, textureLoad(gold, p, 0).rg);
}
