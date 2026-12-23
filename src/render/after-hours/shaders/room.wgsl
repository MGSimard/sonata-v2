// The light in the listening room: the lamp, the cove, the shelf strips and the window, which holds a little night, or the sun during the awakening.
// Lights are linear. Pictures hold display values here, and their alpha says how much of the glow wraps around what they show.
struct Room {
  tint: vec3f,   // the colour of every Stem
  dawn: f32,     // how far the sun has risen
  electric: f32, // how much of the lamps is left
  survey: f32,   // whether surfaces are only measured, for the light they bounce
  map: vec2f,    // how many texels the light map has, while it is made
  sun: f32,      // how much of the sun itself gets in
  air: f32,      // whether the dust in the sun shows
}
@group(0) @binding(2) var<uniform> room: Room;
@group(0) @binding(5) var evening: texture_cube<f32>;
@group(0) @binding(6) var morning: texture_cube<f32>;
@group(0) @binding(7) var bulbDepth: texture_cube<f32>;
@group(0) @binding(8) var sunDepth: texture_depth_2d;
@group(0) @binding(9) var playerDepth: texture_depth_2d;
@group(0) @binding(10) var eveningBounce: texture_3d<f32>;
@group(0) @binding(11) var morningBounce: texture_3d<f32>;
@group(0) @binding(12) var exact: sampler;

/** Where this pixel lies in the picture. Every fragment shader sets it first. */
var<private> pixel: vec2f;
const NOWHERE = vec4f(2., 2., 2., 1.);

/** Where a point in the sun's shaft came through the glass, and how far behind the glass it lies. All three run from 0 to 1. */
fn onPane(p: vec3f) -> vec3f { let depth = GLASS.z - p.z; return vec3f(p.xy - GLASS.xy + depth * MORNING.xy, depth) / BEAM_SIZE + vec3f(.5, 0., 0.); }
/** Whether the room and the Pianist leave the way back to the glass clear. */
fn sunshine(q: vec3f) -> f32 {
  if (any(q < vec3f(0.)) || any(q > vec3f(1.))) { return 0.; }
  let at = vec2i(min(q.xy * SUN_MAP, SUN_MAP - 1.));
  return step(q.z, 1. - max(textureLoad(sunDepth, at, 0), textureLoad(playerDepth, at, 0)));
}
fn sunlit(p: vec3f, n: vec3f) -> f32 {
  let q = onPane(p + n * .004); if (abs(q.x - .5) > .39 || q.y > 1. || q.z <= 0.) { return 0.; }
  // The sun's disc blurs the edge farther into the room.
  let r = .0015 + .024 * q.z; var lit = 0.;
  for (var i = 0; i < 9; i++) {
    let a = f32(i) * 2.39996; let d = vec2f(cos(a), sin(a)) * r * sqrt(f32(i) / 8.);
    // Each tap moves along the surface it lights.
    lit += sunshine(q + vec3f(d, dot(d, n.xy) / max(.12, dot(n, MORNING)) - .005) / BEAM_SIZE);
  }
  return lit / 9.;
}
/** Dust in the sun, along the part of a line of sight that lies in the shaft. */
fn sunShaft(eye: vec3f, toSurface: vec3f) -> vec3f {
  if (room.dawn * room.air <= 0.) { return vec3f(0.); }
  let from_ = onPane(eye); let delta = onPane(eye + toSurface) - from_;
  // Only the part between the shaft's sides holds dust.
  let slope = select(delta, vec3f(1e-5), abs(delta) < vec3f(1e-5)); let low = (vec3f(.18, .035, 0.) - from_) / slope; let high = (vec3f(.82, .94, 1.) - from_) / slope;
  let near = min(low, high); let far = max(low, high); let start = max(0., max(near.x, max(near.y, near.z))); let end = min(1., min(far.x, min(far.y, far.z))); if (end <= start) { return vec3f(0.); }
  // Sixteen steps across the whole width of the shaft, and as many of them as this part is long.
  let steps = clamp(ceil(16. * (end - start) / (min(1., far.x) - max(0., near.x))), 1., 16.);
  let offset = fract(screenHash(pixel) + frame.jitter.x * .618034); var density = 0.;
  for (var i = 0.; i < steps; i += 1.) {
    let q = from_ + delta * mix(start, end, (i + offset) / steps);
    let veil = (1. - smoothstep(.12, .32, abs(q.x - .5))) * (1. - .74 * q.z) * smoothstep(.035, .25, q.y) * (1. - smoothstep(.84, .94, q.y));
    density += sunshine(q) * veil * (.78 + .15 * sin(51. * q.y + q.x * 8.) + .07 * cos(183. * q.y));
  }
  let forward = max(0., dot(normalize(toSurface), normalize(MORNING))); let air = length(toSurface) * (end - start) * density / steps;
  return room.dawn * vec3f(.223, .107, .034) * (1. - exp(-air * (.93 + .8 * pow(forward, 6.))));
}
fn atmosphere(c: vec3f, fromEye: vec3f) -> vec3f {
  if (room.dawn <= 0.) { return c; }
  return toDisplay(toLight(c) + sunShaft(view.eye.xyz, fromEye));
}

