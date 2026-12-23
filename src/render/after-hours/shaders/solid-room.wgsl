// The lamp and the cove light the piano. Its black lacquer mostly shows the room.
const KEY_TINT = vec3f(1., .96, .88); const KEY_FLOOR = vec3f(.006, .004, .002); const KEY_MIRROR = vec3f(.083, .061, .038);
const LIVELY = vec3f(.10, .06, .025);
fn skylight() -> vec3f { return vec3f(.006, .0045, .0035); }
fn keytop() -> vec3f { return vec3f(.035, .03, .026); }
fn keylight() -> vec3f { return vec3f(.14, .071, .035) * room.electric; }
fn edgelight() -> vec3f { return vec3f(0.); }
fn metalLight(facing: f32, reflected: vec3f, spec: f32) -> vec3f { return .016 + reflected * 1.6 + .22 * spec; }
/** Light pools at the back of a held key and falls off toward the player's fingers. */
fn struck(c: vec3f, p: vec3f) -> vec3f { return c + toLight(room.tint) * (.085 + .95 * exp(-17. * abs(p.z - .040))); }
fn plateLamp(p: vec3f, ray: vec3f) -> vec3f { let to = LAMP - p; return bulb() * (2. / (.2 + dot(to, to))) * pow(max(dot(ray, normalize(to)), 0.), 140.); }

fn aligned(p: vec3f, smooth_: vec3f, n: vec3f, kind: f32) -> vec3f {
  if (kind > 6.5) { return n; }
  if (p.y > .997) { let d = dot(smooth_, LID); return normalize(mix(n, LID * sign(d), smoothstep(.998, .9999, abs(d)))); }
  // Round the bent side the smooth normal stays. Flat facets would make narrow reflections jump from one to the next as the camera turns.
  if (abs(kind - 1.) < .5 && abs(smooth_.y) < .25) {
    // The straight cheek and spine share normals with the bevels at their ends. Ease those out before they can streak across the flat.
    let straight = 1. - smoothstep(.55, .59, -p.z) * step(0., p.x); let flatness = straight * smoothstep(.986, .998, abs(smooth_.x)); let turn = smoothstep(.08, .25, abs(smooth_.y));
    return normalize(vec3f(smooth_.x, vec2f(smooth_.y * turn, smooth_.z) * (1. - flatness)));
  }
  return n;
}

@group(0) @binding(13) var eveningStrings: texture_2d<f32>;
@group(0) @binding(14) var morningStrings: texture_2d<f32>;
@group(0) @binding(15) var pianoField: texture_3d<f32>;
/** The lid and the rim mirror a photograph of the strings and the casting. */
fn mirroredStrings(hit: vec2f, across: f32, beyond: vec3f) -> vec3f {
  let at = .5 + (hit - STRINGS_AT) / STRINGS_SIZE; var c = textureSampleLevel(eveningStrings, edge, at, 1.4);
  if (room.dawn > 0.) { c = mix(c, textureSampleLevel(morningStrings, edge, at, 1.4), room.dawn); }
  // Where nothing was photographed the alpha is 1.
  return mix(beyond, toLight(c.rgb) * vec3f(.23, .17, .102), 1. - smoothstep(.2, 1., c.a));
}
/** The lamp and the cove, from a grid around the piano that holds the cove's light along each axis and how much of the bulb is seen. */
fn electricLight(p: vec3f, n: vec3f) -> vec3f {
  if (room.electric <= 0.) { return vec3f(0.); }
  let cells = PIANO_GRID / vec3f(2., 1., 1.); let st = clamp((p - PIANO_LOW) / PIANO_SIZE, .5 / cells, 1. - .5 / cells);
  let a = textureSampleLevel(pianoField, edge, vec3f(st.x * .5, st.yz), 0.); let b = textureSampleLevel(pianoField, edge, vec3f(st.x * .5 + .5, st.yz), 0.);
  let strip = mix(b.rgb, a.rgb, step(vec3f(0.), n)); let visibility = mix(b.a, a.a, smoothstep(.7, .99, n.y));
  return lampLight(p, n, visibility) + room.electric * COVE_LIGHT / COVE_LIGHT.r * dot(strip * strip, n * n);
}
fn lampsOn(p: vec3f, n: vec3f) -> vec3f {
  // The lid shades the bass side of the plate and the strings under the hinge.
  let underLid = (1. - smoothstep(-.45, -.1, p.z)) * (1. - smoothstep(.889, .987, p.y));
  let light = (electricLight(p, n) + windowLight(p, n) + bounced(p, n)) * (1. - .58 * underLid * (1. - smoothstep(-.70, .265, p.x)));
  // The ivory stays readable where the sun strikes the keyboard.
  return light / select(1., 1. + room.dawn * .78 * light.r, p.y < .752 && p.z > 0. && abs(p.x) < .615);
}
/** The lamp skims the Pianist's shoulders from behind, and the cove catches the head and hands from the other side. At dawn it is the window. */
fn figure(p: vec3f, n: vec3f, v: vec3f, colour: vec3f, roughness: f32, metal: f32, bend: vec3f) -> vec3f {
  let pane = normalize(WINDOW - p); let cove = normalize(vec3f(-.48, .8, -.58)); let high = smoothstep(.38, 1.1, p.y); let key = pow(max(.8 * dot(n, cove) + .2, 0.), 1.4);
  let gloss = pow(max(dot(n, normalize(cove + v)), 0.), 36.); let hands = (1. - smoothstep(.14, .36, p.z)) * smoothstep(.65, .8, p.y); let open = .5 + .5 * dot(n, pane);
  var light = directLight(p, n, lampVisibility(p, n)); light = light / (1. + room.dawn * .17 * light.r) + fillLight(p, n) * (room.electric * 2.3 + room.dawn * mix(.34, 1., open * open));
  // The first sun warms the porcelain.
  light *= mix(vec3f(1.), vec3f(1.3, 1.06, .84), room.dawn);
  var c = colour * (1. - metal) * (light * .63 + room.electric * vec3f(.62, .43, .29) * key) * (.46 + .54 * high + room.electric * 1.1 * hands);
  let turned = 1. - clamp(dot(n, v), 0., 1.); let seen = surroundings(p, reflect(-v, n), .3);
  // Brass and gold mirror mostly how bright the red room is, or they turn to copper.
  let warm = mix(dot(seen, vec3f(.3, .6, .1)) * vec3f(1.15, .95, .8), seen, .3); c += mix(seen * (.04 + .5 * pow(turned, 5.)), colour * (vec3f(.034, .028, .024) + 3.6 * warm), metal);
  return c + room.electric * vec3f(1., .67, .39) * mix(vec3f(1.), colour, metal) * (.22 + .78 * high) * (.3 * gloss + pow(turned, 3.) * (.46 * max(dot(n, normalize(LAMP - p)), 0.) + .19 * key));
}
/** Little of the glow lies over the polish like haze. */
@fragment fn lamplit(i: Solid) -> @location(0) vec4f { pixel = i.at.xy; return vec4f(shade(i), .2); }
@fragment fn away(i: Solid) -> @location(0) vec4f { return vec4f(distance(i.world, view.eye.xyz)); }
