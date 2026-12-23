// The Stems that rise from the keys, the flare where they leave them, and their sparks.
struct Stem { key: vec4f, pressed: f32, released: f32, slot: f32, spare: f32 } // key: x, top, half width and a seed
@group(1) @binding(0) var<storage, read> stems: array<Stem>;
/** The far end of a key, just clear of the lip over the red felt. */
const BACK = .040;
/** How deep a Stem is, for its width. */
const DEPTH = .9;
const PAD = .045;
fn ahead(p: vec3f) -> f32 { return dot(p - view.eye.xyz, frame.ahead.xyz); }
/** Moves a point within the plane that faces the eye. */
fn aside(p: vec3f, by: vec2f) -> vec3f { return p + normalize(view.rayX.xyz) * by.x + normalize(view.rayY.xyz) * by.y; }

struct Light {
  @builtin(position) at: vec4f, @location(0) world: vec3f, @location(1) local: vec2f, @location(2) @interpolate(flat) stem: u32,
  @location(3) @interpolate(flat) flare: f32, // how bright the flare is, or 0 for the Stem itself
}
/** How long a Stem is and how high its foot has risen. Even a tap leaves a square, and while the key is down the foot stays on it. */
fn risen(s: Stem) -> vec2f { let t = frame.eye.w; let since = max(0., t - s.released); return vec2f(max(SPEED * (t - s.pressed - since), 2.2 * s.key.z), SPEED * since); }
@vertex fn stem(@builtin(vertex_index) vertex: u32, @builtin(instance_index) which: u32) -> Light {
  let s = stems[which]; let foot = vec3f(s.key.xy, BACK); let age = frame.eye.w - s.pressed; let grown = risen(s); let gone = Light(NOWHERE, foot, vec2f(0.), which, 0.);
  if (age < 0. || grown.y > FADE.y) { return gone; }
  if (vertex >= 8u) {
    let corner = vertex - 8u; let side = vec2f(select(1., -1., corner == 0u || corner == 3u), select(1., -1., corner < 2u));
    let strength = (1. - smoothstep(0., .22, frame.eye.w - s.released)) * (.8 + .75 * exp(-age * 6.)); if (strength <= 0.) { return gone; }
    // It faces the eye a little in front of the keys, so the glow spills over them rather than under.
    let local = side * vec2f(.16, .09); let p = aside(foot + vec3f(0., .003, 0.), local); let near = view.eye.xyz + (p - view.eye.xyz) * (1. - .07 / max(ahead(p), .2));
    return Light(view.vp * vec4f(near, 1.), near, local, which, strength);
  }
  // A box round the bar with room for its halo. The bar itself is traced inside it.
  let corner = vec3f(f32(vertex & 1u), f32((vertex >> 1u) & 1u), f32((vertex >> 2u) & 1u)) * 2. - 1.;
  let p = foot + vec3f(corner.x * (s.key.z + PAD), grown.y + select(grown.x + PAD, -PAD, corner.y < 0.), corner.z * (s.key.z * DEPTH + PAD));
  return Light(view.vp * vec4f(p, 1.), p, vec2f(0.), which, 0.);
}
fn hash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn noise(p: vec2f) -> f32 {
  let i = floor(p); let g = fract(p); let f = g * g * (3. - 2. * g); return mix(mix(hash(i), hash(i + vec2f(1., 0.)), f.x), mix(hash(i + vec2f(0., 1.)), hash(i + 1.), f.x), f.y);
}
fn bar(q: vec3f, size: vec3f) -> f32 { let r = min(size.x * .72, size.y); let d = abs(q) - size + r; return length(max(d, vec3f(0.))) + min(max(d.x, max(d.y, d.z)), 0.) - r; }
@fragment fn shining(i: Light) -> @location(0) vec4f {
  let s = stems[i.stem]; let tint = room.tint; let white = vec3f(1.);
  if (i.flare > 0.) {
    // White heat where the Stem leaves the key, a thin glint along the keys and light pooling over them.
    let f = i.local; let r = length(f); let glint = exp(-abs(f.y) / .0014) * exp(-abs(f.x) / .035); let ray = exp(-abs(f.x) / .0012) * exp(-abs(f.y) / .022);
    // The pool keeps to about the key itself, because a pressed key sits lower than its neighbours.
    let pool = exp(-length(f * vec2f(2.3, 1.5)) / .04) * step(f.y, 0.); let flicker = .92 + .08 * sin(frame.eye.w * 31. + s.key.w * 60.);
    let fades = (1. - smoothstep(.11, .16, abs(f.x))) * (1. - smoothstep(.06, .09, abs(f.y)));
    let light = white * (3.4 * exp(-r * r / (.0055 * .0055)) + .6 * glint) + tint * (1.2 * exp(-r / .016) + .3 * exp(-r / .045) + .4 * ray + .35 * glint + .32 * pool);
    return vec4f(light * i.flare * flicker * fades, 0.);
  }
  let grown = risen(s); let w = s.key.z; let size = vec3f(w, grown.x * .5, w * DEPTH); let middle = vec3f(s.key.x, s.key.y + grown.y + size.y, BACK);
  let eye = view.eye.xyz - middle; let toFace = i.world - view.eye.xyz; let ray = normalize(toFace); var t = length(toFace); let far = t + 2. * length(size + PAD); var closest = 1e3; var closestAt = t; var hit = false;
  for (var k = 0; k < 48; k++) {
    let d = bar(eye + ray * t, size); if (d < closest) { closest = d; closestAt = t; } if (d < 1e-4) { hit = true; break; }
    t += d * .85; if (t > far) { break; }
  }
  let q = eye + ray * closestAt; let height = grown.y + size.y + q.y;
  // High above the keys the light comes apart from the top down.
  let frayed = height + .12 * (noise(vec2f(q.x * 220. + q.z * 140., height * 40. - frame.eye.w * .7) + s.key.w * 17.) - .5); let fade = 1. - smoothstep(FADE.x, FADE.y, frayed);
  // The outline softens over about a pixel.
  let pixel_ = closestAt * length(view.rayY.xyz) * 2. * frame.size.w * 1.2; let inside = select(1. - smoothstep(0., pixel_, closest), 1., hit); let gap = max(closest, 0.);
  let halo = (.7 * exp(-gap / .005) + .3 * exp(-gap / .014) * (1. - smoothstep(.02, .043, gap))) * (1. - inside);
  let e = vec2f(.0004, -.0004); let n = normalize(e.xyy * bar(q + e.xyy, size) + e.yyx * bar(q + e.yyx, size) + e.yxy * bar(q + e.yxy, size) + e.xxx * bar(q + e.xxx, size));
  // Like glass lit from within, its edges burn brightest whichever way it is seen.
  let facing = abs(dot(n, ray)); let across = clamp(q.x / w, -1., 1.); let sheen = .86 + .14 * (1. - across * across);
  // Brightest at the foot while it still touches the key.
  let touch_ = select(0., exp(-(q.y + size.y) / .05), grown.y <= 0.);
  let fill = mix(tint, white, .5) * ((.95 + .3 * pow(1. - facing, 2.)) * sheen + .5 * touch_);
  let light = (fill + mix(tint, white, .75) * 1.5 * pow(1. - facing, 7.)) * inside + tint * halo;
  return vec4f(light * fade, .92 * inside * fade);
}

