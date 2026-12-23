// The same picture in up to three lights. The Scene's relit() mixes them into the light of the moment.
@fragment fn remix(i: Screen) -> @location(0) vec4f {
  let p = vec2i(i.at.xy); let depth = textureLoad(keptDepth, p, 0).r; if (depth == 0.) { return vec4f(0.); }
  let ray = view.rayZ.xyz + view.rayX.xyz * (i.uv.x * 2. - 1.) + view.rayY.xyz * (1. - i.uv.y * 2.); let full = whole(p);
  return relit(textureLoad(first, p, 0) * full, textureLoad(second, p, 0) * full, textureLoad(third, p, 0) * full, view.eye.xyz + ray * frame.counts.w / depth, i.at.xy);
}
