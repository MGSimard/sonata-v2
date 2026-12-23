@fragment fn glow(i: Placed) -> @location(0) vec4f {
  pixel = i.at.xy; world = i.world;
  if (room.survey > 0.) { return vec4f(0., 0., 0., length(world - view.eye.xyz)); }
  return shown(room.electric * paints[i.paint].glow, 1.);
}
/** Keeps the pane's place in a kept picture. It is drawn in every picture, because the rain runs. */
@fragment fn hole() -> @location(0) vec4f { return vec4f(0., 0., 0., 2.); }

/** Stained veneer in linear light. The tint carries both the variation between cuts and the shadow in the eased joints. */
struct Veneer { s: Surface, grain: f32 }
fn timber(i: Placed, front: bool) -> Veneer {
  var s = seen(i, front); let cut = textureSample(picture, tiled, uv).rgb / vec3f(.46, .28, .18); let grain = dot(cut, vec3f(.26, .6, .14));
  s.albedo *= i.first.rgb * mix(vec3f(grain), cut, .42); return Veneer(s, grain);
}
@fragment fn ceiling(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let s = timber(i, front).s; let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(diffuse(s, l), .2);
}
@fragment fn planks(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let cut = timber(i, front); var s = cut.s; let grain = cut.grain; let p = world.xz;
  // At a grazing angle a whole bevel can fit inside a pixel. It fades into the plank before it starts to sparkle.
  s.n = normalize(mix(s.n, vec3f(0., 1., 0.), smoothstep(.0012, .005, length(fwidth(p)))));
  let pore = noise(uv * vec2f(148., 952.)) - .5; let detail = 1. - smoothstep(.0006, .0018, length(fwidth(uv))); s.n = bump(s.n, .00017 * grain + .000065 * pore * detail);
  // The raised wool binding shades the floor all around the rug.
  let near = .26 + .74 * smoothstep(0., .027, length(max(abs(p - RUG_AT) - RUG_HALF, vec2f(0.))));
  s.albedo *= near; s.gloss = vec3f(.038, .029, .021) * near * clamp(grain, .36, 1.27); s.blur = clamp(.65 - .12 * grain + .07 * pore * detail, .435, .74);
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(glossy(s, l, vec3f(0., 1., 0.), 18.) * l.open, .2);
}
/** The map holds the dyed knots. Short wool fibres and the cord wrap catch the light. */
@fragment fn rug(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let wool = uv * (2. * RUG_HALF); let rim = RUG_HALF - abs(wool - RUG_HALF); let cord = 1. - smoothstep(.008, .012, min(rim.x, rim.y));
  let along = select(wool.x, wool.y, rim.x < rim.y); let wraps = cos(along * 2856.) * resolved(along, 455.);
  let nap = noise(wool * vec2f(390., 485.)) - .5; let tuft = noise(wool * 108.) - .5; let detail = 1. - smoothstep(.002, .011, length(fwidth(wool)));
  // Muted madder under the case, lighter flax and ochre where the lamp grazes the pile.
  let dye = textureSample(picture, tiled, uv).rgb; let flax = smoothstep(.035, .16, dye.g);
  s.albedo = dye * mix(vec3f(.61, .79, .87), vec3f(1.26, 1.13, 1.06), flax) * (1. + .52 * tuft + .46 * nap * detail);
  s.albedo = mix(s.albedo, vec3f(.102, .029, .017) * (1. + .42 * wraps), cord); s.n = bump(s.n, .00078 * tuft + .00048 * nap * detail + .00021 * wraps * cord); s.sheen = .57 + .76 * flax;
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(diffuse(s, l) * l.open, .2);
}
/** Vertical walnut boards with a fine groove between them, each cut from its own part of the tree, oiled to a low sheen. */
@fragment fn panel(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let which = floor(uv.x / .14); let x = uv.x - which * .14; let groove = 1. - smoothstep(.0015, .0035 + fwidth(uv.x), min(x, .14 - x)); let id = hash11(which * .61 + 3.7);
  s.albedo *= walnut(vec2f(uv.y + id * 13., uv.x + id * 5.)) * (.84 + .32 * id) * (1. - .18 * groove) * (.84 + .57 * fbm(uv * vec2f(70., 1.4)));
  s.n = bump(s.n, -.00076 * groove); s.gloss = vec3f(.03); s.blur = .62;
  if (world.x > HIGH.x - .001) {
    // The stepped casing extends 69 mm past the inside of the jamb.
    let trim = vec2f(abs(world.z - DOOR_AT) - DOOR_TRIM.x, world.y - DOOR_TRIM.y); var near = .44 + .56 * smoothstep(0., .032, length(max(trim, vec2f(0.))));
    // The frame stands just clear of the wall. The console casts a softer shadow below.
    let frame_ = abs(world.zy - vec2f(FRAME_AT.z, FRAME_AT.y - .024)) - FRAME_HALF.yx; let below = (world.zy - vec2f(CONSOLE_AT.z, .54)) / vec2f(ENTRY_HALF, .25);
    near *= (1. - .65 * exp(-32. * length(max(frame_, vec2f(0.))))) * (1. - .55 * exp(-pow(abs(below.x), 6.) - below.y * below.y)); s.albedo *= near; s.gloss *= near;
  }
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(glossy(s, l, s.n, polished(s.blur)), .2);
}
/** Successive diagonal strokes of tinted lime overlap on the curved wall. */
@fragment fn plaster(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let p = uv; let wash = vec2f(fbm(p * 2.4 + 3.1), fbm(p * 3.3 - 11.7)) - .5; let q = p + .16 * wash;
  let first = fbm(vec2f(q.x - .57 * q.y, q.y + .57 * q.x) * vec2f(3., 8.5)); let second = fbm(vec2f(q.x + .82 * q.y, q.y - .82 * q.x) * vec2f(4.5, 11.) + 7.);
  let pigment = .53 * wash.x + .29 * wash.y + .37 * (first - .5) + .22 * (second - .5); let grit = noise(p * 132.) - .5; let sand = (noise(p * 410.) - .5) * (1. - smoothstep(.002, .009, length(fwidth(p))));
  s.albedo *= vec3f(.98, .925, .93) + vec3f(1.19, 1., .87) * pigment + .139 * grit + .21 * sand; s.n = bump(s.n, .0012 * first + .00045 * grit + .00021 * sand);
  // Contact with the end of the lining, the ceiling and the back of the seat.
  s.albedo *= (.29 + .71 * smoothstep(0., .038, p.x)) * (.53 + .47 * smoothstep(0., .49, CEILING - p.y)) * (1. - .69 * (1. - smoothstep(1.77, 2.02, p.x)) * (1. - smoothstep(.78, 1.01, p.y)));
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(diffuse(s, l), .2);
}
/** Dark cloth and shadow gaps, and the small things in metal (1) or under a glaze (2). */
@fragment fn dark(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); s.albedo *= .9 + .2 * fbm(uv * 2.);
  if (paint.kind == 1u) { s.gloss = s.albedo * .88; s.albedo *= .28; s.blur = .15; } else if (paint.kind == 2u) { s.gloss = vec3f(.06); s.blur = .12; }
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  var c = diffuse(s, l); if (paint.kind > 0u) { c += s.gloss * (surroundings(world, reflect(eye, s.n), s.blur) + l.lamp * glint(s.n, polished(s.blur))); }
  return shown(c, .2);
}
@fragment fn felt(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let gap = abs(fract(uv.x / SLAT_PITCH) - .5) * SLAT_PITCH - SLAT_HALF;
  s.albedo *= (.9 + .2 * fbm(uv * 2.)) * (.26 + .58 * smoothstep(0., .018, gap)) * (.72 + .56 * noise(uv * 290.));
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(diffuse(s, l), .2);
}
/** The nap follows the cloth around each return. The folds shade one another at the back. */
@fragment fn velvet(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let near = smoothstep(.057, .157, HIGH.z - world.z); let pile = noise(uv * vec2f(750., 590.)); let stroke = fbm(uv * vec2f(21., 1.8)); let fleck = noise(uv * vec2f(240., 155.));
  let fromHem = 1. - uv.y; let seam = within(fromHem, .0745, .0765); let lip = within(fromHem, .0728, .0745); let thread = .5 + .5 * cos(uv.x * 1050.) * resolved(uv.x, 167.);
  s.albedo *= (.06 + .94 * near) * (.22 + .72 * stroke + .25 * fleck + .52 * pile) * (.36 + .64 * smoothstep(.002, .087, world.y)) * (.32 + .68 * smoothstep(0., .23, CEILING - world.y));
  s.albedo *= 1. + seam * (.72 * thread - .55) + .49 * lip; s.n = bump(s.n, .00013 * fleck + .00024 * seam * thread);
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  // The pile scatters light back along the fabric: Imageworks' "Charlie" distribution for the lamp, and a broad grazing response for the room.
  let bulb_ = LAMP - world; let way = normalize(bulb_); let nl = max(dot(s.n, way), 0.); let nh = max(dot(s.n, normalize(way - eye)), 0.);
  let lamp = 5.2 * pow(max(1. - nh * nh, 0.), 1.6) / 6.283185 * .25 / max(nl + l.facing - nl * l.facing, .08) * nl / (.5 + dot(bulb_, bulb_));
  return shown(diffuse(s, l) + s.albedo * (vec3f(1.42, 1.01, .65) * pow(1. - l.facing, 2.15) * (.74 + .55 * nl) + bulb() * 16. * lamp), .2);
}
/** The room it mirrors is as soft as its roughness, which also holds back the glancing reflection. */
fn hide(i: Placed, s: Surface, n: vec3f) -> vec4f {
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  let c = diffuse(s, l) + mirrors(s, l) * (surroundings(world, reflect(eye, n), s.blur) + l.lamp * lampInGloss(s.n, max(paint.rough * paint.rough, .002)));
  return shown(c * i.first.rgb, .2);
}
@fragment fn trim(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); s.blur = lobeBlur(paint.rough * paint.rough); s.gloss = vec3f(.04); return hide(i, s, s.n);
}
@fragment fn leather(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); s.blur = lobeBlur(paint.rough * paint.rough); s.gloss = vec3f(.04);
  s.albedo *= textureSample(picture, tiled, uv).rgb * mix(.52, 1., smoothstep(.035, .31, world.y));
  let t = normalize(i.second.xyz - s.n * dot(s.n, i.second.xyz)); let grain = textureSample(relief, tiled, uv).xyz * 2. - 1.; s.n = normalize(mat3x3f(t, cross(s.n, t) * i.second.w, s.n) * grain);
  // The reflection follows the cushion. The pores break up the smaller highlights without making neighbouring pixels choose different levels of blur.
  return hide(i, s, N);
}

