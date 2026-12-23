// The room's fixed light, made once while it loads.
struct Away { @builtin(position) at: vec4f, @location(0) world: vec3f }
@vertex fn fromLamp(@location(0) position: vec3f) -> Away { return Away(view.vp * vec4f(position, 1.), position); }
@fragment fn away(i: Away) -> @location(0) vec4f { return vec4f(distance(i.world, view.eye.xyz)); }

@group(1) @binding(0) var photographed: texture_2d<f32>;
/** The sides of a cube are held mirrored. */
@fragment fn turned(i: Screen) -> @location(0) vec4f { let wide = i32(textureDimensions(photographed).x); return textureLoad(photographed, vec2i(wide - 1 - i32(i.at.x), i32(i.at.y)), 0); }

@group(1) @binding(0) var surfaces: texture_cube<f32>;
@group(1) @binding(1) var gathered: texture_storage_3d<rgba16float, write>;
fn axis(i: u32) -> vec3f { var a = vec3f(0.); a[i % 3u] = select(-1., 1., i < 3u); return a; }
/** What reaches each place in the room from its lit surfaces, on six sides. A texel of the measured room stands for a small patch, and its alpha says how far away that is. */
@compute @workgroup_size(4, 4, 4) fn gather(@builtin(global_invocation_id) id: vec3u) {
  let cells = vec3u(BOUNCE); if (any(id >= cells * vec3u(6u, 1u, 1u))) { return; }
  let normal = axis(id.x / cells.x); let p = mix(LOW, HIGH, (vec3f(f32(id.x % cells.x), vec2f(id.yz)) + .5) / BOUNCE); var total = vec3f(0.); var weight = 0.;
  for (var side = 0u; side < 6u; side++) {
    let a = axis(side);
    for (var k = 0; k < 100; k++) {
      let uv = (vec2f(f32(k % 10), f32(k / 10)) + .5) * .2 - 1.; let out = a + uv.x * abs(a.zxy) + uv.y * abs(a.yzx); let inverse = inverseSqrt(dot(out, out)); let dir = out * inverse;
      let lit = textureSampleLevel(surfaces, edge, dir, 4.); let delta = PHOTO + lit.a * dir - p; let r2 = dot(delta, delta); let near = inverseSqrt(r2 + .01);
      let area = lit.a * lit.a * inverse * inverse * inverse; let w = max(dot(delta, normal), 0.) * near * max(dot(delta, dir), 0.) * near * area / (r2 + .03 * area + .01);
      total += lit.rgb * w; weight += w;
    }
  }
  textureStore(gathered, id, vec4f(total / max(weight, .01), 1.));
}

@group(1) @binding(0) var field: texture_storage_3d<rgba8unorm, write>;
/** The cove's light around the piano along each axis, as square roots, and how much of the bulb a face sees: one looking up, then one that faces the lamp. */
@compute @workgroup_size(4, 4, 4) fn aroundPiano(@builtin(global_invocation_id) id: vec3u) {
  let cells = vec3u(PIANO_GRID); if (any(id >= cells)) { return; }
  let half_ = cells.x / 2u; let p = PIANO_LOW + PIANO_SIZE * (vec3f(f32(id.x % half_), vec2f(id.yz)) + .5) / vec3f(f32(half_), PIANO_GRID.yz); let up = id.x < half_; let way = select(-1., 1., up);
  let strip = vec3f(coveOpen(p, vec3f(way, 0., 0.)).r, coveOpen(p, vec3f(0., way, 0.)).r, coveOpen(p, vec3f(0., 0., way)).r);
  textureStore(field, id, vec4f(sqrt(strip), lampVisibility(p, select(normalize(LAMP - p), vec3f(0., 1., 0.), up))));
}
/** Gives a texel of a light map that no surface reached the light of those around it, for the tips of charts. Every surface leaves more than 0 in the last number of its map. */
override SOFT: bool = false;
fn reached(light: vec4f) -> bool { return select(light.g, light.a, SOFT) > 0.; }
@fragment fn patched(i: Screen) -> @location(0) vec4f {
  let at = vec2i(i.at.xy); let own = textureLoad(photographed, at, 0); if (reached(own)) { return own; }
  var sum = vec4f(0.); var count = 0.;
  for (var k = 0; k < 9; k++) { let near = textureLoad(photographed, at + vec2i(k % 3, k / 3) - 1, 0); if (reached(near)) { sum += near; count += 1.; } }
  return sum / max(count, 1.);
}
