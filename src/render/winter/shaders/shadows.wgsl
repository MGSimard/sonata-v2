// Nothing that casts a shadow in the clearing moves, so its shadows are traced once from the real models onto a map of the ground.
// Red holds the warm light each spot loses, green the warm light it would have, blue the moonlight it loses, alpha the open sky it loses.
struct Light { toDepth: mat4x4f, into: vec4f, haze: vec4f }
@group(1) @binding(0) var<uniform> light: Light;
@group(1) @binding(1) var exact: sampler;
@group(1) @binding(2) var near: texture_depth_cube;
@group(1) @binding(3) var far: texture_depth_2d;
struct Plan { @builtin(position) at: vec4f, @location(0) world: vec3f }
@vertex fn plan(@location(0) position: vec3f) -> Plan { return Plan(vec4f(position.x / SPAN * 2., -position.z / SPAN * 2., 0., 1.), position); }
fn tap(i: i32, count: i32) -> vec2f { let a = f32(i) * 2.39996; return vec2f(cos(a), sin(a)) * sqrt((f32(i) + .5) / f32(count)); }
/** Distance along the axis of the cube's face, to this point and to whatever stands before it. */
fn look(d: vec3f) -> vec2f { let a = abs(d); return vec2f(max(a.x, max(a.y, a.z)), LAMP_NEAR / max(textureSampleLevel(near, exact, d, 0), 1e-6)); }
@fragment fn lampShadow(i: Plan) -> @location(0) vec4f {
  let d = i.world - LANTERN.xyz; let r = length(d); let lit = LANTERN.w * max(-d.y, 0.) / r / (r * r + .9); if (r > 14. || lit < 1e-5) { discard; }
  let side = normalize(cross(d, vec3f(0., 1., 0.)) + 1e-5); let up = normalize(cross(side, d));
  // Find what stands between, then blur by how far behind it this spot lies.
  let reach = min(.05 + r * .07, .5); var before = 0.; var found = 0.; var lost = 0.;
  for (var k = 0; k < 24; k++) { let t = tap(k, 24) * reach; let z = look(d + side * t.x + up * t.y); if (z.y < z.x - .02) { before += z.y / z.x; found += 1.; } }
  if (found > 0.) {
    let share = before / found; let soft = clamp(.085 * (1. - share) / share, .012, reach);
    for (var k = 0; k < 48; k++) { let t = tap(k, 48) * soft; let z = look(d + side * t.x + up * t.y); lost += step(z.y, z.x - .02) / 48.; }
  }
  // Far shadows dissolve.
  return vec4f(lit * lost * smoothstep(14., 8., r), lit, 0., 0.);
}
@fragment fn farShadow(i: Plan) -> @location(0) vec4f {
  let q = (light.toDepth * vec4f(i.world, 1.)).xyz; let p = vec3f(q.x * .5 + .5, .5 - q.y * .5, q.z); var before = 0.; var found = 0.; var lost = 0.; let haze = light.haze.x;
  for (var k = 0; k < 32; k++) { let z = textureSampleLevel(far, exact, p.xy + tap(k, 32) * min(.022, haze * .05), 0); if (z > p.z + .0006) { before += z; found += 1.; } }
  if (found > 0.) {
    // Crisp at a stone's foot, dissolving under the tall trees.
    let soft = clamp((before / found - p.z) * SUN_LONG * haze, .02, .8) / SPAN;
    for (var k = 0; k < 64; k++) { lost += step(p.z + .0006, textureSampleLevel(far, exact, p.xy + tap(k, 64) * soft, 0)) / 64.; }
  }
  return light.into * lost;
}