/** The room as a rough metal mirrors it (Karis 2014, the mobile fit). */
fn roomResponse(f0: vec3f, rough: f32, nv: f32) -> vec3f {
  let k = rough * vec4f(-1., -.0275, -.572, .022) + vec4f(1., .0425, 1.04, -.04); let ab = vec2f(-1.04, 1.04) * (min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y) + k.zw; return f0 * ab.x + ab.y;
}
/** What a turned part sees along r. The room's photograph can't place the tray right beside it, so the ray meets the tray itself, lit as the room lights walnut. */
fn seenFrom(r: vec3f, blur: f32, spread: f32) -> vec3f {
  let around = surroundings(world, r, blur); let plane = TABLE_TOP - select(0., .012, r.y > 0.); let t = (plane - world.y) * r.y / max(r.y * r.y, 1e-6); if (t <= 0.) { return around; }
  let hit = world + r * min(t, 8.); let face = vec3f(0., -sign(r.y), 0.); let soft = .003 + spread * t; let cover = 1. - smoothstep(-soft, soft, length(hit.xz - TABLE_AT.xz) - TABLE_RADIUS);
  // Only the lamp's own foot stands between the bulb and the wood.
  let foot = .28 + .72 * smoothstep(-.002, .017, length(hit.xz - LAMP.xz) - TABLE_BASE);
  return mix(around, vec3f(.073, .032, .016) * (directLight(hit, face, foot) + fillLight(hit, face)), cover);
}
/** Spun brass, and brushed bronze (1), turned on a lathe. The turning lines tip the facets along the profile, so the room and the lamp stretch along it. */
@fragment fn brass(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let s = seen(i, front); if (room.survey > 0.) { return measured(s, lighted(s)); }
  let bronze = paint.kind == 1u; let METAL = select(.94, .89, bronze); let facing = shades.lamp;
  // The lamp turns about its stem, the table about its pedestal. The door's lever is not turned.
  let lamp = world.y > TABLE_TOP && length(world.xz - LAMP.xz) < .1; let radial = world.xz - select(TABLE_AT.xz, LAMP.xz, lamp); let turned = 1. - smoothstep(.5, .8, length(world.xz - TABLE_AT.xz));
  let around = normalize(vec3f(-radial.y, 0., radial.x) + vec3f(1e-5, 0., 0.)); let profile = normalize(cross(s.n, around) + vec3f(0., 1e-5, 0.));
  // Fine lines one ring to the next and a slightly uneven burnish, fixed to the metal.
  let angle = atan2(radial.y, radial.x); let along = mix(world.y, length(radial), abs(s.n.y)); let lines = (noise(vec2f(along * 1460., angle * 9.)) - .5) * resolved(along, 1460.);
  let burnish = fbm(vec2f(angle * 1.6, along * 7.)) - .5; let rough = clamp(paint.rough * (1. + .3 * burnish), .05, 1.); let a = rough * rough;
  let f0 = mix(vec3f(.04), s.albedo, METAL) * (1. + .12 * lines + .1 * burnish); let tilt = select(.4, .55, bronze) * rough * turned; let blur = lobeBlur(a); let nv = max(dot(s.n, -eye), 1e-4);
  var around_ = vec3f(0.); var bulb_ = vec3f(0.);
  for (var k = -2; k <= 2; k++) {
    let w = select(select(.0625, .25, abs(k) == 1), .375, k == 0); let n = normalize(s.n + f32(k) * .5 * tilt * profile);
    around_ += w * seenFrom(reflect(eye, n), blur, 1.29 * a); bulb_ += w * lampInGloss(n, a);
  }
  // Nothing stands between the lamp's own brass and its shade.
  let visible = select(facing, 1., lamp); let light = directFrom(world, s.n, Shades(visible, shades.cove, shades.fill, shades.sun)) + bounced(world, s.n) * shades.fill * cornerShade(world, s.n);
  return shown(s.albedo * (1. - METAL) * light + roomResponse(f0, rough, nv) * around_ + (f0 + (1. - f0) * pow(1. - nv, 5.)) * bulb_ * visible, .2);
}