fn hash4(p: vec3f) -> vec4f { var q = fract(p.xyzx * vec4f(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
struct Spark { @builtin(position) at: vec4f, @location(0) local: vec2f, @location(1) @interpolate(flat) light: f32, @location(2) @interpolate(flat) star: f32 }
/** Seconds a key goes on giving off sparks after it is released. */
const AFTER = .15;
@vertex fn spark(@builtin(vertex_index) corner: u32, @builtin(instance_index) which: u32) -> Spark {
  let i = f32(which % SPARKS); let one = stems[which / SPARKS]; let now = frame.eye.w; let none = Spark(NOWHERE, vec2f(0.), 0., 0.); if (now < one.pressed) { return none; }
  let a = hash4(vec3f(i, one.slot, 3.1)); let burst = i < 36.; var life = .45 + .55 * a.x; var birth = one.pressed + .03 * a.y; var cycle = 0.;
  if (!burst) {
    // A steady plume while the key is down.
    life = 1.3 + 1.1 * a.x; let last = floor((min(one.released, 1e5) + AFTER - one.pressed) / life - a.y);
    cycle = min(floor((now - one.pressed) / life - a.y), last); birth = one.pressed + (cycle + a.y) * life; if (cycle < 0.) { return none; }
  }
  let age = now - birth; if (age < 0. || age > life) { return none; }
  let s = hash4(vec3f(i + 17. * cycle, one.slot, 9.7)); let seed = one.key.w * 40.; let foot = vec3f(one.key.x + (s.x - .5) * 2. * one.key.z, one.key.y + .002, BACK + (s.y - .5) * .01); let t = age / life;
  var p = foot;
  if (burst) {
    // Thrown off the key as it lands.
    p += normalize(vec3f((s.x - .5) * 1.6, .55 + s.y, (s.z - .5) * 1.2)) * (.2 + .4 * s.w) * (1. - exp(-age * 3.)) / 3. + vec3f(0., -.12 * age * age, 0.);
  } else {
    // Each key's sparks follow one curling wisp of two strands, wider and slower as they climb.
    let y = (.12 + .2 * s.z) * age * (1. - .3 * t); let strand = step(.6, s.y) * 2.1; let spread = .0015 + .045 * y;
    let sway = (.03 * sin(y * 10. + seed + strand - now * .55) + .012 * sin(y * 27. + seed * 2.3 + now * .9)) * smoothstep(0., .25, y);
    p += vec3f(sway + (s.w - .5) * spread * 2., y, .02 * sin(y * 8. + seed * 1.7 + strand) + (s.x - .5) * spread);
  }
  let star = step(.93, s.z); let twinkle = .45 + .55 * pow(.5 + .5 * sin(now * (7. + 14. * s.y) + s.x * 40.), 2.);
  // Each spark stays at least a pixel and a half across, and dims instead.
  let radius = (.0009 + .001 * s.w) * (1. + 2.4 * star); let pixels = radius * .5 * frame.size.y / length(view.rayY.xyz) / max(ahead(p), .05); let grow = max(1., 1.5 / max(pixels, .001));
  let light = smoothstep(0., .06, age) * (1. - smoothstep(select(.45, .2, burst), 1., t)) * twinkle * select(1., 1.4, burst) / (grow * grow);
  let local = (vec2f(f32(corner & 1u), f32(corner >> 1u)) * 2. - 1.) * select(2., 4., star > .5);
  return Spark(view.vp * vec4f(aside(p, local * radius * grow), 1.), local, light, star);
}
@fragment fn sparkling(i: Spark) -> @location(0) vec4f {
  let d = abs(i.local); let cross_ = i.star * (exp(-d.x * 9.) * exp(-d.y * 1.4) + exp(-d.y * 9.) * exp(-d.x * 1.4)) * .5;
  return vec4f(mix(room.tint, vec3f(1.), .55) * (exp(-dot(d, d) * 2.2) * 1.6 + cross_) * i.light, 0.);
}

struct Mote { @builtin(position) at: vec4f, @location(0) local: vec2f, @location(1) @interpolate(flat) light: f32 }
/** Dust in the sun. The air moves slowly across the shaft, and a speck goes dark when it crosses a shadow. */
@vertex fn dust(@builtin(vertex_index) corner: u32, @builtin(instance_index) which: u32) -> Mote {
  let id = f32(which); let seed = hash4(vec3f(id, 5.3, 1.7)).xyz; let now = frame.eye.w; let phase = id + now * (.24 + .11 * seed.z); let deep = .14 + 5.5 * seed.z + .066 * sin(phase);
  let y = fract(seed.y - now * (.003 + .004 * seed.x)); let x = (seed.x - .5) * .43 + .055 * sin(phase * .83); let p = GLASS + vec3f(x, y * BEAM_SIZE.y + .042 * cos(phase), 0.) - deep * MORNING;
  let far = ahead(p); let size = fract(id * .618034); let wide = clamp((2.2 + 5. * size * size) / max(.2, far), 1.5, 7.);
  let light = sunshine(onPane(p)) * room.dawn * (.21 + .62 * size * size) * (.72 + .28 * sin(phase * 2.)) * smoothstep(.12, .5, far) * (1. - smoothstep(.065, .105, abs(x)));
  let local = vec2f(f32(corner & 1u), f32(corner >> 1u)) * 2. - 1.; var at = view.vp * vec4f(p, 1.); at += vec4f(local * wide * frame.size.zw * at.w, 0., 0.);
  return Mote(select(at, NOWHERE, light <= 0. || far <= 0.), local, light);
}
@fragment fn mote(i: Mote) -> @location(0) vec4f { return vec4f(vec3f(1., .82, .53) * i.light * exp(-4. * dot(i.local, i.local)), 0.); }
