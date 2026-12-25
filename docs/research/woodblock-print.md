# Drawing a moving woodblock print live

Research for [#37](https://github.com/MGSimard/sonata-v2/issues/37), December 2026. The brief is [here](../scenes/answering-hills.md). Claude checked the Mural of Souls quotes, the real-time ukiyo-e paper and the CMU water paper against their sources. The rest is as the research helper reported it.

Nothing here was built or timed when it was written. Everything marked **[inferred]** is my own conclusion, not a source's claim. Things I could not open or confirm are listed at the end of the file and flagged where they matter.

## Short answer

1. Draw the picture as **real shapes**: flat meshes for land, clouds and water, and the existing 3D models for the piano and Pianist. Every region gets one flat ink. No filter over a finished picture.
2. Draw the key lines as **ribbons**, triangle strips along authored curves with a stored width and arc length. The camera is locked, so the lines of still things never need to be found again. The moving models get an inverted hull plus a few chosen ribbons.
3. Make the colour flow with **tapered strokes that travel along authored paths**. The ribbon stays still and the fragment shader moves the strokes along it, so it needs no compute, no storage buffer and no state.
4. Finish with **one print pass** at screen resolution, adding paper, grain, uneven ink and embossing. Keep it weak and fixed to the paper.

---

## 1. Published work on digital woodblock

| Work | What it models | Live? |
|---|---|---|
| [Mizuno et al., Eurographics 2001](https://diglib.eg.org/server/api/core/bitstreams/5cf59f8e-6d50-4b9c-a0ab-ee50f52a9e1b/content) (read in full) | Paper as a lattice pushed onto the block by a baren. Ink transfer depends on moisture and distance. | The formula, yes. The lattice isn't needed. **[inferred]** |
| [Mizuno et al., Forma 21, 2006](https://forma.katachi-jp.com/pdf/2101/21010049.pdf) (read) | Virtual chisels, baren as a disk, wood grain as a 700³ volume | No. It's a carving tool that makes one print. |
| [Innes et al., Sci 2020](https://www.mdpi.com/2413-4155/2/2/32/htm) (read) | Ukiyo-e from 3D scenes: traced strokes, bokashi, textures | Yes, and it's the only paper I found that calls itself real-time ukiyo-e. Its CPU line tracing is the bottleneck. |
| [Curtis et al. 1997](https://grail.cs.washington.edu/projects/watercolor/paper_small.pdf) | Watercolour fluid plus Kubelka-Munk layers | The layer maths, yes. The fluid is unnecessary here. **[inferred]** |
| [Montesdeoca, MNPR](https://github.com/semontesdeoca/MNPR) (MIT, shader source read) | Pigment density, edge darkening, granulation, dry brush | Yes, all per pixel |
| [ukiyoe-relief](https://github.com/iwojima-dev/ukiyoe-relief) (GPL-2.0, source read) | A full simulated print run in Python | Offline, but nearly every step is a per-pixel formula. The best single reference for the print layer. |
| [ukiyo-wave](https://github.com/rodferro/ukiyo-wave) (no licence, so all rights reserved; source and report read) | Procedural Hokusai-like waves, drawn on the CPU | Offline. The best reference for *how to draw* the shapes. |

### Formulas worth having

**Ink transfer** ([Mizuno 2001](https://diglib.eg.org/server/api/core/bitstreams/5cf59f8e-6d50-4b9c-a0ab-ee50f52a9e1b/content)), fitted to real test prints:

```
f = k·I + (1 − k)·p              I ink colour, p colour already on the paper
k(w, d) = (1 − w²)·(1 − (d/t_d)²)  w moisture 0..1, d paper-to-block distance,
                                   t_d distance where printing starts
```

Bokashi comes from varying `w` or the pressure. For us, a wipe parameter `t` from 0 to 1 gives an ink load of `1 − t²`, which is a better default than a linear or smoothstep ramp because it follows measured prints. **[inferred]**

**Bokashi on 3D objects** ([Innes 2020](https://www.mdpi.com/2413-4155/2/2/32/htm)). The authors say shading that follows an object's true shape, cel shading included, is wrong for this style, because the printer's wipe never followed the shape closely. Their two methods:

- *Linear in screen space*: one straight gradient per object, across its projected centre, along the light direction. The most print-like, but it depends on resolution.
- *Treat the object as a sphere*: `f = clamp((n̂·d̂)·s/|d|², 0, 1)`, with `n` from the object's centre to the vertex, `d` from the centre to the light and `s` the light's strength. Steadier, less flat.

Verdict: use the linear one, in model or scene units instead of pixels, which removes the resolution problem. **[inferred]**

**How printers did it.** Gradation comes from a brush charged with a graded tint and drawn across the wet block, and a flat tone is often printed over the gradation in a second pass ([Fletcher, *Wood-Block Printing*, public domain](https://www.gutenberg.org/ebooks/20195)). Useful terms from the [Baren Forum glossary](https://barenforum.org/encyclopedia/entries/010_01/010_01.html):

- *baren-suji*: marks left by the baren
- *goma-zuri*: "sesame seed" speckle
- *kasure*: carving that imitates a dry brush
- *masame*: straight grain
- *tsubushi-ban*: the block for a flat colour area

---

## 2. Existing shaders, games and films

### Shader source I read

| Project | How it draws | What works | What looks fake (my judgement) |
|---|---|---|---|
| [Massif `ukiyo_e.wgsl`](https://github.com/M-U-C-K-A/Massif/blob/main/crates/massif-render/src/ukiyo_e.wgsl), no licence stated | Live terrain, WGSL, flat inks per material | Seigaiha in *drifts* with bare water between them. Pattern fades out when its lines get finer than a pixel. Hills wiped from a dark crest to a pale foot. Mist rising in tongues. | Little key line in the colour modes |
| [nanoMMO `print.glsl`](https://github.com/nanoMMO/nanoMMO/blob/main/client/shaders/print.glsl), MIT | Live 3D game | Shade edges broken into **tapered cuts** with 22% of places left bare. Sky wipe with an edge disturbed by `0.035·grain`. | Colours are pulled towards inks afterwards instead of being designed as inks |
| [gates-of-elyra `wood_ground.gdshader`](https://github.com/maximusunc/gates-of-elyra), no licence | 2D ground tiles | Line width comes from a data channel, so lines go thick and thin | Small tiles only |
| [stamp-press `ukiyoe.ts`](https://github.com/gsajith/stamp-press/pull/64), no licence | Signed distance shapes per pixel on the CPU, one per block | Each block has its own offset (0.004 of the short side). Grain changes the *amount of ink*, not its coverage. Hatching finer than a pixel fades to its average. | Simple geometric silhouettes |
| [hubdeck `ukiyo.wgsl`](https://github.com/Przemotar/hubdeck/blob/main/app/src-tauri/src/engine/shaders/ukiyo.wgsl), Apache-2.0 | Sine ridges and cloud bands in one compute shader | Small | Constant line width reads as vector art |
| [KaleidoscopeEnhanced](https://github.com/reneweller-coding/KaleidoscopeEnhanced) `UkiyoeWaveWoodblock.frag`, `WoodblockBokashi.frag`, unclear licence | A whole wave in one fragment shader | Bokashi backgrounds | Constant lines and dots for claws read as clip art |
| [atlas-of-small-weathers, hokusai school](https://github.com/mpinedaj/atlas-of-small-weathers), MIT | Sine bands plus a post pass | Little | Red and blue channels shifted as "misregistration" is chromatic aberration, not offset blocks |
| [SimFish `look_woodblock.gdshader`](https://github.com/mhsenkow/SimFish/blob/master/shaders-godot/godot-project/shaders/look_woodblock.gdshader), MIT | Filter: snap to 8 inks, shift RGB, luminance edges | Cheap | Everything. It's the filter look the owner rejected. |
| [shan-shui-inf](https://github.com/LingDong-/shan-shui-inf), MIT | Endless Chinese landscape in SVG, generated on the CPU | Every line and leaf is a filled outline with a width profile, so it reads as brushwork | Ink wash, not print |

**The pattern across all of them:** the ones that look drawn use real strokes with their own length parameter. The ones that look fake use constant-width lines from a threshold, or shift colour channels.

[Dadfar's Japanese-style water shader](https://cardadfar.github.io/japanese_water_shader/images/paper.pdf) (CMU, 2019) says the same from failure. Its lines came from a texture, and they broke at turns, kept one thickness and didn't move with the waves.

**Shadertoy** refuses scripts (403), so I read nothing there. A search surfaced one shader aimed at Hokusai ([`lts3zn`](https://www.shadertoy.com/view/lts3zn), "cardboard waves"). The owner looked at it and rejected it as a reference. The default licence is CC BY-NC-SA 3.0, so nothing from there could ship.

### Games

- **Guilty Gear Xrd** isn't a print, but it's the best documented way to make live 3D read as a drawing. Details in section 3.
- **Ōkami**: the team started realistic and changed course after a designer drew a Japanese-style Amaterasu ([2004 interviews, translated](https://shmuplations.com/okami/)). I found no breakdown of its rendering.
- **Haiku Adventure** is the closest game I found to real ukiyo-e. Its woodgrain comes from **scanned joinery offcuts** and shows in the large flat areas. A straight grain laid across a cliff "can represent strata in the rock without needing to add extra linework". Parallax broke its compositions, so it nudges players to pause at framed views ([PC Gamer](https://www.pcgamer.com/lets-explore-the-art-of-these-five-gorgeous-games/)). That supports a locked camera.
- **Pentiment** draws on European prints and manuscripts, with 2D art ([Game Developer](https://gamedeveloper.com/art/deep-dive-the-art-of-pentiment)). No shader detail given.

### Films

- **Kubo and the Two Strings** took Kiyoshi Saitō's prints as its model: simple shapes, few colours, and a woodblock-like texture on most surfaces that *implies* detail ([Vice](https://www.vice.com/en/article/kubo-two-strings-japanese-printmaker-influenced-laika/), [Deadline](https://deadline.com/2017/02/kubo-and-the-two-strings-oscars-visual-effects-steve-emerson-interview-1201901490/)).
- **Into the Spider-Verse** used offset colour in place of blur, avoided smooth gradation, and held most animation on twos with no motion blur. Its **lines were 3D geometry** built into the models ([fxguide](https://www.fxguide.com/fxfeatured/why-spider-verse-has-the-most-inventive-visuals-youll-see-this-year/), [Cartoon Brew](https://www.cartoonbrew.com/feature-film/if-its-not-broke-break-it-sony-imageworks-renegade-approach-to-spider-man-into-the-spider-verse-167321.html)).
- **Great Wave in Three.js** by Renaud Rohlinger has press but no technical breakdown ([80 Level](https://80.lv/articles/recreating-hokusai-s-great-wave-with-three-js)).

---

## 3. The drawing

### 3a. 3D geometry with a print shader

**Good for:** the piano, the Pianist, and anything that turns or bends.

Already in the engine: `posed.wgsl` (then part of `solid.wgsl`) receives a pose id and a finish id per vertex, and finishes hold a colour. A flat print shade needs a new `shade()` branch, not new model data. **[inferred from the code]**

**Inverted hull** draws the outline of a moving model. [Motomura's GDC 2015 slides on Guilty Gear Xrd](https://web.archive.org/web/2015id_/http://www.ggxrd.com/Motomura_Junya_GuiltyGearXrd.pdf):

- Push the back faces out along their normals in the vertex shader. Vertex colour sets the width and can erase the line.
- They chose this over a screen-space effect because artists could control it.
- Interior lines are axis-aligned bars in a texture, with the model's UVs laid along them. "How much the UV overlaps these beams defines how thick that line becomes." The edges stay clean at any zoom.
- Shapes, small details included, are modelled. Colour comes from vertex data because that's "completely resolution independent".

A usual form, for width in pixels **[standard technique, my wording]**:

```wgsl
let n = normalize((view_projection * vec4f(normal, 0.0)).xy * viewport);
clip.xy += n * width_px * weight * 2.0 / viewport * clip.w;
```

Weak point: hard edges give "holes and seams" and uneven widths ([Golus](https://bgolus.medium.com/the-quest-for-very-wide-outlines-ba82ed442cd9)). The fix is a second, smoothed normal per vertex just for the hull. The piano is full of hard edges, so it needs that. **[inferred]**

**Screen-space edges** from ID, depth or normals:

- "One cannot easily draw a pencil stroke over the outlines, because there is no explicit curve representation". They can also miss contours and change with resolution ([Bénard & Hertzmann](https://arxiv.org/pdf/1810.01175)).
- WebGL2 can't multisample integer targets: "GL_INVALID_OPERATION is generated if internalformat is a signed or unsigned integer format" ([OpenGL ES 3.0 reference](https://registry.khronos.org/OpenGL-Refpages/es3.0/html/glRenderbufferStorageMultisample.xhtml)). An ID buffer there has one sample per pixel, so its edges are jagged and need their own filter.
- The issue already warns that outlining every edge would turn the strings and pins into a black mess.

Verdict: not for the key line. At most a fallback on the Pianist where one part crosses another.

### 3b. Curves and shapes drawn as geometry

**Good for:** almost the whole picture.

**Ribbons.** For each point on a curve, store position, normal, arc length `s`, total length and weight. The vertex shader offsets by `±normal·width`. The engine's own multisampling smooths the edges.

Width profiles from code that looks right:

```
ukiyoe-relief:  e = min(s, total − s)/taper_length
                w = w0·(0.2 + 0.8·√clamp(e, 0, 1))          taper 12 px, floor 0.2
shan-shui-inf:  w = w0·sin(π·t)·((1 − n) + n·noise(0.5·i))   n = 0.5
```

([linework.py](https://github.com/iwojima-dev/ukiyoe-relief), GPL-2.0; [index.html](https://github.com/LingDong-/shan-shui-inf), MIT.) The first is closer to a carved key line: even through the middle, pointed at the ends. The second swells like a brush. ukiyoe-relief also wobbles the line along its normal with 1-D noise over arc length, at a scale of 25 px.

**Lines thinner than a pixel:** keep the geometry one pixel wide and lower the opacity by the same ratio ([Rougier, JCGT 2013](https://jcgt.org/published/0002/02/08/paper.pdf)). Without this, thin tapers crawl or break up.

**Weight that comes from the shape.** [Isophote distance](https://www.dgp.toronto.edu/~todd/isophote/npar2007.pdf) (Goodwin, Vollick, Hertzmann 2007) makes lines thicker on big round near things and thinner on small far ones:

```
d_C = f/(κ_r·‖p − c‖) · r0²/(2(1 − r0²))     clamp to [T_min, T_max], add ε to κ_r
```

`f` is focal length, `κ_r` the radial curvature, `r0` the chosen shade level, `‖p − c‖` the distance to the camera. For authored curves, use its idea as a starting weight and let the artist's value win: `w = w_artist · depth_factor · taper(s) · (1 + 0.15·noise(s))`. **[inferred; 0.15 is a guess to tune]**

**Stability.** Contours that depend on the view change their topology as things move. Lines fixed to a surface keep their parameter for free ([Bénard & Hertzmann](https://arxiv.org/pdf/1810.01175)). With a locked camera, every still contour is a fixed curve, so the hard problem disappears for the whole landscape. **[inferred]** The research answers for moving contours are too heavy to need: [Kalnins 2003](https://gfx.cs.princeton.edu/pubs/Kalnins_2003_CSS/kalnins2003css.pdf) ran at 15 to 30 fps, and [Active Strokes](https://gfx.cs.princeton.edu/pubs/Benard_2012_ASC/Benard_2012_ASC.pdf) relies on CPU work each frame.

**Filled shapes** can be plain triangle meshes made ahead of time from authored curves. Tessellate finely enough that the error stays under a quarter pixel at the largest screen. That 0.25 px tolerance is the one [Levien & Uguray](https://arxiv.org/pdf/2405.00127) use.

| Alternative for curves | Verdict |
|---|---|
| [Slug](https://terathon.com/blog/decade-slug.html), [code](https://github.com/EricLengyel/Slug) | Exact curves in the fragment shader with only two textures, so WebGL2 works. Its patent was given to the public domain in March 2026 and the code is free with credit. 1.1 to 3.8 ms for ordinary test text on a GTX 1060 ([JCGT 2017](https://jcgt.org/published/0006/02/02/paper.pdf)). Worth it for deep zoom, which a locked camera never does. |
| [Loop-Blinn](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-25-rendering-vector-art-gpu) | Cheap: `u² − v` per curve triangle. Needs careful triangulation, and multisampling doesn't smooth its inner edge without extra work. Little gain over fine meshes here. **[inferred]** |
| [Vello](https://github.com/linebender/vello), Apache-2.0/MIT | The compute renderer can't run in WebGL2. The newer CPU/GPU split has a WebGL2 path, but it's a Rust and wasm dependency for shapes that mostly stand still. |
| [Euler spiral strokes on compute](https://arxiv.org/pdf/2405.00127) | Compute only. Good theory, wrong platform. |

**Drawing lessons** from [ukiyo-wave's report](https://github.com/rodferro/ukiyo-wave), which tried and rejected many versions:

- "Curls are never circles." Curvature rises along the curve and tightens at the tip. Build cloud and wave curls from curves like `κ(u) ∝ ε + u^p`, not arcs.
- Lay interior lines in a frame of (length along, depth inside) so they converge at the tip.
- Draw a foam or cloud mass as **one merged shape** with one outline. Then add short cut lines only where one lobe lies over another. Outlining each lobe separately piles up lines.
- Merging blobs through an implicit field looked like an "inflated tube". Noise-made foam failed too.
- Rank sizes: few big forms, some medium, many small. Evenly jittered sizes look weak.
- Small detail turns to scribble at a distance, so drop detail by size on screen.

### 3c. Everything in one fragment shader

**Good for:** patterns *inside* a shape. **Bad for:** the picture itself.

- Cost per pixel grows with the number of shapes, and [iq's exact distance to a quadratic curve](https://iquilezles.org/articles/distfunctions2d/) solves a cubic for each curve and pixel.
- All the whole-picture examples I read look like clip art (section 2).

Patterns that belong here:

- **Seigaiha**: rows half a unit apart, every other row shifted half a unit, three rings per scale at roughly 0.49, 0.35 and 0.21 of the unit, and front rows covering back rows. Fade the pattern before its spacing reaches two pixels, and let low-frequency noise open and close whole patches ([Massif](https://github.com/M-U-C-K-A/Massif/blob/main/crates/massif-render/src/ukiyo_e.wgsl) does all of this).
- **Pine needles**: a repeated fan inside one flat pad, as in the owner's garden reference. Fan lines are `abs(fract(n·θ/2π) − 0.5)` within a radius. **[inferred]**
- **Rock strata**: straight wood grain does the job alone (Haiku Adventure, above).

---

## 4. The print layer

### Order

From [ukiyoe-relief `printing.py`](https://github.com/iwojima-dev/ukiyoe-relief) (GPL-2.0, so write our own):

1. Paper colour and tone, then fibres.
2. Each colour block: shift, darken its edge, take ink away along the grain, mottle, multiply onto the paper.
3. Key block, with no shift and almost no grain. Real key blocks were close-grained and planed smooth ([Viewing Japanese Prints](https://www.viewingjapaneseprints.net/texts/topics_faq/woodgrain.html)).
4. Embossing on bare paper only.

### Formulas

```
paper     tone = 1 + s·(0.07·fbm(p/160, 4 oct) + 0.035·fbm(p/14, 2 oct) + 0.03·noise(p/1.7))
          each noise centred on 0, s ≈ 0.5

grain     u along the fibre, v across it, P ≈ 7 px
          big    = fbm(u/40P, v/6P, 3 oct)
          rings  = (0.5 + 0.5·sin(2π(v + 3P·(big − 0.5))/P))²
          fibres = clamp((fbm(u/9P, v/0.45P, 2 oct) − 0.35)·1.8, 0, 1)
          g      = 0.6·rings + 0.4·fibres
          cov   *= 1 − 0.75·amount·g          angle ±14°, P ×0.8..1.25 per block

mottle    cov *= 1 − m·clamp((fbm(p/55, 3 oct) − 0.35)·2, 0, 1)
edge      cov += 1.6·e·clamp(cov − blur(cov, 2.5 px), 0, 1)
ink       img *= 1 − cov·(1 − ink)
emboss    img *= 1 + 0.12·k·slope·(1 − total_cov)
```

Pixel values above are for that tool's own output size. Scale them by screen height. **[inferred]**

Strengths that a second project settled on ([ukiyo-wave](https://github.com/rodferro/ukiyo-wave), offline):

| Effect | Value |
|---|---|
| Block offset | 0.0007 of picture height, about 1 px at 1440 |
| Paper mottling | 1.8% broad, 0.8% fine |
| Fibres | short curved strokes at 5% |
| Uneven inking | 4% at a scale of 0.09 of the height |
| Wood grain | 1.8%, stretched 40:1 and 25:1, scaled by the amount of ink |

Its report calls the pass "deliberately subtle" and the flat pictures "complete artworks on their own". Use grain more boldly in chosen places: printers showed it on purpose in large skies and water ([source](https://www.viewingjapaneseprints.net/texts/topics_faq/woodgrain.html)).

**Speckle and baren marks.** I found no source with a live formula. My proposals **[inferred]**:

```
speckle (goma-zuri)   cov *= 1 − a·step(τ, noise(p/1.5 px))·smoothstep over a slow patch mask
baren arcs            cov *= 1 − 0.03·patch·(0.5 + 0.5·sin(2π·|p − c_cell|/p0))
rough edge            move the shape's edge by 0.3..0.6 px of noise at a 3..6 px scale
```

### Multiply or Kubelka-Munk

Use **multiplication in linear light**. Thin pigment that absorbs without scattering is exactly what multiplication describes: as scattering goes to zero, Kubelka-Munk becomes `R = R_paper·e^(−2Kx)`. **[derived]** So give each ink a transmittance `T` and load `d`, and compute `paper·T^d`. MNPR controls density the same way, with `pow(color, density)` ([source](https://github.com/semontesdeoca/MNPR), MIT).

Two inks scatter and need covering, not multiplying: shell white (gofun) and gold. A plain `mix(under, ink, cov)` is enough. **[inferred]**

If a mixed overprint ever looks wrong, [Curtis 1997](https://grail.cs.washington.edu/projects/watercolor/paper_small.pdf) has the full layer maths:

```
R = sinh(bSx)/c    T = b/c    c = a·sinh(bSx) + b·cosh(bSx)
stack:  R = R1 + T1²·R2/(1 − R1·R2)    T = T1·T2/(1 − R1·R2)
```

[spectral.js](https://github.com/rvanwijnen/spectral.js) is MIT and includes shader code. [Mixbox](https://github.com/scrtwpns/mixbox) is CC BY-NC 4.0, so it's out.

### How to do it in one pass **[inferred]**

- Draw the scene into one multisampled RGBA8 target: ink transmittance in `rgb`, ink load in `a`. Both average correctly when samples are resolved. IDs don't, so don't store them.
- The print pass reads that target once or a few times and computes `paper·pow(rgb, load·grain·mottle)`.
- Offset blocks in the **vertex shader** by a small constant per block. Shifting colour channels afterwards looks like a broken lens.
- For a gap that shows bare paper, draw the shape once as paper where it belongs, then draw the ink at the offset place.
- Noise must come from integer hashes or a small tiling texture. The engine's docs already record that sine hashes differ between WebGPU and WebGL2.
- Edge darkening needs a blurred coverage. Cheaper: a thin strip along chosen shape edges that carries distance to the edge.

### What sticks to the paper and what follows the shape

Evidence pulls both ways:

- Real grain belongs to the block. In Hiroshige's prints it "floats above the water in a non-receding perspective" ([source](https://www.viewingjapaneseprints.net/texts/topics_faq/woodgrain.html)).
- In a [user study on moving stylised objects](https://diglib.eg.org/bitstreams/309081b8-5f6e-4fb0-b903-2d80a5421fac/download) (Bénard et al. 2010), a screen-fixed pattern was rated the *least* coherent of all methods. Coherence correlated strongly with how pleasant people found it.

The study tested strong patterns on moving objects. Here the camera never moves and the pattern is faint. So **[inferred]**:

| Fixed to the paper | Follows the shape |
|---|---|
| Paper tone, fibres, embossing | Key lines and their wobble |
| Wood grain, baren marks, speckle | Bokashi, unless it's a sky or water wipe |
| Sky and water wipes | Seigaiha, needles, strata, robe patterns |
| Block offset | Flowing colour |

If grain visibly slides under the Pianist or the whale, attach the grain to those two.

### Stepped animation

- Spider-Verse held most animation on twos, 12 poses a second, sometimes threes. Tests on ones failed because they looked too smooth ([fxguide](https://www.fxguide.com/fxfeatured/why-spider-verse-has-the-most-inventive-visuals-youll-see-this-year/)).
- Guilty Gear's cutscenes run at 15 poses a second, against 8 to 12 in cel anime. Poses are chosen by hand. Simply dropping frames from smooth motion looked like 3D with a bad frame rate. Jumps and projectiles stay at 60 fps ([4Gamer](https://www.4gamer.net/games/216/G021678/20140714079/)).

For us **[inferred]**: step clouds, trees, water and the whale at 12 per second, and try 8. Keep hands, keys and the start of any reaction at full rate, since they answer live playing. Stepping also saves frames, because the engine can keep the picture between steps. I found no source that tested stepping on a woodblock look, so judge it by eye.

---

## 5. Colour that flows inside shapes

### How the Mural of Souls was made

I found no technical breakdown. What its makers said:

- The first tests used acrylic ink and ferrofluid over magnets, and "looked too wet". The next idea was a sand mandala: "what if the sand was magnetic?". The brief became "do this based off of grains" ([befores & afters](https://beforesandafters.com/2021/10/11/how-the-visual-effects-team-on-apple-tvs-foundation-kept-things-grounded/)).
- "There was depth given to the various key features on the mural so depending on what was actually there, there was **a custom particle layout, motion paths and noise fields**" ([Creative Bloq](https://www.creativebloq.com/features/foundation)).
- Season 3 "had to do 3D animation inside of a 2D panel with the sand moving" ([VFX Voice](https://vfxvoice.com/chris-maclean-lays-the-vfx-groundwork-for-foundation-season-3/)).

The lesson: grains on paths **authored for each feature**, not a warped picture.

The closest live precedent is Petros Vrellis's [*Starry Night*](https://vimeo.com/36466564): about 80,000 brush daubs carried by a flow field that Vrellis set by hand and called "quite difficult to get right" ([The Next Web](https://thenextweb.com/news/watch-starry-night-come-to-life-in-this-mind-blowing-interactive-animation)).

### Methods compared

| Method | What it gives | Verdict |
|---|---|---|
| **Strokes along authored paths** | Direction, taper, clear ink edges, nothing smears | **Main method** |
| [OLIC](https://www.cs.unc.edu/~taylorr/Comp715/papers/00601035.pdf) / [FROLIC](https://cs.unc.edu/~taylorr/Comp715/papers/00663897.pdf) | Droplets with a strong head and fading tail show direction even in a still. FROLIC draws them along the streamline and is about 100 times faster. | Take the head-and-tail ramp |
| [Curl noise](https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf) | Wandering flow that never crosses an outline | Use when making the paths, offline |
| [Flow maps](https://www.advances.realtimerendering.com/s2010/Vlachos-Waterflow(SIGGRAPH%202010%20Advanced%20RealTime%20Rendering%20Course).pdf) (Vlachos 2010) | Two texture layers half a cycle apart, blended by `abs(0.5 − fract(t))/0.5` | Reject for the picture, since it stretches and cross-fades. Fine for faint mottling. |
| [Domain warping](https://iquilezles.org/articles/warp/) | `f = fbm(p + 4·q)` | Reads as smoke unless cut into flat bands |
| [Marbling](https://www.gwern.net/doc/cs/cellular-automaton/2012-lu.pdf) | Exact rings and combed lines, edges always sharp | Optional, for suminagashi rings in water or cloud |
| Fluid simulation | Real mixing | Reject: state, smearing, cost |

**Curl noise that respects a shape:** `v = (∂ψ/∂y, −∂ψ/∂x)` with `ψ' = ramp(d/d0)·ψ` and `ramp(r) = 15/8·r − 10/8·r³ + 3/8·r⁵` for `|r| < 1`, else ±1. `d` is the distance to the outline and `d0` the noise scale.

**Marbling**, evaluated backwards per pixel, last tool first:

```
drop of radius r at C:   P' = C + (P − C)·√(1 − r²/|P − C|²)    inside r: the drop's colour
tine along M through A:  P' = P − (αλ/(d + λ))·M                d = |(P − A)·N|
```

([Lu et al. 2012](https://www.gwern.net/doc/cs/cellular-automaton/2012-lu.pdf), [Jaffer](https://people.csail.mit.edu/jaffer/Marbling/Mathematics).) No state, but the cost grows with every tool, so keep it to a handful.

### The recommended flow **[inferred, built from Rougier and FROLIC]**

[Rougier](https://jcgt.org/published/0002/02/08/paper.pdf) moves dashes along a line on the GPU by changing their phase, with no new geometry. FROLIC gives each mark a head and a tail. Together:

```wgsl
// Ribbon along an authored path. s: arc length, v: -1..1 across, D: distance from the piano.
let q    = s / spacing - time * speed / spacing + path_phase;
let id   = floor(q);                       // integer-hash this for size, ink and gaps
let x    = fract(q);                       // 0 tail, 1 head
let half = width(id) * pow(x, 0.6) * smoothstep(1.0, 0.9, x);   // long tail, blunt head
let edge = half - abs(v);
let ink  = clamp(edge / fwidth(v) + 0.5, 0.0, 1.0);
let on   = smoothstep(0.0, soften, front - D);
```

- The geometry never changes. The time and the front are uniforms, so WebGPU and WebGL2 run the same thing.
- Marks stay solid ink with clean edges. Only their place changes, so they read as pigment rather than a warped image.
- `fwidth(v)` is taken before any branch, and `half` must not feed it.

**Starting at the piano and moving outward:** store `D` per vertex, the distance travelled along the paths from the piano, worked out when the art is made. Then:

- *Awakening:* `front` grows with how much is being played and shrinks back at rest.
- *Each note:* a pulse at `D = speed·(now − note_time)`, fading with distance. Keep the last 16 or so in a uniform array.

**Keeping it printed:**

- Use three or four flat inks, never a smooth blend. The strokes should be inks already in the picture.
- Put them where the concept already has flowing lines: the gold filigree on the whale, cloud ribbons, water, and strata.
- Draw them *under* the key line, so the drawing holds still while the colour moves.
- Leave them printed and still at rest. The idle picture has to be a finished print.
- For wide fills, move a few flat bands with scalloped edges along the same (along, across) coordinates.

---

## 6. Cost

**No source gives a 1440p time on an ordinary integrated GPU for this pipeline. It's unmeasured.** The nearest numbers:

| What | Hardware | Result |
|---|---|---|
| [Ukiyo-e from 3D](https://www.mdpi.com/2413-4155/2/2/32/htm), traced strokes | i5-3470S, integrated | Above 30 fps at 720p. One model at 1080p: 22 fps, or 40 fps tracing at 720p. |
| [Japanese-style water](https://cardadfar.github.io/japanese_water_shader/images/paper.pdf), Three.js | Intel Iris Plus / Skylake GT2 | 60 / 58 fps, resolution not given |
| [Vector scene of waves](https://arxiv.org/pdf/2405.00127), compute | M1 Max at 2088×1600 | 3.09 ms for the whole picture |
| Same paper, stroke stage alone | Mali-G78 phone GPU | 3.48 ms |
| [Slug text](https://jcgt.org/published/0006/02/02/paper.pdf) | GTX 1060 | 1.1 to 3.8 ms, 11 to 13 ms for very complex glyphs |
| [Wide outlines](https://bgolus.medium.com/the-quest-for-very-wide-outlines-ba82ed442cd9), jump flood | RTX 2080 Super, 1080p | 0.6 to 0.7 ms |
| [Coherent Gabor noise](https://diglib.eg.org/bitstreams/309081b8-5f6e-4fb0-b903-2d80a5421fac/download) | GTX 260 | 8 to 50 fps |

What to expect **[inferred]**:

- Ribbons and flat meshes are cheap per pixel. Overdraw is the risk, not vertices.
- The print pass is the largest fixed cost. The grain, mottle and paper formulas above add up to about 15 noise lookups per pixel. They're fixed to the paper, so bake them **once at the screen's own size** into one texture and redo it only on resize. The frame then pays for one extra read.
- The engine already keeps still parts, so only the flow, the Pianist and the stepped shapes redraw.

---

## Recommended pipeline

| Part | Approach | Why |
|---|---|---|
| Sky, water, far land | Flat meshes with a wipe parameter | One ink and one gradient each, like a colour block |
| Mountains, clouds, whale, pines, buildings | Layered flat shapes from authored curves. Modelled 3D only where something turns. | Sharp at any size, art-directed, no filter |
| Patterns (waves, needles, scales) | Fragment shader inside each shape | Repetition is what fragment shaders do well |
| Key lines, still things | Ribbons with stored arc length and weight | Swell and taper by design, stable because the camera is locked |
| Key lines, piano and Pianist | Inverted hull with weight per vertex, plus chosen crease ribbons | Proven in Guilty Gear and Spider-Verse |
| Piano body | Solid black with thin gold or pale lines | Matches the owner's Toyokuni and Kunisada references and avoids the black mess of strings and pins |
| Flowing colour | Travelling tapered strokes on authored paths, spread by stored distance from the piano | No state, runs in WebGL2, matches what the Mural's makers describe |
| Print look | One pass with paper-fixed noise baked at screen size | Subtle, cheap, no sliding |
| Motion | Scenery at 12 poses a second, playing at full rate | Film and game evidence, still needs the owner's eye |

### Rejected

- **Filtering a rendered or finished picture**: ruled out by the owner, and the examples look like filters.
- **Screen-space edges as the key line**: no taper, jagged IDs in WebGL2, no choice of which edges count.
- **One fragment shader for the whole picture**: cost rises with every shape, and every example looks crude.
- **Vello, compute strokes**: no WebGL2 or a heavy dependency.
- **Slug**: sound, but solves a zoom problem this Scene doesn't have. Keep it in mind if meshes get too large.
- **Traced or simulated strokes per frame**: the CPU work was the bottleneck in both papers that did it.
- **Kubelka-Munk everywhere**: multiplication is the same thing for thin inks.
- **Flow maps or fluid on the picture**: they smear the drawing, the opposite of print.

### Test first, riskiest at the top

1. **The drawing itself.** No technique here makes a good drawing. Take one crop, such as a cloud, a ridge and a pine at final quality, and see whether authored curves reach the concept. If they don't, nothing below matters.
2. **Flow that reads as pigment.** One whale curl with travelling strokes: idle, one note, full awakening. The danger is that it looks like glowing particles.
3. **The piano and Pianist in the same style.** Hull lines on hard edges, the lid, and hands crossing keys.
4. **Thin lines at 1080p and on a phone**, where many tapers fall under a pixel.
5. **Cost at 1440p on an integrated GPU**: a few thousand ribbons, full-screen flow and the print pass, in WebGPU and WebGL2.
6. **Stepped scenery beside smooth hands.** It may look like dropped frames.
7. **Fixed grain under moving shapes**, mainly the whale and the Pianist.

---

## Not found, not opened, not confirmed

- **Mural of Souls:** no technical breakdown. A [video breakdown](https://www.youtube.com/watch?v=S2Yz3Hsg1jY) exists that I didn't watch.
- **Ōkami:** no rendering breakdown by its makers.
- **Haiku Adventure:** engine and shader methods undocumented.
- **Shadertoy:** blocked. No shader there was read.
- **Blue Eye Samurai:** the VFX Voice page refused access, so nothing here relies on it.
- **Obra Dinn, Sable:** outline methods not confirmed, so left out.
- **Unity, Unreal and Blender:** I found no ukiyo-e breakdown from these worth citing. Godot is covered by two shaders above.
- **Bousseau 2006** (watercolour) and the 2011 survey on temporal coherence: PDFs blocked.
- **Mizuno's 1998 to 2002 papers:** known only through the two later ones I read.
- **Loop-Blinn's patent:** a search result said it expired in March 2026. Unconfirmed.
- **Vrellis's 80,000 daubs:** from press coverage, not the maker's own notes.
- **Speckle and baren marks:** no source with a live formula.