fn oiled(s: Surface, l: Lit) -> vec4f { return shown(glossy(s, l, s.n, polished(s.blur)), .2); }
/** Around the window, with the grain running up it. */
@fragment fn frame_(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); s.albedo *= walnut(vec2f(world.y, world.x + world.z)); s.gloss = vec3f(.035);
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return oiled(s, l);
}
/** The console, the frame, the tea table and the skirting. */
@fragment fn joinery(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); s.albedo *= walnut(vec2f(world.z + world.x, world.y + abs(i.N.y) * world.x));
  // The two pots, books and saucer sit directly on their tops.
  var near = 1.;
  if (world.x > 3.8 && world.y > .753 && world.y < .761) {
    let q = world.xz - CONSOLE_AT.xz; let books_ = abs(q - vec2f(0., .452)) - vec2f(.116, .162);
    near -= .8 * exp(-38. * max(0., min(min(length(q - vec2f(.013, -.611)) - .078, length(q - vec2f(-.037, -.432)) - .049), length(max(books_, vec2f(0.))))));
  } else if (world.x < -2. && world.y > .533 && world.y < .54) { near -= .84 * exp(-58. * max(0., length(world.xz - TEA_AT.xz - vec2f(.037, -.059)) - .06)); }
  s.albedo *= near; s.gloss = vec3f(.035) * near;
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return oiled(s, l);
}
/** The slatted wall. U packs a board number and its local width, and V runs from the face back into the felt. */
@fragment fn slats(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let grain = vec2f(world.y, uv.x); let up = 1. - uv.y; let face = smoothstep(.83, 1., up); let oil = hash11(floor(uv.x) + 3.14);
  let taper = (.055 + .945 * smoothstep(0., 1.29, CEILING - world.y)) * (.08 + .92 * smoothstep(0., .92, world.y)); let shade = (.048 + .19 * max(0., up) + .762 * face) * taper;
  let fibre = noise(vec2f(grain.x * 2.8, grain.y * 190. + 1.7 * noise(grain * 3.))) - .5; let bevel = (1. - smoothstep(0., .0038, SLAT_HALF - abs(fract(uv.x) - .5))) * smoothstep(.74, .96, up);
  let pores = noise(vec2f(grain.x * 26., grain.y * 650.)) - .5; s.albedo *= walnut(grain) * (.69 + .54 * oil + .48 * fibre * resolved(grain.y, 190.) + .21 * pores * resolved(grain.y, 650.)) * shade;
  s.albedo *= vec3f(1., .94, .89) + vec3f(.42, .56, .67) * bevel; s.gloss = vec3f(.023, .016, .011) * shade * (1. + 2.5 * bevel); s.blur = .84;
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(glossy(s, l, s.n, 18.), .2);
}
/** The door: rails run across (1), and it has a panel of matched veneer (2) between its stiles (3). */
@fragment fn door(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); s.albedo *= walnut(select(world.yz, world.zy, paint.kind == 1u)); s.gloss = vec3f(.035);
  if (paint.kind == 2u) {
    // The soft shadow of the moulding around the inset.
    let across = abs(world.z - DOOR_AT); let inset = min(DOOR_PANEL.x - across, min(world.y - DOOR_PANEL.y, DOOR_PANEL.z - world.y));
    s.albedo *= (.52 + .91 * fbm(vec2f(world.y * .95, 33. * across + .6 * sin(4. * world.y + 19. * across)))) * (.31 + .69 * smoothstep(0., .029, inset)); s.gloss *= smoothstep(0., .02, inset); s.blur = .41;
  } else if (paint.kind == 3u) {
    // Contact at the rose and a softer shadow below the projecting grip.
    let rose = world.zy - vec2f(DOOR_ROSE, 1.035); let lever = rose - vec2f(clamp(rose.x, -.131, 0.), -.041);
    let near = (.29 + .71 * smoothstep(.026, .043, length(rose))) * (.67 + .33 * smoothstep(0., .06, length(lever))); s.albedo *= near; s.gloss *= near;
  }
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return oiled(s, l);
}
/** The lamp's round table. */
@fragment fn tray(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let sleeve_ = abs(sleevePoint(world.xz)) - SLEEVE_HALF;
  let near = (.28 + .72 * smoothstep(-.002, .017, length(world.xz - LAMP.xz) - TABLE_BASE)) * (.24 + .76 * smoothstep(-.001, .009, length(max(sleeve_, vec2f(0.)))));
  s.albedo = textureSample(picture, tiled, uv).rgb * near * .8; s.gloss = vec3f(.026 * near); s.blur = paint.rough;
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(glossy(s, l, s.n, 18.), .2);
}
/** The record sleeve on the table, in the shadow of the headphones on it. */
@fragment fn jacket(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let print_ = textureSample(picture, tiled, uv).rgb; if (paint.printed > 0u) { s.albedo = print_; }
  s.albedo *= .69; s.gloss = vec3f(.011); s.blur = paint.rough;
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  // The cups' shadow comes from the bulb at mid-pad height, and the nearer one at the contact line stays under the pads. The band touches the print at the middle of its arc.
  let p = PHONES_TURN * (sleevePoint(world.xz) - PHONES_AT); let shift = PHONES_TURN * (sleevePoint(world.xz) - sleevePoint(LAMP.xz)); let q = p - .11 * shift;
  let soft = 1. - smoothstep(.55, 1.55, length(vec2f(abs(q.x) - .056, q.y) / vec2f(.04, .058))); let near = 1. - smoothstep(0., .031, length(vec2f(max(abs(abs(p.x) - .043) - .012, 0.), p.y)));
  let band = p - .053 * shift; let strap = (1. - smoothstep(0., .024, abs(length(band + vec2f(0., .071)) - .072))) * (1. - smoothstep(-.09, -.055, band.y)); let crown = length(vec2f(p.x * .22, p.y + .143));
  return shown(glossy(s, l, s.n, mix(80., 8., s.blur)) * (1. - .67 * soft) * (1. - .86 * near) * (1. - .55 * strap) * (.23 + .77 * smoothstep(.002, .021, crown)), .2);
}
/** The headphones: plain, or black leather (1). */
@fragment fn headphones(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let print_ = textureSample(picture, tiled, uv).rgb; if (paint.printed > 0u) { s.albedo = print_; }
  let detail = 1. - smoothstep(.0004, .0018, length(fwidth(world))); if (paint.kind == 1u) { s.n = bump(s.n, .000044 * noise3(world * 1050.) * detail); }
  s.gloss = mix(vec3f(.04), s.albedo, paint.metal); s.albedo *= 1. - .78 * paint.metal; s.blur = paint.rough;
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  // Warm light across the upper rim, with less fill down against the paper.
  let c = glossy(s, l, s.n, mix(80., 8., s.blur)) + vec3f(.87, .59, .38) * s.gloss * pow(max(0., reflect(eye, s.n).y), 9.);
  return shown(c * (.29 + .71 * smoothstep(TABLE_TOP, TABLE_TOP + .04, world.y)), .2);
}
/** The record player: plain, veneered (1), or the record on it (2). */
@fragment fn turntable(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let radial = world.xz - DECK_AT - vec2f(-.047, 0.); let r = length(radial);
  if (paint.kind == 1u) { s.albedo *= walnut(vec2f(world.x + world.z, world.y * 1.8)); }
  if (paint.kind == 2u) {
    let tracks = within(fract((r - .056) * 56.), .04, .956) * within(r, .056, .147); let grooves = .5 + .5 * sin(r * 7900.) * resolved(r, 1257.);
    s.albedo += vec3f(.065, .052, .041) * tracks * (1. + grooves) * pow(abs(dot(normalize(view.eye.xz - world.xz + vec2f(.16, .07)), normalize(radial))), 18.);
  }
  s.gloss = mix(vec3f(.04), s.albedo, paint.metal); s.albedo *= 1. - .78 * paint.metal; s.blur = paint.rough;
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  // The light behind the shelf lip reflects along polished rims and the tonearm. The bevel under the record catches its short end at a grazing angle.
  let ray = reflect(eye, s.n); let bar = exp(-pow(abs(ray.z - .44) * 6., 2.)) * smoothstep(.03, .4, ray.y); let line = exp(-pow(abs(ray.y - .45) * 4.8, 2.)); let height = world.y - COUNTER;
  let shine = .38 * pow(max(ray.y, 0.), 6.) + 2.6 * bar + (.16 + 1.65 * line) * paint.metal
    + within(height, .1, .108) * within(r, .15, .156) * (.49 + 6. * pow(max(0., dot(normalize(radial), vec2f(.55, .835))), 32.));
  return shown((glossy(s, l, s.n, polished(s.blur)) + room.electric * s.gloss * vec3f(1., .69, .41) * shine) * (.21 + .79 * smoothstep(0., .026, height)), .2);
}
/** The pleated linen of the lamp's shade. */
@fragment fn shade(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let s = seen(i, front); let linen = textureSample(picture, tiled, uv).rgb; if (room.survey > 0.) { return vec4f(0., 0., 0., length(world - view.eye.xyz)); }
  return shown(room.electric * paint.glow * linen + room.dawn * (.25 + .17 * linen) * (windowLight(world, s.n) + fillLight(world, s.n)), 1.);
}
/** The Nocturne on the wall and the gatefold on the shelf. */
@fragment fn print(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); s.albedo = textureSample(picture, tiled, uv).rgb * (.76 + .24 * smoothstep(0., .1, uv.y));
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(diffuse(s, l), .2);
}

