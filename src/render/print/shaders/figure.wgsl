// The piano and the Pianist as a carver would want them: which way each point faces, how deep it lies, and which ink it takes.
const BLACK = 1.; const IVORY = 2.; const GOLD = 3.; const KEYS = 4.; const STRUCK = 5.;
@fragment fn traced(i: Solid) -> @location(0) vec4f {
  let n = normalize(i.N); let kind = i.finish.z; let mended = textureSample(porcelain, tiled, i.uv).b; let pale = dot(i.pigment, vec3f(.3, .5, .2));
  var which = BLACK;
  if (kind > 6.5) { which = select(IVORY, GOLD, i.glazed == 1u && mended < .5); }
  else if (i.finish.y > .5 || (kind > 3.5 && kind < 5.5)) { which = GOLD; }
  else if (pale > .3) { which = KEYS; }
  if (i.highlight > .15) { which = STRUCK; }
  return vec4f(dot(n, view.rayX.xyz), dot(n, view.rayY.xyz), (.5 - i.at.z) * 10., which);
}