fn bulb() -> vec3f { return BULB * room.electric; }
const TURN = mat2x2f(-.73737, .67549, -.67549, -.73737);
/** How much of the lamp's bulb a surface sees past the furniture. Shadows soften away from what casts them. */
fn lampVisibility(p: vec3f, n: vec3f) -> f32 {
  if (room.electric <= 0.) { return 1.; }
  let delta = p - LAMP; let dist = length(delta); if (dist < .19) { return 1.; }
  let ray = delta / dist; if (dot(n, ray) >= 0.) { return 0.; }
  let tangent = normalize(cross(ray, select(vec3f(1., 0., 0.), vec3f(0., 1., 0.), abs(ray.y) < .93))); let bitangent = cross(ray, tangent);
  // Search both sides of an edge. A single sample in the middle leaves the lit half of the soft edge sharp.
  var tap = vec2f(1., 0.); var spread = .004; let slope = max(.22, -dot(ray, n));
  for (var i = 0; i < 8; i++) {
    let offset = (tap.x * tangent + tap.y * bitangent) * (.013 * f32(i)); let hit = textureSampleLevel(bulbDepth, exact, ray + offset, 0.).r;
    let receiver = dist * (1. + dot(offset, n) / slope);
    if (hit > .01 && receiver > hit) { spread = max(spread, .104 * (1. / max(hit, .24) - 1. / receiver)); }
    tap = TURN * tap;
  }
  spread = min(spread, .12); var lit = 0.; let bias = .003 + .003 * dist;
  let rotation = 6.283185 * fract(dot(floor(ray * 640.), vec3f(.06711, .00584, .317))); tap = vec2f(cos(rotation), sin(rotation));
  for (var i = 0; i < 20; i++) {
    let offset = (tap.x * tangent + tap.y * bitangent) * spread * sqrt((f32(i) + .5) / 20.); let hit = textureSampleLevel(bulbDepth, exact, ray + offset, 0.).r;
    let receiver = dist * (1. + dot(offset, n) / slope);
    lit += select(smoothstep(receiver - 2. * bias, receiver - bias, hit), 1., hit < .01); tap = TURN * tap;
  }
  return lit / 20.;
}
/** The shade lets the bulb's light out below and above, and a third of it through the linen. */
fn transmission(vertical: f32) -> f32 { return mix(.31, 1., max(1. - smoothstep(-.56, -.40, vertical), smoothstep(.70, .82, vertical))); }
fn lampLight(p: vec3f, n: vec3f, visibility: f32) -> vec3f {
  let d = LAMP - p; let r2 = dot(d, d); let l = d * inverseSqrt(max(r2, .00001));
  return bulb() * transmission(-l.y) * visibility * max(dot(n, l), 0.) / (r2 + .02);
}

