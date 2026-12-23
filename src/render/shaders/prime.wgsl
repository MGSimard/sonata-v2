@group(1) @binding(0) var kept: texture_2d<f32>;
@group(1) @binding(1) var keptDepth: texture_2d<f32>;
struct Primed { @location(0) c: vec4f, @builtin(frag_depth) depth: f32, @builtin(sample_mask) mask: u32 }
/** At an outline the kept picture fills only its share of the samples, so what moves behind it can show in the others. */
fn primed(p: vec2i) -> Primed {
  let c = textureLoad(kept, p, 0); if (c.a == 0.) { discard; }
  let filled = clamp(round(c.a * 4.), 1., 4.);
  return Primed(c * 4. / filled, textureLoad(keptDepth, p, 0).r, (1u << u32(filled)) - 1u);
}
@fragment fn prime(i: Screen) -> Primed { return primed(vec2i(i.at.xy + frame.rect.xy)); }
/** The water keeps its own picture, because the music lights it. Here it only hides what lies behind it. */
@fragment fn primeBelow(i: Screen) -> Primed { var o = primed(vec2i(i.at.xy + frame.below.xy)); o.c = vec4f(0.); return o; }
