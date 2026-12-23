// While the camera moves: everything near is in one multisampled picture, averaged here.
@group(1) @binding(0) var near: texture_multisampled_2d<f32>;
@group(1) @binding(1) var nearFacts: texture_multisampled_2d<f32>;
@group(1) @binding(3) var nearDepth: texture_depth_multisampled_2d;
@fragment fn silent(i: Screen) -> Composed {
  let pixel = vec2i(i.at.xy); var front = vec4f(0.); var object = 0.;
  for (var s = 0; s < 4; s++) { let one = textureLoad(near, pixel, s); front += vec4f(unpacked(one.rgb), step(.1, one.a)) * .25; object += (step(.1, one.a) * .2 + step(.5, one.a) * .8) * .25; }
  return composed(i, rayAt(i.uv), vec4f(shownAs(front), front.a), object, textureLoad(nearDepth, pixel, 0));
}
@fragment fn lit(i: Screen) -> Composed {
  let pixel = vec2i(i.at.xy); let ray = rayAt(i.uv); let depth = textureLoad(nearDepth, pixel, 0); var front = vec4f(0.); var facts = vec4f(0.); var object = 0.;
  for (var s = 0; s < 4; s++) { facts += textureLoad(nearFacts, pixel, s) * .25; }
  if (facts.a > 0.) {
    for (var s = 0; s < 4; s++) { front += textureLoad(near, pixel, s) * .25; }
    // Only blossom writes how sunlit it is, so that also says how much of what covers the pixel is petals.
    front.a = facts.a; facts.a = min(facts.a, facts.b * 3.2);
    let tree = step(.005 * front.a, facts.r + facts.g + facts.b);
    if (frame.counts.y > 0. && facts.g + facts.a > 0.) { let far = select(dot(TREE - frame.eye.xyz, frame.ahead.xyz), frame.counts.w / depth, depth > 0.); front = vec4f(relit(front, facts, frame.eye.xyz + ray * far, far), front.a); }
    front = vec4f(shownAs(front), front.a); object = front.a * mix(.2, 1., tree);
  }
  return composed(i, ray, front, object, depth);
}