// The furniture against the walls as plain solids, a centimetre inside the real pieces. They shade the cove's wash and the light bounced round the room.
fn solidBox(p: vec3f, size: vec3f) -> f32 { let q = abs(p) - size; return length(max(q, vec3f(0.))) + min(max(q.x, max(q.y, q.z)), 0.); }
fn solidDisc(p: vec3f, radius: f32, bottom: f32, top: f32) -> f32 {
  let d = vec2f(length(p.xz) - radius, abs(p.y - .5 * (bottom + top)) - .5 * (top - bottom)); return min(max(d.x, d.y), 0.) + length(max(d, vec2f(0.)));
}
fn entryFurniture(p: vec3f) -> f32 {
  let c = p - CONSOLE_AT; let d = min(solidBox(c - vec3f(0., .736, 0.), CONSOLE_TOP), solidDisc(vec3f(c.x, c.y, abs(c.z) - CONSOLE_LEG), .11, 0., .72));
  // The frame's mouldings stand 46 mm off the wall round a recessed mount.
  let f = p - FRAME_AT; return min(d, max(solidBox(f, vec3f(.022, FRAME_HALF - .005)), -solidBox(f, vec3f(.1, FRAME_HALF - .045))));
}
fn seatFurniture(p: vec3f) -> f32 {
  let t = p - TEA_AT; var d = min(solidDisc(t, TEA_RADIUS - .01, .5, .535), solidDisc(t, .02, 0., .5));
  let l = p - TABLE_AT; d = min(d, min(solidDisc(l, TABLE_RADIUS - .01, TABLE_TOP - .04, TABLE_TOP - .005), solidDisc(l, TABLE_BASE, 0., TABLE_TOP)));
  // The banquette: a tall back round the outside of the arc and the seat inside it.
  let r = p.xz - SEAT_AT; let radius = length(r); let beyond = max(abs(atan2(-r.x, r.y) - SEAT_ARC.x) - SEAT_ARC.y, 0.) * radius;
  let back = max(max(radius - SEAT_RADIUS + .01, SEAT_RADIUS - .24 - radius), abs(p.y - .44) - .44);
  let cushion = max(max(radius - SEAT_RADIUS + .2, SEAT_RADIUS - SEAT_DEPTH + .01 - radius), abs(p.y - .21) - .21);
  let banquette = min(back, cushion); return min(d, select(banquette, length(vec2f(beyond, max(banquette, 0.))), beyond > 0.));
}
/** Distance to the furniture, or `limit` if that is nearer. The two groups are only measured where they could be. */
fn furniture(p: vec3f, limit: f32) -> f32 {
  var d = limit;
  if (max(ENTRY_FROM - p.x, max(p.y - ENTRY_TOP, abs(p.z - CONSOLE_AT.z) - ENTRY_HALF)) < limit) { d = min(d, entryFurniture(p)); }
  if (max(p.y - .88, max(abs(p.x - SEAT_AT.x), abs(p.z - SEAT_AT.y)) - SEAT_RADIUS) < limit) { d = min(d, seatFurniture(p)); }
  return d;
}
/** How much of the way from a surface to a point of light is clear of the furniture, with a soft edge. */
fn furnitureShadow(p: vec3f, to: vec3f) -> f32 {
  let way = to - p; let far = length(way); let d = way / far; var lit = 1.; var t = .03;
  for (var i = 0; i < 16; i++) {
    let h = furniture(p + d * t, max(.3, t * lit / 3.5 + .0001)); lit = min(lit, 3.5 * h / t); t += clamp(h, .012, .3);
    if (lit < .01 || t > far) { break; }
  }
  return clamp(lit, 0., 1.);
}
/** How much of the room's bounced light reaches a surface past the furniture beside it. */
fn furnitureShade(p: vec3f, n: vec3f) -> f32 {
  var hidden = 0.;
  for (var i = 0; i < 4; i++) { let h = .04 + .12 * f32(i * i); hidden += (1. - .3 * f32(i)) * (h - clamp(furniture(p + n * h, h), 0., h)) / h; }
  return clamp(1. - .36 * hidden, .12, 1.);
}

