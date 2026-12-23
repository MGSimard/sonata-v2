override SUNNY: bool = true;

@group(1) @binding(0) var picture: texture_2d<f32>;
@group(1) @binding(1) var glow: texture_2d<f32>;
@group(1) @binding(2) var core: texture_2d<f32>;
@group(1) @binding(3) var shafts: texture_2d<f32>;
@fragment fn finish(i: Screen) -> @location(0) vec4f {
  let sun = frame.sun; var shining = 0.;
  if (SUNNY) { shining = sun.z * clamp(dot(textureSampleLevel(core, edge, sun.xy, 0.).rgb, vec3f(.3333)) / 1.5, 0., 1.); }
  let drawn = textureLoad(picture, vec2i(i.at.xy), 0); var c = toLight(drawn.rgb) * mix(1., .80, shining);
  let bloom = textureSampleLevel(glow, edge, i.uv, 0.).rgb; let wrap = bloom * 3.2;
  c += mix(bloom, wrap / (1. + wrap * 1.9), clamp(drawn.a, 0., 1.));
  if (SUNNY) {
  let rays = textureSampleLevel(shafts, edge, i.uv, 0.).rgb * 5. * sun.z; c += rays / (1. + rays * .8) * vec3f(.95, .50, .52) * .085;
  let d = (i.uv - sun.xy) * vec2f(sun.w, 1.); let streak = exp(-abs(d.y) * 330.) * .55 + exp(-abs(d.y) * 65.) * .13;
  c += mix(vec3f(1., .72, .76), vec3f(.48, .50, 1.), smoothstep(.05, .7, abs(d.x))) * streak * shining / (1. + d.x * d.x * 9.);
  }
  c *= frame.counts.x;
  let over = max(c - .78, vec3f(0.)) / .22; c = min(c, vec3f(.78)) + .22 * (1. - exp(-over));
  return vec4f(toDisplay(c) + (screenHash(i.at.xy) - .5) / 255., 1.);
}
