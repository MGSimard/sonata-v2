# Foliage entries

One entry per plant, newest last. Each says what was searched, what was found, what was built and what is still open.

## 1. Winter Clearing spruce (December 2026)

**Subject.** The narrow spruce under heavy snow on the props strip of `assets/winter-clearing/05-concept-sheet.png`: about 1.85 times as tall as wide, with ten or so tiers of boughs that slope down about 30° and curl at the tips. Each bough carries a lavender-white slab of snow with a near-black needle fringe beneath. The forest rings the clearing: up to 500 instances.

**Sourcing: nothing passed.** Renders and downloads are in `assets/winter-clearing/trees/sources/`. `view.mjs` there renders any GLB from three sides.

| Candidate | Licence | Weight | Verdict |
|---|---|---|---|
| [Mint, Snow Covered Spruce Tree](https://mint.gg/free-3d-models/snow-covered-spruce-tree) | CC0 | 19k tris, 2.9 MB | AI-generated. A squat cone of fused lumps, no needles: wrong shape and no detail |
| [Mint, Low Poly Snowy Pine](https://mint.gg/free-3d-models/low-poly-snowy-pine-tree) | CC0 | 19k tris | AI-generated toy: three green cones with snow hats |
| [Poly Haven, Fir Tree 01](https://polyhaven.com/a/fir_tree_01) and Pine Tree 01 | CC0 | 7.8M and 17M tris, 478 MB at 1k | Photoscanned, lanky and bare, no snow. Its twig atlas could seed a baked bough texture |
| [Sketchfab, Fir Tree Set With Snow](https://sketchfab.com/3d-models/fir-tree-set-with-snow-ee334c4de129449fb34706d7b7665e0c) | CC BY | 3.2k tris | Flat green low-poly, needs attribution |
| [Sketchfab, The Pines](https://sketchfab.com/3d-models/none-970aaa0f9bc648eabf7bdaf6a348d52f) | CC BY | 116k tris | Snow is a crumpled chrome-like sheet |
| Quaternius nature packs ([150 models](https://quaternius.itch.io/150-lowpoly-nature-models)) | CC0 | small | Low-poly only. Not opened |
| Megascans on Fab ([Megaplants Norway Spruce](https://www.fab.com/listings/f87364c9-10a2-4834-8566-a0291c717758)) | Fab Standard | — | No snowy spruce, and Megaplants are built for Unreal. The licence asks that end users be kept from extracting content ([forum quote](https://forums.unrealengine.com/t/can-i-use-3d-assets-from-fab-s-standard-license-in-a-revenue-generating-web-app/2453541)), which a web page cannot do |
| [cgaxis, Spruce Tree with Snow](https://www.fab.com/listings/fe01521e-0149-4e23-a355-f6df1a3fabe3) | Paid | 1.9M tris (7.8 m tree) | The closest look. Reference only |

The Sketchfab API's CC0 filter (`licenses=7c23a1ba438d4306920229c12afcb5f9`) returned nothing for snow spruce, snow fir or spruce.

**Techniques learned,** behind the list in `SKILL.md`:
- [Witcher 3-style snowy scene, SpeedTree](https://80.lv/articles/tutorial-the-witcher-3-inspired-snowy-scene-featuring-rich-vegetation): bakes a 3D branch top-down into an atlas, lays fronds along the limbs, and uses a vertex channel for the amount of snow. Rocks and ground get snow from the up axis and world-aligned noise.
- [Snowy forest in UE4](https://80.lv/articles/001agt-004adk-creating-a-snowy-forest-in-ue4): branches sculpted and baked, snow painted into the branch textures, plus a world-aligned blend on top. Subsurface on foliage and snow.
- [Making a 3D landscape look like a painting](https://80.lv/articles/breakdown-making-3d-landscape-look-like-painting): normals transferred from a blobby shell, occlusion baked into vertex colour and broken with blocky noise. Firs get a hand-painted jagged alpha.
- [Anime foliage pipeline](https://trungduyng.substack.com/p/tutorial-blender-anime-foliage-pipeline): normals transferred from a smooth emitter onto the leaf cards, then a colour ramp.
- [Fluffy stylized pines](https://80.lv/articles/tutorial-creating-fluffy-stylized-pine-trees-in-maya-zbrush-unreal): not read, as only the summary loaded.

**Built now.** The Blender family, placed by `src/render/winter/place.ts`, drawn by `src/render/winter/shaders/spruce.wgsl` and described in `tools/blender/README.md`.

**Built before it,** and since removed: `src/graphics/pines.ts`, rebuilt with `sonata-reference-modeling`. Its outline is traced from the props strip (constants `SPRUCE_FOOT`, `SPRUCE_TOP`, `ROOTS`, `TIPS` in reference pixels). Each bough is a bent card with a dome of snow above it, and both are textured only by noise in the shader. The owner judged it "not great": up close it reads as paddles and planks, every tree is the same tree, and there is no needle texture. The flat-view tools are in `assets/winter-clearing/trees/` (`flat.mjs`, `refmask.py`, `ref.png`, `mask.png`).

**Open.** Bake a bough texture (needles plus painted snow) into an atlas, move to hull normals from a cone, bake occlusion into vertex colour, add two or three tree layouts, and use impostors for the outer ring.

## 2. After Hours window (December 2026)

The reference shows a small canopy silhouette through glass at night. The species is indistinct. Sonata already has the eight original Blender spruce models from the Winter Clearing study above, each photographed from eight angles in `public/winter/spruce-far-colour.webp` (3.34 MB). Only the alpha channel supplies the outline. No additional tree meshes or third-party assets are needed.

The initial noise pattern stayed fixed to the wall. In the [window study](../scenes/after-hours/window.md), two stands at different depths move relative to one another as the camera orbits. The first pass left too much sky above the branches. Raising the near crown put the branches in the upper part of the gap from the opening camera. Compare [toward the lamp](../scenes/after-hours/baseline/comparisons/11-window-nook.png), [near the glass](../scenes/after-hours/baseline/comparisons/11-window-pane.png) and [the opposite angle](../scenes/after-hours/baseline/comparisons/11-window-across.png).