/** `from` points to where the light comes from, as long as it is bright: its dot with a normal is the light on that surface. The rest says where the slot is, for its shadows. */
struct Wash { from_: vec3f, lines: f32, centre: vec3f, along: vec3f }
/** The cove's glowing slot, one straight piece after another, each sent down and toward its wall. */
fn coveWash(p: vec3f, n: vec3f) -> Wash {
  var o = Wash(vec3f(0.), 0., vec3f(0.), vec3f(0.));
  for (var i = 0; i < COVES; i++) {
    let a = COVE_A[i]; let u = COVE_U[i].xyz; let d = a.xyz - p; let long = COVE_U[i].w; let t = dot(d, u); let c = dot(d, d); let h = max(c - t * t, 1e-4);
    let r0 = sqrt(max(c, .0001)); let r1 = sqrt(max(long * long + 2. * t * long + c, .0001));
    let e = (d * ((long + t) / r1 - t / r0) - u * ((t * long + c) / r1 - c / r0)) / h; let facing = dot(n, e);
    // The slot faces down and a little toward its wall, judged from its nearest point.
    let q = a.xyz + u * clamp(-t, 0., long); let toSlot = q - p; let far = length(toSlot); let aim = max(dot(-toSlot / far, COVE_AIM[i]), 0.);
    let spill = 1. - smoothstep(.18, 1.45, max(dot(toSlot, COVE_WALL[i]), 0.)); let bright = a.w * step(0., facing) * aim * sqrt(aim) * mix(.18, 1., spill); let line = bright * facing;
    // The washed wall sends some of the light back up across the ceiling, brightest just over the slot.
    o.from_ += bright * e - vec3f(0., .5 * a.w * step(n.y, 0.) * exp(-far * 2.2), 0.); o.lines += line; o.centre += line * q; o.along += line * COVE_DIR[i];
  }
  return o;
}
fn coveSent(p: vec3f, n: vec3f, sum: f32) -> vec3f {
  // The top few centimetres of wood catch the light bouncing off the slot.
  let top = exp(-max(CEILING - p.y, 0.) * 22.) * (1. - abs(n.y)); return COVE_LIGHT * (sum + 9. * top * max(1. - smoothstep(-1.1, -.9, p.z), smoothstep(4., 4.3, p.x)));
}
/** The cove without the furniture's shadows, which never reach the piano. */
fn coveOpen(p: vec3f, n: vec3f) -> vec3f { return coveSent(p, n, dot(n, coveWash(p, n).from_)); }
/** How much of the cove's light gets past the furniture. */
fn coveShade(p: vec3f, n: vec3f, wash: Wash) -> f32 {
  // The slot is long, so a piece of furniture under it casts a soft wedge rather than a column. Look toward where most of the light comes from, and to either side along the slot.
  if (wash.lines > 1e-4 && furniture(p, 1.6) < 1.6) {
    let nearest = wash.centre / wash.lines; let spread = .38 * (nearest.y - p.y) * normalize(wash.along + vec3f(1e-6, 0., 0.)); var shadow = 0.;
    for (var i = 0; i < 5; i++) { shadow += select(select(.16, .2, i == 1 || i == 3), .28, i == 2) * furnitureShadow(p + n * .02, nearest + f32(i - 2) * spread); }
    return shadow;
  }
  return 1.;
}
fn coveLight(p: vec3f, n: vec3f) -> vec3f { let wash = coveWash(p, n); return coveSent(p, n, dot(n, wash.from_) * coveShade(p, n, wash)); }

