diagnostic(off, derivative_uniformity);
struct Frame {
  viewProj: mat4x4f,
  eye: vec4f,      // w: time
  rayX: vec4f, rayY: vec4f, rayZ: vec4f, // from the middle of the picture to its right and top edges, and to the middle itself
  size: vec4f,     // pixels, then one pixel
  sun: vec4f,      // where on screen, how visible, aspect
  rect: vec4f,     // the part of the screen the moving parts can cover
  counts: vec4f,   // exposure, whether the music shows, unused, near plane
  jitter: vec4f,   // which of a parked picture's frames this is
  ahead: vec4f,    // the way the lens points, which is not the middle of the picture while the Overlay piano covers some of it
  below: vec4f,    // the part of the screen their mirror image can cover
}
struct View { vp: mat4x4f, eye: vec4f, rayX: vec4f, rayY: vec4f, rayZ: vec4f }
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> view: View;
@group(0) @binding(3) var tiled: sampler;
@group(0) @binding(4) var edge: sampler;
fn toLight(c: vec3f) -> vec3f { return pow(max(c, vec3f(0.)), vec3f(2.2)); }
fn toDisplay(c: vec3f) -> vec3f { return pow(max(c, vec3f(0.)), vec3f(1. / 2.2)); }
fn screenHash(p: vec2f) -> f32 { return fract(52.982 * fract(dot(p, vec2f(.06711, .00584)))); }
struct Screen { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn screen(@builtin(vertex_index) i: u32) -> Screen {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Screen(vec4f(p * 2. - 1., 0., 1.), vec2f(p.x, 1. - p.y));
}