// The shelved wall.
/** The groups of records on this shelf, for the soft shadow behind them. */
fn stacked(u: f32, row: i32) -> f32 {
  var cover = 0.; for (var k = 0; k < 3; k++) { let ends = STACKS[row * 3 + k]; cover += smoothstep(ends.x - .051, ends.x + .024, u) * (1. - smoothstep(ends.y - .024, ends.y + .051, u)); } return cover;
}
fn shelfFinish(from_: vec3f, n: vec3f) -> vec3f {
  let along = panelPosition(world); let u = along.x; let depth = along.y; let y = world.y; let facing = max(n.y, 0.);
  // On the lining, the overhang and the spines block most of the light.
  var c = from_ * (1. - smoothstep(.005, .18, depth) * mix(.62, .08, facing)) * (1. - .84 * min(1., stacked(u, select(select(2, 1, y < SHELF_HIGH), 0, y < SHELF_LOW))) * smoothstep(.042, .09, depth));
  if (y < COUNTER + .003) { let gap = abs(world.xz - DECK_AT) - vec2f(.217, .17); c *= .095 + .905 * smoothstep(-.026, .043, max(gap.x, gap.y)); }
  if (abs(y - SHELF_LOW - SHELF_THICK) < .005) { c *= 1. - .77 * (1. - smoothstep(.147, .19, abs(u - PRINT_AT))) * smoothstep(.027, .093, depth); }
  // Gold bounce on the rolled shelf noses and the underside of the curved head.
  let nose = exp(-pow(abs(depth - .009) * 28., 2.)); let rim = 1. - smoothstep(.004, .11, abs(panelRoof(u) - y)); let satin = pow(1. - clamp(dot(-eye, n), 0., 1.), 2.);
  // A little of the amber light returns from the counter to the walnut at the back of the bay.
  let delta = (world.xy - vec2f(DECK_AT.x, COUNTER + .2)) * vec2f(2.45, 6.);
  c += room.electric * (vec3f(.038, .014, .005) * exp(-dot(delta, delta)) * smoothstep(.38, .42, depth) + vec3f(.027, .012, .003) * (1. - smoothstep(.014, .052, abs(depth))) * (1. - max(0., -n.y)));
  return c + room.electric * vec3f(.16, .069, .022) * nose * (.18 + .82 * satin) * (.63 * facing + .45 * rim);
}
/** The record wall's boards, and its lining with the grain turned (1). */
@fragment fn shelf(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); s.albedo *= walnut(select(uv, uv.yx, paint.kind == 1u)); s.gloss = vec3f(.035);
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(shelfFinish(glossy(s, l, s.n, polished(s.blur)), s.n), .2);
}
/** The book grid's walnut darkens toward the back of each cubby. A board is lit only along its front edge, before the books. */
@fragment fn cubby(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); s.albedo *= walnut(uv); s.gloss = vec3f(.035);
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  let depth = panelPosition(world).y; var c = glossy(s, l, s.n, polished(s.blur)) * (1. - smoothstep(.005, .2, depth) * mix(.55, .12, max(s.n.y, 0.)));
  if (s.n.y > .5) { c *= 1. - .55 * smoothstep(BOOK_SETBACK - .006, BOOK_SETBACK + .02, depth); }
  return shown(c, .2);
}
/** What stands behind the glass doors, each in its own colour. */
@fragment fn display(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let tint = i.first.rgb; s.albedo = vec3f(.87 + .19 * noise3(world * 420.)) * tint; s.gloss = vec3f(.026); s.blur = .31;
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  let base = select(select(SHELF_HIGH + SHELF_THICK, SHELF_LOW + SHELF_THICK, world.y < SHELF_HIGH), COUNTER, world.y < SHELF_LOW);
  let ray = reflect(eye, s.n); let slot = exp(-pow(abs(ray.y - .57) * 8., 2.));
  var c = glossy(s, l, s.n, polished(s.blur)) * (.4 + .6 * smoothstep(base, base + .058, world.y)) + room.electric * vec3f(1., .62, .28) * s.gloss * (slot + .31 * pow(max(ray.y, 0.), 5.));
  if (panelPosition(world).y < 0.) { c += room.electric * vec3f(.36, .21, .084) * tint * (.55 + 1.3 * slot); }
  return shown(c, .2);
}
/** The colour of a record's spine: mostly white, cream and black, some red, a few blue, ochre, grey and green. */
fn sleeve(h: f32) -> vec3f {
  if (h < .26) { return vec3f(.8, .76, .68); } if (h < .42) { return vec3f(.64, .57, .46); } if (h < .58) { return vec3f(.1, .09, .085); } if (h < .7) { return vec3f(.58, .16, .12); }
  if (h < .78) { return vec3f(.2, .27, .42); } if (h < .86) { return vec3f(.66, .48, .22); } if (h < .93) { return vec3f(.4, .38, .35); } return vec3f(.3, .4, .32);
}
/** One print per jacket: across the fold, a stable number, and the cover on each side. Folds catch a narrow highlight with a darker edge where two meet. */
@fragment fn records(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let id = i.first.y; let ink = sleeve(hash11(id * 91.4)); let side = abs(i.first.x) * 2.; let label = within(uv.y, .068, .12 + .095 * id);
  let type_ = within(uv.y, .37 + .2 * id, .92) * within(side, -.1, .37); let letters = smoothstep(.24, .76, hash11(floor(uv.y * (82. + 93. * id)) + id)) * resolved(uv.y, 71.);
  let printInk = select(vec3f(.85, .77, .57), vec3f(.12, .09, .07), ink.r > .5); let spine = mix(ink, printInk, .5 * max(type_ * letters, label * step(.74, id))) * (1. - .46 * smoothstep(.48, 1., side));
  let art = uv - vec2f(.33 + .34 * id, .32 + .23 * id); let field = select(max(abs(art.x), abs(art.y)), length(art), id < .55); let cover = mix(ink, printInk, .32 * within(field, .16 * id, .18 + .21 * id));
  s.albedo = toLight(mix(spine * 1.125, cover * .24, i.first.z)) * (.57 + .52 * smoothstep(0., .074, uv.y)) * (.71 + .55 * hash11(id * 57.)); s.sheen = .18;
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  let c = diffuse(s, l) + room.electric * vec3f(1., .57, .31) * (1. - i.first.z) * (1. - abs(s.n.y)) * (s.albedo * .305 + vec3f(.007 + .055 * smoothstep(.928, 1., uv.y)));
  return shown(c * vec3f(.91, .84, .77) / (1. + .26 * c), .2);
}
/** Bookcloth in dark, worn colours, and the paper of two kinds of dust jacket. */
fn bookCloth(h: f32) -> vec3f {
  if (h < .17) { return vec3f(.36, .08, .07); } if (h < .3) { return vec3f(.09, .18, .13); } if (h < .41) { return vec3f(.09, .11, .2); } if (h < .52) { return vec3f(.24, .14, .08); }
  if (h < .6) { return vec3f(.05, .045, .04); } if (h < .68) { return vec3f(.47, .32, .14); } if (h < .76) { return vec3f(.25, .25, .23); } if (h < .89) { return vec3f(.66, .6, .49); } return vec3f(.78, .75, .68);
}
/** On a book's unit box, x runs across the spine, y up it and z from the fore-edge to the spine. */
@fragment fn books(i: Placed, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var s = seen(i, front); let id = i.first.w; let box = i.first.xyz; let side = i.second.xyz; let pick = hash11(id * 47.3); let jacketed = pick >= .76; let cloth = bookCloth(pick);
  let paper = vec3f(.79, .75, .65) * (.9 + .1 * hash11(id * 7.9)); var colour = cloth; var foil = 0.;
  if (side.z > .5) {
    // The spine. Foil rules at head and tail, a label or a band, and a column of title type.
    let y = box.y; let x = abs(box.x); let rules = within(abs(y), .4, .41) + within(abs(y), .425, .432); let titled = within(y, -.08, .3) * within(x, 0., .2);
    let letters = smoothstep(.3, .75, hash11(floor(y * 70.) + id * 31.)) * resolved(y, 70.);
    if (jacketed) {
      colour = mix(cloth, bookCloth(hash11(id * 3.1) * .76), within(y, -.42, -.27)); colour = mix(colour, vec3f(.09, .07, .06), titled * letters * .8);
    } else {
      let label = step(.55, hash11(id * 5.3)) * within(y, .16, .32) * within(x, 0., .4); colour = mix(colour, mix(vec3f(.12, .06, .04), paper, step(.8, hash11(id * 9.7))), label);
      foil = max(rules * step(.3, hash11(id * 2.3)), titled * letters * (1. - label));
    }
    // The rounded back of the spine turns away at its edges.
    colour *= 1. - .38 * smoothstep(.28, .5, x);
  } else if (abs(side.y) > .5) {
    // Head and tail: the page block inside the squares of the boards, a little dusty on top.
    let pages = within(abs(box.x), 0., .42) * within(box.z, -.5, .46); colour = mix(cloth * .8, paper * select(.7, .82, side.y > 0.) * (.93 + .07 * noise(vec2f(box.x * 40., id))), pages);
  } else if (side.z < -.5) { colour = paper * .62; } else { colour = cloth * .45; }
  // Each book sits in the shadow of the shelf where it stands.
  colour *= .62 + .38 * smoothstep(-.5, -.43, box.y); s.albedo = toLight(mix(colour, vec3f(.62, .45, .2), foil));
  s.gloss = vec3f(select(.012, .022, jacketed)) + foil * vec3f(.5, .38, .18); s.blur = mix(.6, .28, foil); s.sheen = select(.12, .04, jacketed);
  let l = lighted(s); if (room.survey > 0.) { return measured(s, l); }
  return shown(diffuse(s, l), .2);
}
/** Smoked glass. The room's reflection moves across the panes as the eye travels. */
@fragment fn glass(i: Placed) -> @location(0) vec4f {
  pixel = i.at.xy; world = i.world; let ray_ = normalize(world - view.eye.xyz); let n = normalize(i.N); let r = reflect(ray_, n);
  if (room.survey > 0.) { discard; }
  let grazing = pow(1. - clamp(dot(-ray_, n), 0., 1.), 4.); var c = surroundings(world, r, .068);
  // The window's slit and its curtains are finer than the photograph at this angle.
  let slit = length(normalize(normalize(WINDOW - world).xz) - normalize(r.xz)); c += mix(vec3f(.087, .122, .165), vec3f(1.7, .92, .43), room.dawn) * exp(-slit * slit * 920.) * (1. - smoothstep(.12, .46, abs(r.y)));
  let lamp = length(normalize(LAMP - world) - r); let light = r.x + .21 * r.y;
  c += room.electric * (vec3f(.17, .074, .026) * exp(-pow(abs(r.y - .315) * 66., 2.)) * smoothstep(-.21, .28, r.x) + vec3f(1., .66, .34) * (.56 * exp(-lamp * lamp * 62.) + .054 * exp(-lamp * lamp * 4.))
    // The bright plaster next to the lamp.
    + vec3f(.128, .102, .077) * smoothstep(.21, .50, light) * (1. - smoothstep(.5, .54, light)) * max(0., r.z));
  let door_ = fract((i.uv.x - NICHE_LEFT) * GLASS_DOORS); c += vec3f(.2, .133, .082) * (exp(-abs(door_ - .017) * 152.) + .45 * exp(-abs(door_ - .981) * 172.));
  let a = .325 + .47 * grazing; return vec4f(toDisplay(c * vec3f(.92, 1., 1.04) + vec3f(.004, .006, .007)) * a, a);
}

