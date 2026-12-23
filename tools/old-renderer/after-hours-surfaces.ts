// What the listening room's surfaces are made of, drawn in the room's shader: walnut boards and planks, a Persian rug,
// plaster, velvet, leather, brass, books and records.
// Each surface picks its finish with a define, FINISH_ and its name in capitals.
import { CEILING, CONSOLE, DECK, FRAME, NICHE, PRINT_AT, RUG, STACKS, TEA_TABLE, WALLS } from "../../src/graphics/after-hours-place"
import { BOOK_SETBACK } from "./library"
import door from "../../src/graphics/door.json"
import phones from "../../src/graphics/headphones.json"
import table from "../../src/graphics/lamp-table.json"
import nook from "../../src/graphics/nook.json"

/** Where the room is photographed for reflections, just above the strings. */
export const PHOTO = [0, 1, -.9] as const

// What a polished surface sees: the room, photographed once from just above the strings. The mirrored ray is
// carried to the room's walls first, so what it meets lines up with where it stands. Returns linear light.
export const SURROUNDINGS = `
uniform highp samplerCube room, morningRoom;
vec3 surroundings(vec3 from, vec3 ray, float blur) {
  float spread = log2(length(fwidth(ray)) * .5 + 1e-6);
  float soft = max(blur * 7., spread + log2(float(textureSize(room, 0).x)));
  vec3 toward = step(0., ray);
  vec3 safe = (toward * 2. - 1.) * max(abs(ray), vec3(1e-5));
  vec3 walls = (mix(vec3(${WALLS.back.toFixed(3)}, 0., ${WALLS.shelves.toFixed(3)}), vec3(${WALLS.front.toFixed(3)}, ${CEILING.toFixed(3)}, ${WALLS.curtains.toFixed(3)}), toward) - from) / safe;
  vec3 hit = from + ray * max(min(min(walls.x, walls.y), walls.z), 0.);
  vec3 seen = hit - vec3(${PHOTO.join(", ")});
  vec3 reflected = toLight(textureLod(room, seen, soft).rgb) * uElectric;
  if (uDawn > 0.) reflected += uDawn * toLight(textureLod(morningRoom, seen, soft).rgb);
  return reflected;
}`

/** The finishes, by the name a surface asks for. Glossy ones mirror the room; `glow` only shines. */
export type Finish =
  | "floor" | "rug" | "panel" | "ceiling" | "plaster" | "dark" | "velvet" | "leather" | "brass" | "wood" | "records" | "metal"
  | "shade" | "night" | "glow" | "bronze" | "walnut" | "headphones" | "jacket" | "deck" | "print" | "glass" | "display" | "books"

// Inverse of the Blender rotation around the tabletop normal, with coordinates in metres.
function unturn(degrees: number) {
  const angle = degrees * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle)
  return `mat2(${c.toFixed(7)}, ${(-s).toFixed(7)}, ${s.toFixed(7)}, ${c.toFixed(7)})`
}

// The same groups that set the records out give the shelf its soft contact shadows.
const stackShadows = STACKS.map(row => row.map(([a, b]) =>
  `smoothstep(${(a - .051).toFixed(3)}, ${(a + .024).toFixed(3)}, u) * (1. - smoothstep(${(b - .024).toFixed(3)}, ${(b + .051).toFixed(3)}, u))`
).join(" + "))

