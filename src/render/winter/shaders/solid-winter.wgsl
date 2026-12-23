// Moonlight from above, and the lantern on the ice lighting the piano's side and its underside warm. The aurora turns the cold lights with the rest of the clearing.
fn opensky() -> vec3f { return nightsky() / vec3f(.0204, .0326, .0650); }
fn moonlight() -> vec3f { return skyglow() / vec3f(.1127, .1530, .2492); }
fn skylight() -> vec3f { return vec3f(.05, .07, .13) * opensky(); }
fn keytop() -> vec3f { return vec3f(.05, .06, .09) * opensky(); }
fn keylight() -> vec3f { return vec3f(.34, .42, .70) * moonlight(); }
fn edgelight() -> vec3f { return vec3f(.25, .32, .60) * moonlight(); }
fn lampsOn(p: vec3f, n: vec3f) -> vec3f { return lanternLight(p, n) * pastCase(p); }
fn gilt() -> vec3f { return (nightsky() + skyglow() * .5) * 1.6; }
const LIVELY = vec3f(.05, .20, .20);
const HELD = vec3f(1., .70, .32);
fn figure(world: vec3f, n: vec3f, v: vec3f, colour: vec3f, roughness: f32, metal: f32, bend: vec3f) -> vec3f {
  let rough = min(max(roughness, .0525) + max(bend.x, max(bend.y, bend.z)), 1.); let base = colour * (1. - metal); let specular = mix(vec3f(.04), colour, metal);
  let d = LANTERN.xyz - world;
  var c = lamplight(n, v, KEY, vec3f(.2051, .2747, .5271) * 1.6, base, specular, rough) + lamplight(n, v, normalize(d), vec3f(.8963, .5395, .3050) * 1.1 / max(dot(d, d), .01), base, specular, rough);
  c += base / 3.14159265 * 1.5 * mix(vec3f(.0395, .0630, .1329), vec3f(.0116, .0242, .0529), .5 + .5 * n.y);
  let turned = 1. - clamp(dot(n, v), 0., 1.);
  return c + surroundings(world, reflect(-v, n), .22) * mix(vec3f(.032 + .45 * pow(turned, 5.)), colour, metal);
}
/** Little of the glow lies over the polish like haze, except in the mirror. */
@fragment fn moonlitSolid(i: Solid) -> @location(0) vec4f { return vec4f(shade(i), select(.2, 1., view.eye.y < 0.)); }