/** A point beside the shelved wall as if the wall were unrolled: how far along it, and how far behind its face. */
fn panelPosition(p: vec3f) -> vec2f {
  let radial = vec2f(min(p.x - BEND.x, 0.), p.z - BEND.y); return vec2f(max(BEND.x, p.x) + RADIUS * atan2(radial.x, -radial.y), length(radial) - RADIUS);
}
fn panelRoof(u: f32) -> f32 { let t = max(0., (u - NICHE_CROWN) / (NICHE_RIGHT - NICHE_CROWN)); return NICHE_SPRING + (NICHE_TOP - NICHE_SPRING) * sqrt(max(0., 1. - t * t)); }
fn inBox(q: vec2f, b: vec4f) -> bool { return q.x > b.x && q.x < b.y && q.y > b.z && q.y < b.w; }
/** A small downlight behind the front lip of a cubby, grazing down the spines. */
fn puck(p: vec3f, n: vec3f, at: vec3f) -> f32 { let d = at - p; let r2 = dot(d, d); let l = d * inverseSqrt(r2); return max(dot(n, l), 0.) * smoothstep(.15, .5, l.y) / (r2 + .02); }
/** The lamps sit behind the lip of each opening, and each board shelters the bay below. */
fn panelLight(p: vec3f, n: vec3f, cove: vec3f) -> vec3f {
  let along = panelPosition(p); let u = along.x; let depth = along.y;
  if (p.z < BEND.y && p.x < BEND.x && depth > -.04 && inBox(vec2f(u, p.y), LIBRARY)) {
    // Inside the book grid the cove reaches only the front of each cubby. Two cubbies have their own small light.
    var c = cove * (1. - .94 * smoothstep(0., .06, depth));
    for (var i = 0; i < 2; i++) { if (inBox(vec2f(u, p.y), LIT_CUBBY[i])) { c += 1.1 * SHELF_LIGHT * puck(p, n, PUCK[i]); } }
    return c;
  }
  let roof = panelRoof(u);
  if (p.z > BEND.y || p.y < COUNTER - .001 || p.y > NICHE_TOP || u < NICHE_LEFT || u > NICHE_RIGHT || depth < -.04 || p.y > roof) { return cove; }
  let board = select(select(roof, SHELF_HIGH, p.y < SHELF_HIGH), SHELF_LOW, p.y < SHELF_LOW);
  let inward = normalize(vec2f(max(BEND.x - p.x, 0.), BEND.y - p.z)); let offset = depth - NICHE_STRIP; let d = vec3f(inward.x * offset, min(roof, board) - p.y, inward.y * offset);
  let aim = smoothstep(-.08, .024, offset) * smoothstep(0., .046, d.y) * (1. - .93 * smoothstep(.15, .44, depth)) * smoothstep(0., .25, roof - min(board, SHELF_HIGH));
  let light = 2. * max(dot(n, d), 0.) / (dot(d, d) + .004); let rim = exp(-pow(abs(depth - .019) * 17., 2.)) * max(n.y, 0.);
  return cove * (1. - .94 * smoothstep(0., .06, depth)) + SHELF_LIGHT * (aim * light + 4. * rim);
}

/** A little of the night comes in through the gap in the curtains, or the morning. */
fn windowLight(p: vec3f, n: vec3f) -> vec3f { return windowOnto(p, n, true); }
fn windowOnto(p: vec3f, n: vec3f, sunny: bool) -> vec3f {
  let d = WINDOW - p; let r2 = dot(d, d); let l = d * inverseSqrt(r2); let aperture = max(dot(n, l), 0.) * max(l.z, 0.) / (r2 + .3);
  var c = mix(NIGHT, vec3f(4.4, 3.7, 3.35), room.dawn) * aperture;
  if (sunny && room.sun > 0.) { c += vec3f(16., 7.6, 3.18) * room.sun * max(dot(n, normalize(MORNING)), 0.) * sunlit(p, n); }
  return c;
}
/** Light straight from the lamp, the cove, the shelf strips and the window. */
fn directLight(p: vec3f, n: vec3f, visibility: f32) -> vec3f {
  var electric = vec3f(0.); if (room.electric > 0.) { electric = room.electric * panelLight(p, n, coveLight(p, n)); }
  return lampLight(p, n, visibility) + electric + windowLight(p, n);
}
/** What never changes about the light on a surface: how much of the lamp it sees, the cove's light with its direction, how much of the room's bounced light gets there, and whether the sun can. */
struct Shades { lamp: f32, cove: vec3f, fill: f32, sun: f32 }
fn coveFrom(p: vec3f, n: vec3f) -> vec3f { let wash = coveWash(p, n); return wash.from_ * coveShade(p, n, wash); }
fn shadesAt(p: vec3f, n: vec3f) -> Shades { return Shades(lampVisibility(p, n), coveFrom(p, n), furnitureShade(p, n), sunlit(p, n)); }
fn directFrom(p: vec3f, n: vec3f, shades: Shades) -> vec3f {
  var electric = vec3f(0.); if (room.electric > 0.) { electric = room.electric * panelLight(p, n, coveSent(p, n, max(dot(n, shades.cove), 0.))); }
  return lampLight(p, n, shades.lamp) + electric + windowOnto(p, n, shades.sun > 0.);
}

