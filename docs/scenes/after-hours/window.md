# After Hours · Window behind the bench

The opening shot in Variant C shows about six warm vertical ridges on the near curtain. The far curtain nearly meets the timber slats. Between the two, a dark reveal frames a view of treetops against the night sky. In the 929 px keyframe the sky spans about 9 px near the top. The bottom edges skim the floor and flare slightly. The detail crop shows a fine pile on the ridges and deep shadow between folds.

Check the opening shot, a view along the curtains towards the lamp, the view across the bench and the bottom hems. Keep the lamp on the slat side as the warm key. Aim for #16090b in the folds, #501b1a on the fabric, #9e4430 at the ridges, #301d16 in the reveal, #0b3053 in the sky and #030916 in the trees.

The hidden construction is an estimate. Use one fixed pane in a 1.495 m wide opening with a low sill, two floor-length drops under the 2.62 m ceiling and a roughly 20 cm gap in the cloth. The single static Y-up GLB has its origin on the floor at x = 0 on the curtain wall. No budget was supplied.

## View through the glass

The room wall ends at the opening. The walnut lining runs back to a glazing bead and a pane recessed 116 mm from the wall. The pane reflects the room and projects the view towards two rows of tree silhouettes 4 m and 12 m behind it. The different distances let nearby branches move across the distant trees as the camera orbits. The sky gets darker above and below the horizon. The method covers the indoor camera range. There is no walkable exterior.

## Velvet fold study

The owner flagged triangular folds. In the first mesh, a cosine wave crossed a deep gap over a short distance. Some of its crests turned in 3–5 mm. The grazing highlight drew a bright line along each point. The silhouette was already sharp in the geometry, particularly at floor level.

The [Silent Gliss workroom guide, p. 5](https://thehomeofinteriors.co.uk/wp-content/uploads/Silent-Gliss-Wave-Heading-Curtain-Workroom-Guide.pdf#page=5) describes 60 and 80 mm carrier spacings. Look at [the tape from below](https://www.ritetrack.co.uk/silent-gliss-metropole-accessories-and-brackets/silent-gliss-wave-heading-tape.html) for the rounded turns. [Linwood's Pinot Noir velvet](https://linwoodfabric.com/products/omega-pinot-noir) shows a broad falloff across each fold. The [burgundy curtain listing](https://www.etsy.com/listing/4575098057/burgundy-velvet-curtains-wine-red-pinch) shows a turned hem just skimming the floor like Variant C. Its heading differs from the one here.

[Andrew Price's Blender walkthrough](https://www.blenderguru.com/posts/curtains) uses cloth simulation and separate passes for pleating and surface detail. This static study uses curved sections with horizontal tangents at the front and back. That keeps the folds broad even along the narrow parting. The ideal front radius is about 4 cm, an artistic estimate. Each fold relaxes a little differently below the track. The hem rolls under at floor level. Its shadow follows the exported mesh. The revised velvet shader adapts the [Imageworks sheen distribution](https://fpsunflower.github.io/ckulla/data/s2017_pbs_imageworks_sheen.pdf) to the lamp and uses a softer response for light from the rest of the room.

Compare the hem [before](baseline/comparisons/12-folds-before.png) and [after](baseline/comparisons/12-folds-seam.png). Check the [clay profile](baseline/comparisons/12-folds-clay.png), [lamp side](baseline/comparisons/12-folds-drop.png) and [opening](baseline/comparisons/12-folds-opening.png). Use the same cameras for each iteration.

## Rebuild

The Blender workspace is `assets/after-hours/window/Window.blend`. The generator reads `src/graphics/window.json` for the wall opening and the gap in the curtains. In the dedicated file, load `tools/blender/window.py` with `runpy.run_path` and call its `build(clay=True)` for the plain study or `build()` for the velvet. Both create a new scene. Only the velvet pass writes `public/after-hours/window.glb`.

To generate the GLB in a separate file, run the following from the repository root. The first command exports the model, the second packs it and the third captures the views with Vite on port 5173.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --python-exit-code 1 --python tools/blender/window.py
node tools/blender/pack-after-hours.mjs
node tools/blender/after-hours-shoot.mjs window
node tools/blender/after-hours-shoot.mjs folds assets/after-hours/window/folds
```
