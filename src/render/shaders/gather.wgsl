/** Leaves out what no view shows. The last gathering, which puts the light out, goes everywhere. */
override SEEN: bool = true;
@group(1) @binding(0) var gathered: texture_storage_3d<rgba16float, write>;
@group(1) @binding(1) var<storage, read> blocks: array<vec4u>;
var<workgroup> reach: array<atomic<u32>, 2>;
@compute @workgroup_size(4, 4, 4) fn gather(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_id) own: vec3u, @builtin(local_invocation_index) k_: u32) {
  let block = blocks[group.x].xyz; let id = block * 4u + own;
  if (SEEN && hidden(GRID_AT + (vec3f(block) * 4. + 2.) / GRID_FIT)) { return; }
  let p = GRID_AT + (vec3f(id) + .5) / GRID_FIT; var sum = vec3f(0.); let count = u32(music.counts.x);
  if (k_ < count) { let lamp = music.lamp[k_]; if (length(GRID_AT + (vec3f(block) * 4. + 2.) / GRID_FIT - lamp.xyz) < lamp.w * 2.5496 + 2.599 / GRID_FIT.x) { atomicOr(&reach[k_ >> 5u], 1u << (k_ & 31u)); } }
  workgroupBarrier();
  if (length((p - vec3f(-1.8, 7.2, -8.8)) / vec3f(12., 8.5, 11.)) > 1.15) { textureStore(gathered, id, vec4f(0.)); return; }
  for (var half = 0u; half < 2u; half++) { for (var bits = atomicLoad(&reach[half]); bits != 0u; bits &= bits - 1u) { let k = half * 32u + firstTrailingBit(bits);
    let lamp = music.lamp[k]; let d = (p - lamp.xyz) / lamp.w; let far = dot(d, d);
    if (far > 6.5) { continue; }
    let tint = music.lampTint[k]; var near = exp(-far * 2.);
    if (tint.w > 0.) { let left = textureSampleLevel(wind, tiled, p.xy * .23 + p.z * .31, 0.).r * 1.5 - .25 - far * .35 - tint.w + .35; near *= smoothstep(-.02, .05, left) * (1. + 2.2 * exp(-left * left * 160.)); }
    sum += tint.rgb * near;
  } }
  sum /= 1. + .20 * max(sum.r, max(sum.g, sum.b)); let lamps = sum.r + sum.g + sum.b;
  let awake = music.state.y; let front = music.state.x;
  if (awake > 0.) {
    let d = length(p - vec3f(TREE.x, 4., TREE.z)) + 2.2 * (textureSampleLevel(wind, tiled, p.xy * .09 + p.z * .05, 0.).r - .5) * 2.;
    let on = smoothstep(front, front - 1.2, d); let rim = (d - front + .5) / .75;
    let deep = textureSampleLevel(wind, tiled, p.xy * .13 + p.z * .07 + .4, 0.).g; let breath = .88 + .12 * sin(frame.eye.w * 1.1 - d * .55);
    sum += awake * on * breath * mix(vec3f(1.9, .16, .42), vec3f(2.8, .92, .78), smoothstep(.36, .66, deep)) * mix(.75, 1.25, smoothstep(14., 4., p.y));
    sum += awake * exp(-rim * rim) * vec3f(3.4, 1.25, 1.);
  }
  textureStore(gathered, id, vec4f(sum, lamps / max(sum.r + sum.g + sum.b, .0001)));
}
fn outside(centre: vec3f) -> bool {
  let m = transpose(frame.viewProj); let at = vec4f(centre, 1.); let r = 1.1;
  let a = m[3] + m[0]; let b = m[3] - m[0]; let c = m[3] + m[1]; let d = m[3] - m[1];
  return dot(a, at) < -r * length(a.xyz) || dot(b, at) < -r * length(b.xyz) || dot(c, at) < -r * length(c.xyz) || dot(d, at) < -r * length(d.xyz);
}
fn hidden(centre: vec3f) -> bool { return outside(centre) && outside(vec3f(centre.x, -centre.y, centre.z)); }
