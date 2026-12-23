/** The clearing was kept in the lantern's light alone, then with the cold glow added, then with the night sky added. The haze takes its colour from the sky, so it comes last. */
fn relit(lantern: vec4f, glowing: vec4f, starry: vec4f, p: vec3f, at: vec2f) -> vec4f {
  let warm = toLight(lantern.rgb); let glow = (toLight(glowing.rgb) - warm) * skyglow() / KEPT_GLOW; let sky = (toLight(starry.rgb) - warm) * nightsky() / KEPT_SKY;
  return vec4f(atmosphere(toDisplay(warm + glow + sky), p - view.eye.xyz), lantern.a);
}
