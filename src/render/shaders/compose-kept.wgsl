// While the camera is parked: what stands still was kept, and the parts that move have a small picture of their own.
@group(1) @binding(0) var still: texture_2d<f32>;
@group(1) @binding(1) var stillDepth: texture_2d<f32>;
@group(1) @binding(3) var tree: texture_2d<f32>;
@group(1) @binding(4) var treeFacts: texture_2d<f32>;
@group(1) @binding(5) var treeDepth: texture_2d<f32>;
@group(1) @binding(6) var live: texture_2d<f32>;
@group(1) @binding(7) var liveDepth: texture_depth_multisampled_2d;
/** The kept tree, swayed by bending the picture of it. */
fn bent(uv: vec2f, ray: vec3f) -> vec2f {
  let far = dot(TREE + vec3f(0., 6., 0.) - frame.eye.xyz, frame.ahead.xyz); let p = frame.eye.xyz + ray * far; let t = frame.eye.w;
  let loose = .045 * smoothstep(2.7, 9., length(p.xz - TREE.xz) + max(p.y - 3., 0.)) * (.6 + .4 * sin(t * .23 + p.x * .12)) ;
  let b = vec3f(sin(t * .7 + p.x * .5 + p.y * .3), .45 * sin(t * .9 + p.z * .7 + p.x), cos(t * .6 + p.z * .45)) * loose
    + vec3f(sin(t * 1.7 + p.x * 9. + p.y * 7.), cos(t * 1.4 + p.y * 9. - p.x * 6.), 0.) * .006 ;
  return uv - vec2f(dot(b, frame.rayX.xyz) / dot(frame.rayX.xyz, frame.rayX.xyz), -dot(b, frame.rayY.xyz) / dot(frame.rayY.xyz, frame.rayY.xyz)) * .5 / far;
}
@fragment fn kept(i: Screen) -> Composed {
  let pixel = vec2i(i.at.xy); let ray = rayAt(i.uv);
  var front = textureLoad(still, pixel, 0); var depth = textureLoad(stillDepth, pixel, 0).r; let corner = i.at.xy - frame.rect.xy;
  if (all(corner >= vec2f(0.)) && all(corner < frame.rect.zw)) { front = textureLoad(live, vec2i(corner), 0); depth = textureLoad(liveDepth, vec2i(corner), 0); }
  front = vec4f(shownAs(front), front.a); var object = front.a * .2;
  let from_ = bent(i.uv, ray); var crown = textureSampleLevel(tree, edge, from_, 0.);
  if (crown.a > .003) {
    let near = textureLoad(treeDepth, clamp(vec2i(from_ * frame.size.xy), vec2i(0), vec2i(frame.size.xy) - 1), 0).r;
    let far = select(dot(TREE - frame.eye.xyz, frame.ahead.xyz), frame.counts.w / near, near > 0.);
    if (frame.counts.y > 0.) { crown = vec4f(relit(crown, textureSampleLevel(treeFacts, edge, from_, 0.), frame.eye.xyz + ray * far, far), crown.a); }
    crown = vec4f(shownAs(crown), crown.a);
    if (near <= depth) { crown *= 1. - front.a; front += crown; object += crown.a; } else { front = front * (1. - crown.a) + crown; object = object * (1. - crown.a) + crown.a; }
    depth = max(depth, near);
  }
  return composed(i, ray, front, object, depth);
}
