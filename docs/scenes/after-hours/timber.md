# After Hours · Floor and ceiling

In Variant C's plan the floorboards cross the rug from the window side to the records. The opening shows quiet horizontal figure overhead with a diffuse amber patch to the left of the raised lid. Keep the dark line at the walls, the continuous curve of the cove and the light catching the wood beside the rug. Judge the low sheen from the opening, the board joints beside the binding, and the scale overhead from the bench.

Use the room's 7.5 × 5.6 m footprint, 2.62 m ceiling and piano origin. One static Y-up GLB in metres contains both surfaces. Estimate 36 floor courses with staggered ends and 16 broader runs of veneer above. The floor stays at zero for the rug, threshold and furniture. The finish ranges from `#160e09` and `#2d1910` to `#583321`, `#804a30`, `#a96941` and `#ce8852` in the light.

The grain comes from [Walnut Veneer 02](https://polyhaven.com/a/walnut_veneer_02) by Jenelle van Heerden, Poly Haven, CC0. Each board takes a different cut from the diffuse map. Sonata supplies the stain, oil sheen and room lighting.

## In the room

The floorboards are about 21 cm wide, with the joints offset between courses. The ceiling uses longer leaves about 47 cm wide. In the [first pass](baseline/comparisons/15-timber-first.png) the end joints lined up above the player. Continuous leaves remove that line in the [opening view](baseline/comparisons/15-timber-opening.png). A soft patch of amber above the keys approximates bounced light on the veneer.

The [Blender study](baseline/comparisons/15-timber-blender.png) shows the raw grain before the dark stain. Check the [edge profile](baseline/comparisons/15-timber-grain.png) beside the rug. The bevels stay below the finished floor and lose their sharp highlights when they project to less than a pixel.

## Rebuild

The generator reads the room dimensions and row counts from `src/graphics/timber.json`, and the banquette radius and ceiling height from `src/graphics/nook.json`. Run the first two commands from the repository root to fetch the original grain. The generator checks the image digest and packs it into the asset.

In the dedicated `assets/after-hours/timber/Timber.blend` workspace, load the absolute path to `tools/blender/timber.py` with `runpy.run_path`. Call `build(clay=True)` to check the bevels and `build()` for the textured surfaces. Each pass creates a new scene. The textured pass exports `public/after-hours/timber.glb`.

The third command makes a separate working file. With Vite running on port 5173, the final command captures the ceiling, floor and entry views.

```powershell
New-Item -ItemType Directory -Force -Path assets/after-hours/timber
curl.exe -fSL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/walnut_veneer_02/walnut_veneer_02_diff_2k.jpg -o assets/after-hours/timber/walnut_veneer_02_diff_2k.jpg
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --python-exit-code 1 --python tools/blender/timber.py
node tools/blender/pack-after-hours.mjs
node tools/blender/after-hours-shoot.mjs timber
```