/** The light that the room bounces toward a surface, from a grid that holds six directions side by side. */
fn incoming(field: texture_3d<f32>, st: vec3f, sides: vec3f, weight: vec3f) -> vec3f {
  return textureSampleLevel(field, edge, vec3f((st.x + sides.x) / 6., st.yz), 0.).rgb * weight.x + textureSampleLevel(field, edge, vec3f((st.x + sides.y) / 6., st.yz), 0.).rgb * weight.y
    + textureSampleLevel(field, edge, vec3f((st.x + sides.z) / 6., st.yz), 0.).rgb * weight.z;
}
fn bounced(p: vec3f, n: vec3f) -> vec3f {
  let st = clamp((p - LOW) / (HIGH - LOW), .5 / BOUNCE, 1. - .5 / BOUNCE); let sides = vec3f(0., 1., 2.) + 3. * (1. - step(vec3f(0.), n));
  var indirect = room.electric * incoming(eveningBounce, st, sides, n * n);
  if (room.dawn > 0.) { indirect += room.dawn * (1.55 * incoming(morningBounce, st, sides, n * n) + vec3f(.105, .074, .053)); }
  // A single bounce, with a little more for the light that goes on bouncing round a dark walnut room.
  return 1.4 * indirect;
}
fn fillLight(p: vec3f, n: vec3f) -> vec3f { return bounced(p, n) * furnitureShade(p, n); }
/** Corners gather less of the fill: low on the walls, along the ceiling's edge, and across the ceiling near the walls. */
fn cornerShade(p: vec3f, n: vec3f) -> f32 {
  var plan = min(min(p.x - LOW.x, HIGH.x - p.x), min(p.z - LOW.z, HIGH.z - p.z)); if (p.x < BEND.x && p.z < BEND.y) { plan = min(plan, RADIUS - length(p.xz - BEND)); }
  let walls = mix(.45, 1., smoothstep(0., .55, p.y)) * mix(.62, 1., smoothstep(0., .45, CEILING - p.y));
  return mix(1., walls, 1. - abs(n.y)) * mix(1., mix(.5, 1., smoothstep(0., .7, plan)), step(.5, -n.y));
}

/** How far apart neighbouring pixels look, as a mip level of a cube one texel wide. */
fn spreadOf(way: vec3f) -> f32 { return log2(length(fwidth(way)) * .5 + 1e-6); }
fn surroundings(at: vec3f, way: vec3f, blur: f32) -> vec3f { return surroundingsAt(at, way, blur, spreadOf(way)); }
/** What a polished surface sees: the room, photographed once from just above the strings. The ray goes to the walls first, so what it meets lines up with where it stands. */
fn surroundingsAt(at: vec3f, ray: vec3f, blur: f32, spread: f32) -> vec3f {
  let soft = max(blur * 7., spread + log2(f32(textureDimensions(evening).x))); let toward = step(vec3f(0.), ray);
  let walls = (mix(LOW, HIGH, toward) - at) / ((toward * 2. - 1.) * max(abs(ray), vec3f(1e-5))); let seen = at + ray * max(min(min(walls.x, walls.y), walls.z), 0.) - PHOTO;
  var c = toLight(textureSampleLevel(evening, edge, seen, soft).rgb) * room.electric;
  if (room.dawn > 0.) { c += room.dawn * toLight(textureSampleLevel(morning, edge, seen, soft).rgb); }
  return c;
}
