// What the piano mirrors and how its keys look in a Scene under the open sky.
const KEY_TINT = vec3f(.87, .85, 1.); const KEY_FLOOR = vec3f(.008, .007, .020); const KEY_MIRROR = vec3f(.058, .055, .069);
fn aligned(world: vec3f, smooth_: vec3f, n: vec3f, kind: f32) -> vec3f {
  let board = dot(n, LID); if (world.y <= .997 || world.z >= .1) { return n; }
  return normalize(mix(n, LID * sign(board), smoothstep(.97, .99, abs(board))));
}
/** The gilded frame and the strings between its struts, in the lid and the rim. Where they would be finer than a pixel, their average. */
fn mirroredStrings(hit: vec2f, across: f32, beyond: vec3f) -> vec3f {
  let fan = hit.x * (1. + .35 * hit.y) / .227; let strut = abs(fract(fan) - .5); let wide = across / .227;
  let inside = smoothstep(vec2f(-.662, -1.95), vec2f(-.587, -1.80), hit) * smoothstep(vec2f(.624, -.10), vec2f(.530, -.22), hit);
  let string = mix(.75 + .25 * sin(hit.x * 550.), .75, smoothstep(.002, .006, across));
  let plate = mix(vec3f(.25, .085, .034) * string, vec3f(.90, .34, .11), 1. - smoothstep(.07 - wide, .10 + wide, strut)) * gilt();
  return mix(beyond, plate * mix(.45, 1., smoothstep(-1.9, -.3, hit.y)), inside.x * inside.y);
}
fn metalLight(facing: f32, reflected: vec3f, spec: f32) -> vec3f { return .13 + .34 * facing + reflected + spec; }
fn plateLamp(p: vec3f, ray: vec3f) -> vec3f { return vec3f(0.); }
fn struck(c: vec3f, p: vec3f) -> vec3f { return HELD; }
