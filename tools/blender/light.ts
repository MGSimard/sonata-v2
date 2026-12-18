// WinterView stores display values in a linear render target. Keep the mesh and
// impostor on the same transfer curve, including the sky at the end of the ray.
export const winterLight = `
vec3 forestLight(vec3 p, vec3 n, vec3 base, float access) {
  float sky = smoothstep(-.55, .85, n.y);
  float rim = pow(1. - abs(dot(n, normalize(cameraPosition-p))), 2.);
  float edge = smoothstep(.12, .53, base.g) * rim;
  vec3 fill = SKYGLOW * (.24 + .61 * sky) * mix(.6, 1., access);
  fill += SKYGLOW * exp(-max(0., p.y) * 1.35);
  vec3 key = vec3(.075,.099,.17) * max(0.,dot(KEY,n)) * mix(.27,1.,access);
  vec3 lit = base * (fill + key + lanternLight(p,n) * (1. + 2.5 * edge));
  lit += SKYGLOW * access * (edge*.39 + .06 * sky);
  #ifdef TREELINE
    return toDisplay(lit);
  #else
    return atmosphere(toDisplay(lit), p-cameraPosition);
  #endif
}
`
