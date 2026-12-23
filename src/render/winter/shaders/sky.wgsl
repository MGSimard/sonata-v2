fn stars(d: vec3f) -> vec3f {
  var c = vec3f(0.); let uv = d.xz / (d.y + .35);
  for (var k = 0; k < 3; k++) {
    let g = uv * (34. + f32(k) * 38.); let id = floor(g); let h = hashed(id + f32(k) * 17.);
    let l = length(fract(g) - vec2f(hashed(id + 3.1), hashed(id + 7.7)) * .7 - .15);
    let px = fwidth(g.x) + fwidth(g.y); let w = max(.030 + .035 * h * h * h, px * .42);
    c += step(.94, h) * exp(-l * l / (w * w)) * mix(vec3f(.65, .78, 1.), vec3f(1., .90, .80), hashed(id + 9.)) * (.12 + 2.2 * pow(hashed(id + 5.), 6.)) * min(1., .16 / px);
  }
  return c;
}
fn cloudy(p: vec2f) -> f32 {
  let i = floor(p); var f = fract(p); f *= f * (3. - 2. * f);
  return mix(mix(hashed(i), hashed(i + vec2f(1., 0.)), f.x), mix(hashed(i + vec2f(0., 1.)), hashed(i + 1.), f.x), f.y);
}
/** The moon, and the pale ring it lights in the thin winter haze. */
fn moonlit(d: vec3f) -> vec3f {
  let moon = night.state.x; let off = acos(clamp(dot(d, KEY), -1., 1.)); let size = .019;
  let side = normalize(cross(KEY, vec3f(0., 1., 0.))); let up = cross(side, KEY); let p = vec2f(dot(d, side), dot(d, up)) / size;
  let seas = smoothstep(.38, .68, cloudy(p * 1.7 + 4.) * .65 + cloudy(p * 4.1) * .35); let rim = fwidth(off);
  let disc = vec3f(.92, .95, 1.) * mix(1., .5, seas) * .95 * smoothstep(size + rim, size - rim, off);
  // A thin cloud drifts across as its light goes, glowing where the moon still shines through.
  let gone = 1. - moon; let q = p * vec2f(.16, .34) + vec2f(gone * 2.6, 0.);
  let wisps = cloudy(q) * .55 + cloudy(q * 2.3 + 3.) * .28 + cloudy(q * 5.1 + 8.) * .17;
  let cloud = smoothstep(1.02, .35, wisps + 1.25 * (1. - gone) - .45) * smoothstep(0., .12, gone); let last = smoothstep(0., .3, moon);
  let haze = vec3f(.30, .42, .70) * (.16 * exp(-off * 16.) + .055 * exp(-off * 3.2)) * moon;
  return disc * exp(-cloud * 4.5) * last + haze + vec3f(.34, .40, .54) * cloud * (1.15 - wisps) * .34 * exp(-off * 11.) * last;
}
/** Alpha 0 tells the glow that this is sky and not an object. */
@fragment fn heavens(i: Screen) -> @location(0) vec4f {
  let d = normalize(view.rayZ.xyz + view.rayX.xyz * (i.uv.x * 2. - 1.) + view.rayY.xyz * (1. - i.uv.y * 2.));
  var c = mix(vec3f(.0116, .0242, .0513), vec3f(.0045, .0085, .0175), smoothstep(-.02, .45, d.y)) + stars(d) * smoothstep(0., .2, d.y);
  if (night.state.x > 0.) { c += moonlit(d); }
  return vec4f(toDisplay(c + aurora(d, 0.)), 0.);
}
