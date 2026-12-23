import { LinearMipmapLinearFilter, Texture } from "three"
import { legCut } from "./grand.mjs"

// Works in the render worker as well as the main thread. Rows are in UV order.
export async function plateMap(name: "pin-bank" | "plate-relief") {
  const response = await fetch(`/piano/${name}.png`)
  if (!response.ok) throw Error(`Missing piano texture: ${name}`)
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" })
  const map = new Texture(bitmap)
  map.flipY = false
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// Sprayed bronze in a binder beneath a thinner, colourless clear coat.
// Plate coordinates run from the keys to the tail, up, and toward the treble.
export const BRONZE = `
uniform sampler2D uGrain, uPinBank, uPlateRelief;

float castSurface(inout vec3 n, inout float rough, inout vec3 base) {
  vec3 p = vec3(.20-world.z, world.y+${legCut}, world.x);
  vec2 relief = texture(uPlateRelief, (p.xz+vec2(-.16,.72))/vec2(2.56,1.44)).rg;
  float top = .79+.22*relief.g;
  float occlusion = 1.-1.08*relief.r*(1.-smoothstep(.012,.06,abs(top-p.y)))*smoothstep(.05,.55,n.y);
  if (finish.z > 4.5) {
    vec3 pin = texture(uPinBank, (vec2(p.x,-p.z)-vec2(.22,-.72))/vec2(.36,1.44)).rgb;
    vec2 slope = (pin.rg*255.-128.)/127.;
    n = normalize(vec3(-slope.y, sqrt(max(.001,1.-dot(slope,slope))), -slope.x));
    occlusion *= pin.b;
  }
  // Filter both grain scales as the player zooms out. Project the same
  // finish across the webs and rounded beams without a separate UV stream.
  vec3 q = world/.068;
  vec4 grain = texture(uGrain, q.xz+q.y*vec2(.67,-.81))-.5;
  #if DETAIL > 0
    vec4 binder = texture(uGrain, (q.zx+q.y*vec2(.45,.65))*.21)-.5;
    grain += binder*.38;
  #endif
  vec3 slope = vec3(grain.r, .67*grain.r-.81*grain.g, grain.g);
  n = normalize(n+.058*(slope-n*dot(n,slope)));
  rough = clamp(rough+.12*grain.a+.048*grain.b,.16,.36);
  base *= 1.+.32*grain.b+.11*grain.a;
  return occlusion;
}

vec3 castLight(vec3 base, vec3 n, vec3 ray, float rough, float metal, float fresnel,
               vec3 environmentLight, float visibility) {
  float up = .5+.5*n.y;
  float direct = max(0.,dot(n,SUN));
  vec3 local = lamps(world,n);
  vec3 incident = SKYLIGHT*(.22+1.65*up) + KEYLIGHT*(.09+.78*direct) + .46*local;
  // The metallic powder catches a broad band of sky. The varnish above it
  // mirrors the actual sun or lantern with a tighter, near-neutral highlight.
  float sun = max(dot(ray,SUN),0.);
  // The open side of the lid frames a long strip of sky. Its reflection
  // contracts on the rolled edges and follows the eye across the casting.
  vec3 aperture = normalize(vec3(.776-world.x,.86,-.48-world.z));
  float window = max(dot(ray,aperture),0.);
  float band = smoothstep(.04,.48,ray.y)*(1.-smoothstep(.66,.97,ray.y));
  vec3 sky = SKYLIGHT*2.2 + KEYLIGHT*.19;
  // Below the lip the reflective flakes mostly see the dark inner case.
  float opening = smoothstep(-.12,.52,ray.y);
  float sweep = dot(ray, normalize(vec3(-.16,.74,-.65)));
  float strip = exp(-38.*(sweep-.95)*(sweep-.95))*opening;
  vec3 broad = environmentLight*(.26+.84*opening) + KEYLIGHT*pow(sun, mix(46.,10.,rough))
             + sky*(.08+1.6*pow(window,8.)+.42*band+.68*strip);
  vec3 pigmentLight = base*(incident*(1.-.52*metal)*(.52+.48*up) + metal*broad);
  float roll = 4.*up*(1.-up);
  vec3 coat = surroundings(world,ray,.085) + 4.*KEYLIGHT*pow(sun,136.) + plateLamp(world,ray)
            + (sky + .24*local)*(7.*pow(window,64.)+6.*band*roll);
  float glint = exp(-180.*(ray.y-.78)*(ray.y-.78));
  coat += (sky + .18*local)*(10.*glint*roll+4.*pow(max(0.,sweep),64.));
  vec3 lit = (pigmentLight + (.082+.42*fresnel)*coat)*max(.12,visibility);
  // Roll off the bright lantern-facing side, retaining a little headroom for glare.
  return lit/(1.+.43*lit);
}
`
