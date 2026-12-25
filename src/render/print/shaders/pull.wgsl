// Pulls the print: every ink lets the paper's light through, less of it where the block was worn, wet or grained.
@group(1) @binding(0) var sheet: texture_2d<f32>;
@group(1) @binding(1) var inks: texture_2d<f32>;
@fragment fn pulled(i: Screen) -> @location(0) vec4f {
  let paper = textureLoad(sheet, vec2i(i.at.xy), 0); let root = textureSampleLevel(inks, edge, i.uv, 0.).rgb; let through = root * root;
  let dark = 1. - dot(through, vec3f(.3, .5, .2)); let load = 1. - .20 * paper.g - .26 * (paper.b - .5) - .20 * paper.a;
  return vec4f(toDisplay(print.paper.rgb * (1. + .13 * (paper.r - .5) * (1. - .55 * dark)) * pow(max(through, vec3f(.002)), vec3f(load))), 1.);
}
