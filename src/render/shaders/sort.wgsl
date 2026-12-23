// The blossom nearest first: a counting sort by distance into 1,024 buckets, in three steps.
struct Leaf { place: vec4f, facing: vec4f, light: vec4f }
@group(0) @binding(0) var<storage, read> leaves: array<Leaf>;
@group(0) @binding(1) var<storage, read_write> counts: array<atomic<u32>, 1024>;
@group(0) @binding(2) var<storage, read_write> slots: array<u32>;
@group(0) @binding(3) var<storage, read_write> out: array<u32>;
@group(0) @binding(4) var<uniform> eye: vec4f; // w: buckets a metre
@compute @workgroup_size(256) fn count(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= arrayLength(&slots)) { return; }
  let b = min(u32(distance(leaves[i].place.xyz * 1.5 + vec3f(-1.8, 0., -8.8), eye.xyz) * eye.w), 1023u);
  slots[i] = (b << 16u) | atomicAdd(&counts[b], 1u);
}
var<workgroup> sums: array<u32, 256>;
@compute @workgroup_size(256) fn add(@builtin(local_invocation_index) t: u32) {
  var own = array<u32, 4>(); var total = 0u;
  for (var k = 0u; k < 4u; k++) { own[k] = total; total += atomicLoad(&counts[t * 4u + k]); }
  sums[t] = total; workgroupBarrier();
  for (var step = 1u; step < 256u; step *= 2u) { let v = select(0u, sums[t - step], t >= step); workgroupBarrier(); sums[t] += v; workgroupBarrier(); }
  let before = sums[t] - total;
  for (var k = 0u; k < 4u; k++) { atomicStore(&counts[t * 4u + k], before + own[k]); }
}
@compute @workgroup_size(256) fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= arrayLength(&slots)) { return; }
  let s = slots[i]; out[atomicLoad(&counts[s >> 16u]) + (s & 65535u)] = i;
}