// Needs ROOM and SURROUNDINGS before it, and the varyings vWorld and vUv (and vSleeve for records).
export const SURFACES = `
#if defined(FINISH_LEATHER) || defined(FINISH_BRASS) || defined(FINISH_WALNUT) || defined(FINISH_HEADPHONES) || defined(FINISH_JACKET) || defined(FINISH_DECK)
uniform float uRoughness;
#endif
#if defined(FINISH_HEADPHONES) || defined(FINISH_DECK)
uniform float uMetal;
#endif
#if defined(FINISH_PRINT) || defined(FINISH_JACKET) || defined(FINISH_HEADPHONES) || defined(FINISH_DECK)
uniform sampler2D uPrint;
#endif
// Variants of one finish share its program and switch on these instead of on defines.
#ifdef FINISH_BRASS
uniform bool uBronze;
#endif
#ifdef FINISH_DARK
uniform bool uMetallic, uGlazed;
#endif
#if defined(FINISH_JACKET) || defined(FINISH_HEADPHONES) || defined(FINISH_DECK)
uniform bool uPrinted, uPadGrain, uVeneer, uVinyl;
#endif
#ifdef DOOR
uniform bool uAcross, uPanel, uStile;
#endif
#ifdef FINISH_SHADE
uniform sampler2D uFlax;
#endif
#ifdef FINISH_WALNUT
uniform sampler2D uWood;
#endif
#ifdef TIMBER
uniform sampler2D uTimber;
#endif
#ifdef HIDE_MAPS
uniform sampler2D uHide, uGrain;
varying vec4 vTangent;
#endif
#if defined(FINISH_FLOOR) || defined(FINISH_LEATHER) || defined(FINISH_WALNUT) || defined(FINISH_WOOD) || defined(FINISH_PANEL) || defined(FINISH_HEADPHONES) || defined(FINISH_JACKET) || defined(FINISH_DECK) || defined(FINISH_DISPLAY)
#define GLOSSY
#endif

struct Surface {
  vec3 albedo;  // diffuse colour, linear
  vec3 n;       // shading normal
  vec3 gloss;   // how much of the room it mirrors face on, 0 for none
  float blur;   // how soft that reflection is, 0 sharp to 1 a haze
  float sheen;  // light gathered at a glancing angle, for pile and fuzz
  float glow;   // how much of its own glow shows
};

float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1., 0.)), u.x), mix(hash12(i + vec2(0., 1.)), hash12(i + vec2(1., 1.)), u.x), u.y);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1., 0., 0.)), u.x), mix(hash13(i + vec3(0., 1., 0.)), hash13(i + vec3(1., 1., 0.)), u.x), u.y),
    mix(mix(hash13(i + vec3(0., 0., 1.)), hash13(i + vec3(1., 0., 1.)), u.x), mix(hash13(i + vec3(0., 1., 1.)), hash13(i + vec3(1., 1., 1.)), u.x), u.y), u.z);
}
float fbm(vec2 p) {
  float sum = 0., amp = .5;
  for (int i = 0; i < 4; i++) { sum += amp * noise(p); p = p * 2.03 + 17.1; amp *= .5; }
  return sum / .9375;
}
// 1 while a pattern of this many cycles per unit of x is larger than a pixel, falling to 0 as it shrinks past one.
float resolved(float x, float cycles) { return 1. - smoothstep(.35, 1., fwidth(x) * cycles); }
// 1 between a and b in x, softened over a pixel at each end.
float within(float x, float a, float b) {
  float w = fwidth(x) * .75 + 1e-5;
  return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x));
}

// Tilts a normal by a height field over the surface, in metres, from how it changes across the pixel.
vec3 bump(vec3 n, float height) {
  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1);
  vec3 grad = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
  return normalize(abs(det) * n - grad);
}

// Walnut's grain, running along g.x: long streaks, fine lines and a broad figure. A tint about 1.
vec3 walnut(vec2 g) {
  float streaks = fbm(vec2(g.x * .9, g.y * 30.));
  float lines = noise(vec2(g.x * 2., g.y * 260.)) * resolved(g.y, 260.);
  float figure = fbm(vec2(g.x * .35 + streaks * .6, g.y * 6.));
  float v = 1. + .42 * (streaks - .5) + .14 * (lines - .5) + .2 * (figure - .5);
  return v * mix(vec3(.95, .97, 1.04), vec3(1.05, 1., .9), streaks);
}

#ifdef LIBRARY_WOOD
// Inside the book grid the walnut darkens toward the back. The books stand from ${BOOK_SETBACK * 100} cm behind the face,
// so a board is lit only along its front edge.
vec3 libraryFinish(vec3 c, vec3 n) {
  float depth = panelPosition(vWorld).y;
  c *= 1. - smoothstep(.005, .2, depth) * mix(.55, .12, max(n.y, 0.));
  if (n.y > .5) c *= 1. - .55 * smoothstep(${(BOOK_SETBACK - .006).toFixed(3)}, ${(BOOK_SETBACK + .02).toFixed(3)}, depth);
  return c;
}
#endif

#ifdef SHELF_WOOD
vec3 shelfFinish(vec3 c, vec3 n, vec3 eye) {
  vec2 along = panelPosition(vWorld);
  float u = along.x, depth = along.y, y = vWorld.y;
  float cover = y < ${NICHE.boards[0]} ? ${stackShadows[0]}
              : y < ${NICHE.boards[1]} ? ${stackShadows[1]} : ${stackShadows[2]};
  // On the lining, the overhang and the spines block most of the light.
  float pocket = smoothstep(.005, .18, depth);
  float facing = max(n.y, 0.);
  c *= 1. - pocket * mix(.62, .08, facing);
  c *= 1. - .84 * min(1., cover) * smoothstep(.042, .09, depth);
  if (y < ${NICHE.counter + .003}) {
    vec2 gap = abs(vWorld.xz - vec2(${DECK[0].toFixed(3)}, ${DECK[1].toFixed(3)})) - vec2(.217, .17);
    c *= .095 + .905 * smoothstep(-.026, .043, max(gap.x, gap.y));
  }
  if (abs(y - ${(NICHE.boards[0] + NICHE.thickness).toFixed(3)}) < .005) {
    c *= 1. - .77 * (1. - smoothstep(.147, .19, abs(u - ${PRINT_AT}))) * smoothstep(.027, .093, depth);
  }
  // Gold bounce on the rolled shelf noses and the underside of the curved head.
  float nose = exp(-pow(abs(depth - .009) * 28., 2.));
  float edge = 1. - smoothstep(.004, .11, abs(panelRoof(u) - y));
  float satin = pow(1. - clamp(dot(-eye, n), 0., 1.), 2.);
  // A little of the amber light returns from the counter to the walnut at the back of the bay.
  vec2 delta = (vWorld.xy - vec2(${DECK[0].toFixed(3)}, ${(NICHE.counter+.2).toFixed(3)})) * vec2(2.45, 6.);
  c += uElectric * vec3(.038, .014, .005) * exp(-dot(delta, delta)) * smoothstep(.38, .42, depth);
  c += uElectric * vec3(.027, .012, .003) * (1. - smoothstep(.014, .052, abs(depth))) * (1. - max(0., -n.y));
  return c + uElectric * vec3(.16, .069, .022) * nose * (.18 + .82 * satin) * (.63 * facing + .45 * edge);
}
#endif

// Boards of the given width across uv.x, the grain along uv.y, each cut from its own part of the tree.
// groove is 1 in the fine gap between two boards.
vec3 boards(vec2 uv, float width, out float groove) {
  float i = floor(uv.x / width), x = uv.x - i * width;
  groove = 1. - smoothstep(.0015, .0035 + fwidth(uv.x), min(x, width - x));
  float id = hash11(i * .61 + 3.7);
  return walnut(vec2(uv.y + id * 13., uv.x + id * 5.)) * (.84 + .32 * id);
}

const vec2 RUG_MIDDLE = vec2(${RUG.x.toFixed(3)}, ${RUG.z.toFixed(3)});
const vec2 RUG_HALF = vec2(${(RUG.width / 2).toFixed(3)}, ${(RUG.depth / 2).toFixed(3)});
#ifdef FINISH_RUG
uniform sampler2D uWool;
#endif

// The colour of a record's spine: mostly white, cream and black, some red, a few blue, ochre, grey and green.
#ifdef FINISH_BOOKS
// Bookcloth in dark, worn colours, and the paper of two kinds of dust jacket.
vec3 bookCloth(float h) {
  return h < .17 ? vec3(.36, .08, .07) : h < .3 ? vec3(.09, .18, .13) : h < .41 ? vec3(.09, .11, .2) : h < .52 ? vec3(.24, .14, .08)
    : h < .6 ? vec3(.05, .045, .04) : h < .68 ? vec3(.47, .32, .14) : h < .76 ? vec3(.25, .25, .23) : h < .89 ? vec3(.66, .6, .49)
    : vec3(.78, .75, .68);
}
#endif
vec3 sleeve(float h) {
  return h < .26 ? vec3(.8, .76, .68) : h < .42 ? vec3(.64, .57, .46) : h < .58 ? vec3(.1, .09, .085) : h < .7 ? vec3(.58, .16, .12)
    : h < .78 ? vec3(.2, .27, .42) : h < .86 ? vec3(.66, .48, .22) : h < .93 ? vec3(.4, .38, .35) : vec3(.3, .4, .32);
}

#if defined(FINISH_WALNUT) || defined(FINISH_JACKET)
// Shared with the generator. Local x runs towards the jacket's bottom edge, y to the right.
vec2 sleevePoint(vec2 xz) {
  vec2 centre = vec2(${(table.x+phones.sleeveX).toFixed(4)}, ${(table.z+phones.sleeveZ).toFixed(4)});
  return ${unturn(phones.angle)} * ((xz - centre) * vec2(1., -1.));
}
#endif
#ifdef FINISH_JACKET
float headphonesShadow(vec2 xz) {
  vec2 p = ${unturn(phones.turn)} * (sleevePoint(xz) - vec2(${phones.forward}, ${phones.right}));
  // Project the cups from the bulb at mid-pad height. The nearer shadow at the contact line
  // stays directly under the pads. The band touches the print at the middle of its arc.
  vec2 shift = ${unturn(phones.turn)} * (sleevePoint(xz) - sleevePoint(LAMP.xz));
  vec2 q = p - .11 * shift;
  vec2 cups = vec2(abs(q.x) - .056, q.y);
  float softShadow = 1. - smoothstep(.55, 1.55, length(cups / vec2(.04, .058)));
  vec2 base = vec2(max(abs(abs(p.x) - .043) - .012, 0.), p.y);
  float contact = 1. - smoothstep(.0, .031, length(base));
  vec2 band = p - .053 * shift;
  float arc = abs(length(band + vec2(0., .071)) - .072);
  float strap = (1. - smoothstep(.0, .024, arc)) * (1. - smoothstep(-.09, -.055, band.y));
  float crown = length(vec2(p.x * .22, p.y + .143));
  return (1. - .67*softShadow) * (1. - .86*contact) * (1. - .55*strap) * (.23 + .77*smoothstep(.002, .021, crown));
}
#endif

#if defined(FINISH_BRASS) || defined(FINISH_LEATHER)
// GGX microfacets of roughness a (Blender's roughness squared): the share facing the half vector,
// and the shadowing and masking folded into the visibility term.
float facets(float nh, float a) {
  float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.;
  return a2 / (3.14159265 * d * d);
}
float unmasked(float nl, float nv, float a) {
  float a2 = a * a;
  return .5 / max(nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2), 1e-5);
}
// Glossy reflection of light arriving along l, without Fresnel. The room's diffuse light carries no 1/pi, so neither does this.
float specular(vec3 n, vec3 l, vec3 eye, float a) {
  float nl = max(dot(n, l), 0.);
  return 3.14159265 * facets(max(dot(n, normalize(l - eye)), 0.), a) * unmasked(nl, max(dot(n, -eye), 1e-4), a) * nl;
}
// An area light seen in a rough finish: use the point on it nearest the mirrored ray, and spread
// the lobe by the light's angular size to keep its energy (Karis 2013, representative point).
float ballGloss(vec3 p, vec3 n, vec3 eye, float a, vec3 centre, float radius) {
  vec3 to = centre - p, r = reflect(eye, n);
  vec3 toRay = dot(to, r) * r - to;
  vec3 l = normalize(to + toRay * min(1., radius / max(length(toRay), 1e-5)));
  float k = a / min(1., a + .5 * radius / length(to));
  return specular(n, l, eye, a) * k * k;
}
// The same for a flat disc of light facing up or down, such as an open end of the shade.
float discGloss(vec3 p, vec3 n, vec3 eye, float a, vec3 centre, float radius) {
  vec3 r = reflect(eye, n);
  float t = (centre.y - p.y) * r.y / max(r.y * r.y, 1e-6);
  vec2 at = p.xz + r.xz * (t > 0. ? min(t, 64.) : 64.) - centre.xz;
  at *= min(1., radius / max(length(at), 1e-5));
  vec3 to = vec3(centre.x + at.x, centre.y, centre.z + at.y) - p;
  float k = a / min(1., a + .5 * radius / distance(centre, p));
  return specular(n, normalize(to), eye, a) * k * k;
}
// The lamp in a glossy finish, in the units of lampLight and without Fresnel or shadow. Below or above
// the shade the finish sees the lit lining through the open end. From the side it sees the pleated
// linen. Both pass the share of the bulb that lampLight gives them. Rims as transmission() places them.
vec3 lampInGloss(vec3 p, vec3 n, vec3 eye, float a) {
  vec3 d = LAMP - p;
  float r2 = dot(d, d);
  float vertical = -d.y * inversesqrt(r2);
  float open = max(1. - smoothstep(-.56, -.4, vertical), smoothstep(.7, .82, vertical));
  float end = p.y < LAMP.y ? discGloss(p, n, eye, a, LAMP - vec3(0., .105, 0.), .192)
                           : discGloss(p, n, eye, a, LAMP + vec3(0., .129, 0.), .11);
  float side = ballGloss(p, n, eye, a, LAMP + vec3(0., .012, 0.), .15);
  return BULB * transmission(vertical) * mix(side, end, open) / (r2 + .02);
}
// The mip of the room's photograph as wide as the lobe's half width at half maximum, as surroundings() counts blur.
float lobeBlur(float a) { return max(log2(210. * a), 0.) / 7.; }
#endif

#ifdef FINISH_BRASS
const vec2 TRAY = vec2(${table.x.toFixed(3)}, ${table.z.toFixed(3)});
// The walnut tray's average colour, as the walnut finish draws it.
const vec3 WALNUT = vec3(.073, .032, .016);

// Split-sum response of a rough metal to the room it mirrors (Karis 2014, the mobile fit).
vec3 roomResponse(vec3 f0, float rough, float nv) {
  vec4 k = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  float a004 = min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + k.zw;
  return f0 * ab.x + ab.y;
}

// What a turned part sees along r. The room's photograph cannot place the tray right beside it, so
// meet the tray's top or underside and light it as the room lights the walnut. On the top only the
// lamp's own foot stands between the bulb and the wood.
vec3 seenFrom(vec3 p, vec3 r, float blur, float spread) {
  vec3 room = surroundings(p, r, blur);
  float plane = ${table.height.toFixed(3)} - (r.y > 0. ? .012 : 0.);
  float t = (plane - p.y) * r.y / max(r.y * r.y, 1e-6);
  if (t <= 0.) return room;
  vec3 hit = p + r * min(t, 8.), face = vec3(0., -sign(r.y), 0.);
  float soft = .003 + spread * t;
  float cover = 1. - smoothstep(-soft, soft, length(hit.xz - TRAY) - ${table.radius.toFixed(3)});
  float foot = .28 + .72 * smoothstep(-.002, .017, length(hit.xz - LAMP.xz) - ${table.base});
  return mix(room, WALNUT * (directLight(hit, face, foot) + fillLight(hit, face)), cover);
}

// Spun brass and brushed bronze, turned on a lathe. The turning lines tip the facets along the profile,
// so the room and the lamp stretch along it. Nothing here glows on its own: all of it is the room,
// the lamp and the tray, reflected at the part's roughness.
vec3 turnedMetal(Surface s, vec3 eye, float facing) {
  float METAL = uBronze ? .89 : .94, TURNING = uBronze ? .55 : .4;
  // The lamp turns about its stem, the table about its pedestal. The door's lever is not turned.
  bool lamp = vWorld.y > ${table.height.toFixed(3)} && length(vWorld.xz - LAMP.xz) < .1;
  vec2 radial = vWorld.xz - (lamp ? LAMP.xz : TRAY);
  float turned = 1. - smoothstep(.5, .8, length(vWorld.xz - TRAY));
  vec3 around = normalize(vec3(-radial.y, 0., radial.x) + vec3(1e-5, 0., 0.));
  vec3 profile = normalize(cross(s.n, around) + vec3(0., 1e-5, 0.));
  // Fine lines one ring to the next and a slightly uneven burnish, fixed to the metal.
  float angle = atan(radial.y, radial.x);
  float along = mix(vWorld.y, length(radial), abs(s.n.y));
  float lines = (noise(vec2(along * 1460., angle * 9.)) - .5) * resolved(along, 1460.);
  float burnish = fbm(vec2(angle * 1.6, along * 7.)) - .5;
  float rough = clamp(uRoughness * (1. + .3 * burnish), .05, 1.), a = rough * rough;
  vec3 f0 = mix(vec3(.04), s.albedo, METAL) * (1. + .12 * lines + .1 * burnish);
  float tilt = TURNING * rough * turned, blur = lobeBlur(a), nv = max(dot(s.n, -eye), 1e-4);
  vec3 room = vec3(0.), bulb = vec3(0.);
  for (int i = -2; i <= 2; i++) {
    float w = i == 0 ? .375 : abs(i) == 1 ? .25 : .0625;
    vec3 n = normalize(s.n + float(i) * .5 * tilt * profile);
    room += w * seenFrom(vWorld, reflect(eye, n), blur, 1.29 * a);
    bulb += w * lampInGloss(vWorld, n, eye, a);
  }
  // Nothing stands between the lamp's own brass and its shade. The bulb's shadow map would treat the stem,
  // lit across by the wide lining, as turned away from a point.
  float visible = lamp ? 1. : lampVisibility(vWorld, s.n);
  vec3 light = directLight(vWorld, s.n, visible) + fillLight(vWorld, s.n) * cornerShade(vWorld, s.n);
  vec3 fresnel = f0 + (1. - f0) * pow(1. - nv, 5.);
  return s.albedo * (1. - METAL) * light + roomResponse(f0, rough, nv) * room + fresnel * bulb * visible;
}
#endif

// The light of the lamp's bulb on a glossy surface, seen through its shade: a tight highlight on a polished finish, broad on a soft one.
vec3 glint(vec3 p, vec3 n, vec3 eye, float blur) {
  #ifdef FINISH_LEATHER
  // Leather mirrors the whole shade at its own roughness: a broad brown lobe with the lit linen at its centre.
  return lampInGloss(p, n, eye, max(uRoughness * uRoughness, .002));
  #endif
  vec3 d = LAMP - p;
  float r2 = dot(d, d);
  vec3 l = d * inversesqrt(r2);
  float power = mix(500., 14., blur);
  #if defined(FINISH_WALNUT) || defined(SLAT) || defined(FINISH_FLOOR)
  // Spread the shade's reflection over the satin oil finish.
  power = 18.;
  #endif
  #if defined(FINISH_HEADPHONES) || defined(FINISH_JACKET)
  power = mix(80., 8., blur);
  #endif
  float spec = pow(max(dot(n, normalize(l - eye)), 0.), power) * (power + 2.) / 8.;
  float open = max(1. - smoothstep(-.72, -.36, -l.y), smoothstep(.56, .86, -l.y));
  return BULB * mix(.4, 1., open) * spec * max(dot(n, l), 0.) / (r2 + .02);
}

#ifdef FINISH_VELVET
// The pile scatters light back along the fabric. Use the Imageworks "Charlie"
// distribution for the lamp and a broad grazing response for the room fill.
vec3 velvetSheen(Surface s, vec3 eye, float facing) {
  vec3 bulb = LAMP - vWorld;
  vec3 l = normalize(bulb);
  float nl = max(dot(s.n,l), 0.);
  float nh = max(dot(s.n,normalize(l-eye)), 0.);
  float invRoughness = 3.2;
  float distribution = (2. + invRoughness) * pow(max(1. - nh*nh, 0.), .5*invRoughness) / 6.283185;
  float visibility = .25 / max(nl + facing - nl*facing, .08);
  float lamp = distribution * visibility * nl / (.5 + dot(bulb,bulb));
  float roomSheen = pow(1. - facing, 2.15) * (.74 + .55 * nl);
  return s.albedo * (vec3(1.42, 1.01, .65) * roomSheen + BULB * 16. * lamp);
}
#endif

#ifdef FINISH_NIGHT
uniform float uTime;
// Distances on the outer face of the pane in metres. xy bends the view, z is
// water coverage and w catches a small inverted image of the sky in each bead.
vec4 bead(vec2 delta, vec2 radius, float pixel) {
  vec2 q = delta / radius;
  float r = length(q);
  float edge = clamp(pixel / radius.x, .08, 2.);
  float cover = (1. - smoothstep(1. - edge, 1. + edge, r)) * min(1., radius.x / pixel);
  vec2 glint = q - vec2(.16, -.44);
  return cover * vec4(q, 1., exp(-7. * dot(glint, glint)) + .18 * smoothstep(.62, .95, r));
}
vec4 pinnedRain(vec2 p, float spacing, float pixel) {
  vec2 cell = floor(p / spacing);
  vec2 centre = .18 + .64 * vec2(hash12(cell), hash12(cell + 18.3));
  float size = hash12(cell + 41.);
  float radius = spacing * (.024 + .103 * size * size);
  return bead((fract(p / spacing) - centre) * spacing, radius * vec2(1., 1. + .32 * size), pixel);
}
vec4 trickle(vec2 p, float pixel) {
  // A drop gathers, slips in short bursts, then leaves a thinning wet track.
  vec2 span = vec2(.068, .43);
  vec2 cell = floor(p / span);
  float seed = hash12(cell);
  float cycle = uTime / (15. + 19. * seed) + hash12(cell + 8.);
  float age = fract(cycle);
  float lane = hash12(cell + floor(cycle) + 31.);
  float slide = smoothstep(.13, .52, age);
  float fall = slide - .017 * sin(52. * slide);
  vec2 d = (fract(p / span) - vec2(.2 + .6 * lane, .91 - .81 * fall)) * span;
  d.x += .0016 * sin(86. * p.y + 29. * seed) + .0006 * sin(207. * p.y);
  float radius = .003 + .0016 * lane;
  vec4 drop = bead(d, radius * vec2(1., 1.35 + .55 * slide), pixel);
  float trail = smoothstep(.002, .01, d.y) * (1. - smoothstep(.01, .13, d.y))
    * smoothstep(0., .025, .81 * span.y * fall - d.y);
  float width = .00045 + .0007 * noise(vec2(p.y * 134., seed * 73.));
  float film = trail * (1. - smoothstep(0., width + pixel, abs(d.x))) * min(1., width / pixel);
  drop += film * vec4(.35 * sign(d.x), 0., .35, .18);
  return drop * smoothstep(0., .035, age) * (1. - smoothstep(.52, .74, age));
}
// Intersect the view through the fixed pane with two stands outside. Only the silhouettes
// from Winter Clearing's eight-by-eight spruce atlas are visible against the sky.
uniform sampler2D uTrees;
float treeline(vec2 hit, float height, float crown, float offset) {
  vec2 p = hit / height * vec2(1.5, 1.) + vec2(offset, 1. - crown / height);
  float id = floor(p.x);
  vec2 tile = floor(8. * vec2(hash11(id + 15.3), hash11(id + 72.9)));
  vec2 uv = vec2(fract(p.x), p.y + .085 * hash11(id + 8.6));
  float alpha = textureGrad(uTrees, (tile + clamp(uv,.005,.995)) / 8., dFdx(p)/8., dFdy(p)/8.).a;
  return smoothstep(.17, .78, alpha) * (1. - smoothstep(.975, 1., uv.y));
}
vec3 throughWindow(vec3 eye) {
  float pixel = max(.0001, .55 * length(fwidth(vWorld.xy)));
  vec4 water = pinnedRain(vWorld.xy, .024, pixel) + .65 * pinnedRain(vWorld.xy + .13, .009, pixel);
  water += trickle(vWorld.xy + vec2(.019, .127), pixel);
  water *= 1. - smoothstep(.0, .85, uDawn);
  vec3 ray = vec3(eye.xy, -eye.z);
  float fresnel = .025 + .22 * pow(1. - max(eye.z, 0.), 5.);
  eye = normalize(eye - vec3(.31 * water.xy, 0.));
  vec2 slope = eye.xy / max(eye.z, .001);
  float distant = treeline(vWorld.xy + slope * 12., 10., 4.95, -.10);
  float nearTrees = treeline(vWorld.xy + slope * 4., 6.8, 4.46, .69);
  vec3 sky = uGlow * vec3(.74, 1., 1.03) * mix(1.41, .56, smoothstep(.0, .67, eye.y));
  // The first light sits low behind the trees. The upper sky stays cool.
  vec3 sunrise = mix(vec3(1.8, .74, .22), vec3(.24, .39, .64), smoothstep(.12, .85, eye.y));
  float disc = length(eye - normalize(MORNING));
  sunrise += vec3(1., .72, .39) * (6. * exp(-disc * 8.) + 42. * (1. - smoothstep(.019, .023, disc)));
  sky = mix(sky, sunrise, uDawn * uDawn);
  sky *= mix(.032, 1., smoothstep(-.12, .09, eye.y));
  sky *= (1. - .79 * distant) * (1. - .95 * nearTrees);
  sky = sky * (1. - .52 * min(water.z, 1.)) + uGlow * vec3(2.8, 1.9, 1.42) * water.w;
  return sky + fresnel * surroundings(vWorld, ray, .055);
}
#endif

void dress(inout Surface s) {
#if defined(TIMBER)
  // Stain the scanned veneer in linear light. The vertex tint carries both
  // the variation between cuts and the shadow in the eased joints.
  vec3 cut = texture(uTimber, vUv).rgb / vec3(.46, .28, .18);
  float grain = dot(cut, vec3(.26, .6, .14));
  s.albedo *= vTint * mix(vec3(grain), cut, .42);
  #ifdef FINISH_FLOOR
  // At a grazing angle the entire bevel can fit inside a pixel. Fade its
  // specular response into the surrounding surface before it starts to sparkle.
  float footprint = length(fwidth(vWorld.xz));
  s.n = normalize(mix(s.n, vec3(0., 1., 0.), smoothstep(.0012, .005, footprint)));
  vec2 p = vWorld.xz;
  float pore = noise(vUv * vec2(148., 952.)) - .5;
  float detail = 1. - smoothstep(.0006, .0018, length(fwidth(vUv)));
  s.n = bump(s.n, .00017 * grain + .000065 * pore * detail);
  // The raised wool binding shades the floor all around the rug.
  float gap = length(max(abs(p - RUG_MIDDLE) - RUG_HALF, vec2(0.)));
  float contact = .26 + .74 * smoothstep(0., .027, gap);
  s.albedo *= contact;
  s.gloss = vec3(.038, .029, .021) * contact * clamp(grain, .36, 1.27);
  s.blur = clamp(.65 - .12 * grain + .07 * pore * detail, .435, .74);
  #endif
#elif defined(FINISH_RUG)
  // The map holds the dyed knots. Short wool fibres and the cord wrap catch the light.
  vec2 wool = vUv * (2. * RUG_HALF);
  vec2 edge = RUG_HALF - abs(wool - RUG_HALF);
  float cord = 1. - smoothstep(.008, .012, min(edge.x, edge.y));
  float along = edge.x < edge.y ? wool.y : wool.x;
  float wraps = cos(along * 2856.) * resolved(along, 455.);
  float nap = noise(wool * vec2(390., 485.)) - .5;
  float tuft = noise(wool * 108.) - .5;
  float detail = 1. - smoothstep(.002, .011, length(fwidth(wool)));
  vec3 dye = texture(uWool, vUv).rgb;
  // Muted madder under the case, lighter flax and ochre where the lamp grazes the pile.
  float flax = smoothstep(.035, .16, dye.g);
  s.albedo = dye * mix(vec3(.61, .79, .87), vec3(1.26, 1.13, 1.06), flax);
  s.albedo *= 1. + .52 * tuft + .46 * nap * detail;
  s.albedo = mix(s.albedo, vec3(.102, .029, .017) * (1. + .42 * wraps), cord);
  s.n = bump(s.n, .00078 * tuft + .00048 * nap * detail + .00021 * wraps * cord);
  s.sheen = .57 + .76 * flax;
#elif defined(FINISH_PANEL)
  // Vertical walnut boards with a fine groove between them, oiled to a low sheen.
  float groove;
  s.albedo *= boards(vUv, .14, groove) * (1. - .18 * groove);
  s.albedo *= .84 + .57 * fbm(vUv * vec2(70., 1.4));
  s.n = bump(s.n, -.00076 * groove);
  s.gloss = vec3(.03);
  s.blur = .62;
  if (vWorld.x > ${WALLS.front.toFixed(3)} - .001) {
    // The stepped casing extends 69 mm past the inside of the jamb.
    vec2 trim = vec2(abs(vWorld.z - ${door.z}) - ${(door.width / 2 + door.gap + .069).toFixed(3)},
                     vWorld.y - ${(door.height + door.undercut + door.gap + .069).toFixed(3)});
    float contact = .44 + .56 * smoothstep(0., .032, length(max(trim, vec2(0.))));
      // The frame stands just clear of the wall. The console casts a softer shadow below.
      vec2 frame = abs(vWorld.zy - vec2(${CONSOLE.z}, ${FRAME.height} - .024)) - vec2(${FRAME.halfWidth}, ${FRAME.halfHeight});
      vec2 below = (vWorld.zy - vec2(${CONSOLE.z}, .54)) / vec2(${CONSOLE.halfWidth}, .25);
      contact *= 1. - .65 * exp(-32. * length(max(frame, vec2(0.))));
      contact *= 1. - .55 * exp(-pow(abs(below.x), 6.) - below.y * below.y);
    s.albedo *= contact;
    s.gloss *= contact;
  }
#elif defined(FINISH_PLASTER)
  // Successive diagonal strokes of tinted lime overlap on the curved substrate.
  vec2 p = vUv;
  vec2 wash = vec2(fbm(p * 2.4 + 3.1), fbm(p * 3.3 - 11.7)) - .5;
  vec2 q = p + .16 * wash;
  float first = fbm(vec2(q.x - .57 * q.y, q.y + .57 * q.x) * vec2(3., 8.5));
  float second = fbm(vec2(q.x + .82 * q.y, q.y - .82 * q.x) * vec2(4.5, 11.) + 7.);
  float pigment = .53 * wash.x + .29 * wash.y + .37 * (first - .5) + .22 * (second - .5);
  float grit = noise(p * 132.) - .5;
  float sand = (noise(p * 410.) - .5) * (1. - smoothstep(.002, .009, length(fwidth(p))));
  s.albedo *= vec3(.98, .925, .93) + vec3(1.19, 1., .87) * pigment + .139 * grit + .21 * sand;
  s.n = bump(s.n, .0012 * first + .00045 * grit + .00021 * sand);
  // Contact with the end of the lining, the ceiling and the back of the seat.
  float seat = 1. - smoothstep(1.77, 2.02, p.x);
  s.albedo *= (.29 + .71 * smoothstep(0., .038, p.x)) * (.53 + .47 * smoothstep(0., .49, ${CEILING} - p.y));
  s.albedo *= 1. - .69 * seat * (1. - smoothstep(.78, 1.01, p.y));
#elif defined(FINISH_DARK)
  s.albedo *= .9 + .2 * fbm(vUv * 2.);
  if (uMetallic) {
    s.gloss = s.albedo * .88;
    s.albedo *= .28;
    s.blur = .15;
  } else if (uGlazed) {
    s.gloss = vec3(.06);
    s.blur = .12;
  }
  #ifdef FELT
  float gap = abs(fract(vUv.x / ${nook.pitch}) - .5) * ${nook.pitch} - ${nook.width / 2};
  s.albedo *= (.26 + .58 * smoothstep(0., .018, gap)) * (.72 + .56 * noise(vUv * 290.));
  #endif
#elif defined(FINISH_VELVET)
  // The nap follows the cloth around each return. The folds shade one another at the back.
  float front = smoothstep(.057, .157, ${WALLS.curtains} - vWorld.z);
  float pile = noise(vUv * vec2(750., 590.));
  float stroke = fbm(vUv * vec2(21., 1.8));
  float fleck = noise(vUv * vec2(240., 155.));
  float fromHem = 1. - vUv.y;
  float seam = within(fromHem, .0745, .0765);
  float lip = within(fromHem, .0728, .0745);
  float thread = .5 + .5 * cos(vUv.x * 1050.) * resolved(vUv.x, 167.);
  s.albedo *= (.06 + .94 * front) * (.22 + .72 * stroke + .25 * fleck + .52 * pile);
  s.albedo *= (.36 + .64 * smoothstep(.002, .087, vWorld.y)) * (.32 + .68 * smoothstep(0., .23, ${CEILING} - vWorld.y));
  s.albedo *= 1. + seam * (.72 * thread - .55) + .49 * lip;
  s.n = bump(s.n, .00013 * fleck + .00024 * seam * thread);
#elif defined(FINISH_LEATHER)
  // A dielectric hide. The room it mirrors is as soft as its roughness, which also holds back the glancing reflection.
  s.blur = lobeBlur(uRoughness * uRoughness);
  s.gloss = vec3(.04);
  #ifdef HIDE_MAPS
  // The GLB stores sRGB dye and tangent-space grain. Three decodes only the dye.
  s.albedo *= texture(uHide, vUv).rgb;
  s.albedo *= mix(.52, 1., smoothstep(.035, .31, vWorld.y));
  vec3 t = normalize(vTangent.xyz - s.n * dot(s.n, vTangent.xyz));
  vec3 b = cross(s.n, t) * vTangent.w;
  vec3 grain = texture(uGrain, vUv).xyz * 2. - 1.;
  s.n = normalize(mat3(t, b, s.n) * grain);
  #endif
#elif defined(FINISH_WALNUT)
  float gap = length(vWorld.xz - LAMP.xz) - ${table.base};
  float contact = .28 + .72 * smoothstep(-.002, .017, gap);
  vec2 edge = abs(sleevePoint(vWorld.xz)) - ${phones.side / 2};
  contact *= .24 + .76 * smoothstep(-.001, .009, length(max(edge, vec2(0.))));
  s.albedo = texture(uWood, vUv).rgb * contact * .8;
  s.gloss = vec3(.026 * contact);
  s.blur = uRoughness;
#elif defined(FINISH_JACKET)
  if (uPrinted) s.albedo = texture(uPrint, vUv).rgb;
  s.albedo *= .69;
  s.gloss = vec3(.011);
  s.blur = uRoughness;
#elif defined(FINISH_DISPLAY)
  s.albedo = vec3(.87 + .19 * noise(vWorld * 420.));
  s.gloss = vec3(.026);
  s.blur = .31;
#elif defined(FINISH_PRINT)
  s.albedo = texture(uPrint, vUv).rgb * (.76 + .24 * smoothstep(.0, .1, vUv.y));
#elif defined(FINISH_HEADPHONES) || defined(FINISH_DECK)
  if (uVeneer) s.albedo *= walnut(vec2(vWorld.x + vWorld.z, vWorld.y * 1.8));
  if (uVinyl) {
  vec2 radial = vWorld.xz - vec2(${(DECK[0] - .047).toFixed(3)}, ${DECK[1].toFixed(3)});
  float r = length(radial);
  float tracks = within(fract((r - .056) * 56.), .04, .956) * within(r, .056, .147);
  float grooves = .5 + .5 * sin(r * 7900.) * resolved(r, 1257.);
  vec2 light = normalize(cameraPosition.xz - vWorld.xz + vec2(.16, .07));
  float shine = pow(abs(dot(light, normalize(radial))), 18.);
  s.albedo += vec3(.065, .052, .041) * tracks * (1. + grooves) * shine;
  }
  if (uPrinted) s.albedo = texture(uPrint, vUv).rgb;
  // fwidth stays outside the branch, where every pixel of a quad still runs it.
  float padDetail = 1. - smoothstep(.0004, .0018, length(fwidth(vWorld)));
  if (uPadGrain) s.n = bump(s.n, .000044 * noise(vWorld * 1050.) * padDetail);
  s.gloss = mix(vec3(.04), s.albedo, uMetal);
  s.albedo *= 1. - .78 * uMetal;
  s.blur = uRoughness;
#elif defined(FINISH_WOOD)
  #ifdef GRAIN
  vec2 grain = GRAIN;
  #else
  vec2 grain = vUv;
  #endif
  s.albedo *= walnut(grain);
  s.gloss = vec3(.035);
  s.blur = .5;
    #ifdef DECOR_WOOD
    // The two pots, books and saucer sit directly on their respective tops.
    float contact = 1.;
    if (vWorld.x > 3.8 && vWorld.y > .753 && vWorld.y < .761) {
      vec2 q = vWorld.xz - vec2(${CONSOLE.x}, ${CONSOLE.z});
      float bottle = length(q - vec2(.013, -.611)) - .078;
      float vase = length(q - vec2(-.037, -.432)) - .049;
      vec2 books = abs(q - vec2(0., .452)) - vec2(.116, .162);
      float distanceToBase = min(min(bottle, vase), length(max(books, vec2(0.))));
      contact -= .8 * exp(-38. * max(0., distanceToBase));
    } else if (vWorld.x < -2. && vWorld.y > .533 && vWorld.y < .54) {
      vec2 saucer = vec2(${TEA_TABLE.x}, ${TEA_TABLE.z}) + vec2(.037, -.059);
      contact -= .84 * exp(-58. * max(0., length(vWorld.xz - saucer) - .06));
    }
    s.albedo *= contact;
    s.gloss *= contact;
    #elif defined(SLAT)
  // U packs a board number and its local width. V runs from the face back into the felt.
  float board = floor(vUv.x), relief = 1. - vUv.y;
  float face = smoothstep(.83, 1., relief);
  float oil = hash11(board + 3.14);
  float taper = (.055 + .945 * smoothstep(0., 1.29, ${CEILING} - vWorld.y)) * (.08 + .92 * smoothstep(0., .92, vWorld.y));
  float shade = (.048 + .19 * max(0., relief) + .762 * face) * taper;
  float fibre = noise(vec2(grain.x * 2.8, grain.y * 190. + 1.7 * noise(grain * 3.))) - .5;
  float edge = ${nook.width / 2} - abs(fract(vUv.x) - .5);
  float bevel = (1. - smoothstep(0., .0038, edge)) * smoothstep(.74, .96, relief);
  float pores = noise(vec2(grain.x * 26., grain.y * 650.)) - .5;
  s.albedo *= (.69 + .54 * oil + .48 * fibre * resolved(grain.y, 190.) + .21 * pores * resolved(grain.y, 650.)) * shade;
  s.albedo *= vec3(1., .94, .89) + vec3(.42, .56, .67) * bevel;
  s.gloss = vec3(.023, .016, .011) * shade * (1. + 2.5 * bevel);
  s.blur = .84;
  #elif defined(DOOR)
  if (uPanel) {
  // Matched veneer leaves and the soft shadow of the moulding around the inset.
  float across = abs(vWorld.z - ${door.z});
  float edge = min(${(door.width / 2 - .132).toFixed(3)} - across,
                   min(vWorld.y - ${(door.undercut + .194).toFixed(3)}, ${(door.undercut + door.height - .132).toFixed(3)} - vWorld.y));
  float figure = fbm(vec2(vWorld.y * .95, 33. * across + .6 * sin(4. * vWorld.y + 19. * across)));
  s.albedo *= (.52 + .91 * figure) * (.31 + .69 * smoothstep(0., .029, edge));
  s.gloss *= smoothstep(.0, .02, edge);
  s.blur = .41;
  } else if (uStile) {
  // Contact at the rose and a softer shadow below the projecting grip.
  vec2 rose = vWorld.zy - vec2(${(door.z + door.width / 2 - .063).toFixed(3)}, 1.035);
  vec2 lever = rose - vec2(clamp(rose.x, -.131, 0.), -.041);
  float contact = (.29 + .71 * smoothstep(.026, .043, length(rose)))
                * (.67 + .33 * smoothstep(0., .06, length(lever)));
  s.albedo *= contact;
  s.gloss *= contact;
  }
  #endif
#elif defined(FINISH_RECORDS)
  // One print per jacket. Folds catch a narrow highlight with a darker edge where two meet.
  float id = vSleeve.y;
  vec3 ink = sleeve(hash11(id * 91.4));
  float edge = abs(vSleeve.x) * 2.;
  float label = within(vUv.y, .068, .12 + .095 * id);
  float type = within(vUv.y, .37 + .2 * id, .92) * within(edge, -.1, .37);
  float letters = smoothstep(.24, .76, hash11(floor(vUv.y * (82. + 93. * id)) + id)) * resolved(vUv.y, 71.);
  vec3 printInk = ink.r > .5 ? vec3(.12, .09, .07) : vec3(.85, .77, .57);
  vec3 spine = mix(ink, printInk, .5 * max(type * letters, label * step(.74, id)));
  spine *= 1. - .46 * smoothstep(.48, 1., edge);
  vec2 art = vUv - vec2(.33 + .34 * id, .32 + .23 * id);
  float field = id < .55 ? length(art) : max(abs(art.x), abs(art.y));
  vec3 cover = mix(ink, printInk, .32 * within(field, .16 * id, .18 + .21 * id));
  s.albedo = toLight(mix(spine * 1.125, cover * .24, vSleeve.z));
  s.albedo *= (.57 + .52 * smoothstep(0., .074, vUv.y)) * (.71 + .55 * hash11(id * 57.));
  s.sheen = .18;
#elif defined(FINISH_BOOKS)
  // On the unit box, x runs across the spine, y up it and z from the fore-edge to the spine.
  float id = vBook.w;
  vec3 box = vBook.xyz;
  float pick = hash11(id * 47.3);
  bool jacketed = pick >= .76;
  vec3 cloth = bookCloth(pick);
  vec3 paper = vec3(.79, .75, .65) * (.9 + .1 * hash11(id * 7.9));
  vec3 colour = cloth;
  float gloss = jacketed ? .022 : .012, foil = 0.;
  if (vFace.z > .5) {
    // The spine. Foil rules at head and tail, a label or a band, and a column of title type.
    float y = box.y, x = abs(box.x);
    float rules = within(abs(y), .4, .41) + within(abs(y), .425, .432);
    float titled = within(y, -.08, .3) * within(x, 0., .2);
    float letters = smoothstep(.3, .75, hash11(floor(y * 70.) + id * 31.)) * resolved(y, 70.);
    if (jacketed) {
      colour = mix(cloth, bookCloth(hash11(id * 3.1) * .76), within(y, -.42, -.27));
      colour = mix(colour, vec3(.09, .07, .06), titled * letters * .8);
    } else {
      float label = step(.55, hash11(id * 5.3)) * within(y, .16, .32) * within(x, 0., .4);
      colour = mix(colour, mix(vec3(.12, .06, .04), paper, step(.8, hash11(id * 9.7))), label);
      foil = max(rules * step(.3, hash11(id * 2.3)), titled * letters * (1. - label));
    }
    // The rounded back of the spine turns away at its edges.
    colour *= 1. - .38 * smoothstep(.28, .5, x);
  } else if (abs(vFace.y) > .5) {
    // Head and tail: the page block inside the squares of the boards, a little dusty on top.
    float pages = within(abs(box.x), 0., .42) * within(box.z, -.5, .46);
    colour = mix(cloth * .8, paper * (vFace.y > 0. ? .82 : .7) * (.93 + .07 * noise(vec2(box.x * 40., id))), pages);
  } else if (vFace.z < -.5) {
    colour = paper * .62;
  } else {
    // The boards, mostly hidden against their neighbours.
    colour = cloth * .45;
  }
  // Each book sits in the shadow of the shelf where it stands.
  colour *= .62 + .38 * smoothstep(-.5, -.43, box.y);
  s.albedo = toLight(mix(colour, vec3(.62, .45, .2), foil));
  s.gloss = vec3(gloss) + foil * vec3(.5, .38, .18);
  s.blur = mix(.6, .28, foil);
  s.sheen = jacketed ? .04 : .12;
#endif
}`