// The window: rain on the pane, and two stands of spruces outside.
/** A drop on the pane: xy bends the view, z is how wet, and w catches a small inverted image of the sky. */
fn bead(delta: vec2f, radius: vec2f, wide: f32) -> vec4f {
  let q = delta / radius; let r = length(q); let soft = clamp(wide / radius.x, .08, 2.); let cover = (1. - smoothstep(1. - soft, 1. + soft, r)) * min(1., radius.x / wide); let g = q - vec2f(.16, -.44);
  return cover * vec4f(q, 1., exp(-7. * dot(g, g)) + .18 * smoothstep(.62, .95, r));
}
fn pinnedRain(p: vec2f, spacing: f32, wide: f32) -> vec4f {
  let cell = floor(p / spacing); let centre = .18 + .64 * vec2f(hash12(cell), hash12(cell + 18.3)); let size = hash12(cell + 41.); let radius = spacing * (.024 + .103 * size * size);
  return bead((fract(p / spacing) - centre) * spacing, radius * vec2f(1., 1. + .32 * size), wide);
}
/** A drop gathers, slips in short bursts, then leaves a thinning wet track. */
fn trickle(p: vec2f, wide: f32) -> vec4f {
  let span = vec2f(.068, .43); let cell = floor(p / span); let seed = hash12(cell); let cycle = frame.eye.w / (15. + 19. * seed) + hash12(cell + 8.); let age = fract(cycle);
  let lane = hash12(cell + floor(cycle) + 31.); let slide = smoothstep(.13, .52, age); let fall = slide - .017 * sin(52. * slide);
  var d = (fract(p / span) - vec2f(.2 + .6 * lane, .91 - .81 * fall)) * span; d.x += .0016 * sin(86. * p.y + 29. * seed) + .0006 * sin(207. * p.y);
  var drop = bead(d, (.003 + .0016 * lane) * vec2f(1., 1.35 + .55 * slide), wide);
  let trail = smoothstep(.002, .01, d.y) * (1. - smoothstep(.01, .13, d.y)) * smoothstep(0., .025, .81 * span.y * fall - d.y); let track = .00045 + .0007 * noise(vec2f(p.y * 134., seed * 73.));
  drop += trail * (1. - smoothstep(0., track + wide, abs(d.x))) * min(1., track / wide) * vec4f(.35 * sign(d.x), 0., .35, .18);
  return drop * smoothstep(0., .035, age) * (1. - smoothstep(.52, .74, age));
}
/** Silhouettes from Winter Clearing's eight-by-eight spruce atlas against the sky. */
fn treeline(hit: vec2f, height: f32, crown: f32, offset: f32) -> f32 {
  let p = hit / height * vec2f(1.5, 1.) + vec2f(offset, 1. - crown / height); let id = floor(p.x); let tile = floor(8. * vec2f(hash11(id + 15.3), hash11(id + 72.9)));
  let at = vec2f(fract(p.x), p.y + .085 * hash11(id + 8.6)); let alpha = textureSampleGrad(picture, tiled, (tile + clamp(at, vec2f(.005), vec2f(.995))) / 8., dpdx(p) / 8., dpdy(p) / 8.).a;
  return smoothstep(.17, .78, alpha) * (1. - smoothstep(.975, 1., at.y));
}
@fragment fn pane(i: Placed) -> @location(0) vec4f {
  pixel = i.at.xy; world = i.world; var way = normalize(world - view.eye.xyz); let ray = vec3f(way.xy, -way.z); let glow_ = paints[i.paint].glow;
  let wide = max(.0001, .55 * length(fwidth(world.xy))); let p = world.xy;
  let water = (pinnedRain(p, .024, wide) + .65 * pinnedRain(p + .13, .009, wide) + trickle(p + vec2f(.019, .127), wide)) * (1. - smoothstep(0., .85, room.dawn));
  let fresnel = .025 + .22 * pow(1. - max(way.z, 0.), 5.); way = normalize(way - vec3f(.31 * water.xy, 0.)); let slope = way.xy / max(way.z, .001);
  let distant = treeline(p + slope * 12., 10., 4.95, -.10); let near = treeline(p + slope * 4., 6.8, 4.46, .69); let mirrored = surroundings(world, ray, .055);
  if (room.survey > 0.) { discard; }
  // The first light sits low behind the trees. The upper sky stays cool.
  let disc = length(way - normalize(MORNING)); let night = glow_ * vec3f(.74, 1., 1.03) * mix(1.41, .56, smoothstep(0., .67, way.y));
  let sunrise = mix(vec3f(1.8, .74, .22), vec3f(.24, .39, .64), smoothstep(.12, .85, way.y)) + vec3f(1., .72, .39) * (6. * exp(-disc * 8.) + 42. * (1. - smoothstep(.019, .023, disc)));
  var c = mix(night, sunrise, room.dawn * room.dawn) * mix(.032, 1., smoothstep(-.12, .09, way.y)) * (1. - .79 * distant) * (1. - .95 * near);
  c = c * (1. - .52 * min(water.z, 1.)) + glow_ * vec3f(2.8, 1.9, 1.42) * water.w;
  return shown(c + fresnel * mirrored, 1.);
}
