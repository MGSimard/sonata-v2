# After Hours · Lamp and side table

One warm light, low enough to skim the curved leather and leave the window blue. Keep the lamp at the banquette's open end. The table leaves room for a record beside the lamp.

In [Variant C](baseline/Variant%20C%20-%20The%20Listening%20Room.png) the opening shade spans about 55 × 30 px and the thin round top spans about 98 px. The lamp and table are each about 76 px tall. The detail panel shows pale pleats with bound edges, a small collar and a bright stem. A single warm streak runs down the wide foot. These are the cues to keep at playing distance.

The [dimensions](../../../src/graphics/lamp-table.json) are estimates in metres. The table stands 0.56 high and 0.68 across. The lamp sits off centre with the bulb 1.02 above the floor. A turned walnut top, brass inlay, dark brushed bronze pedestal, linen weave and hidden fittings are interpretations. Under the shade, aim for a range from `#170e0b`, `#382118`, `#603c29` and `#9b6437` through `#da9b55`, `#f4bd83` and `#ffe5bc`.

One Y-up GLB carries two fixed pieces. The table pivots at floor centre, the lamp at its foot. There is no supplied geometry budget. Compare clay and finish from a fixed 72 mm studio camera, then use the room's 50° camera at the opening, across the piano and at the shade. Hold the bulb, exposure and banquette fixed.

## Visual review

- **Match** · The [opening](baseline/comparisons/05-lamp-table-opening.png) keeps a small warm trapezoid above a thin brass line. The [reverse angle](baseline/comparisons/05-lamp-table-reverse.png) separates the dark pedestal from the seat. From [the keys](baseline/comparisons/05-lamp-table-bench.png) the lamp is out of frame.
- **Match** · The [shade](baseline/comparisons/05-lamp-table-shade.png) has 48 folded panels gathered under silk tape. The wire supports and finial are visible [from above](baseline/comparisons/05-lamp-table-above.png). The first bright pass flattened the folds. Reducing the strength of the linen emission kept the centre warm while preserving the seams.
- **Close** · The [tabletop](baseline/comparisons/05-lamp-table-top.png) has more visible grain than the small reference. The studio uses physical materials. In Sonata a room capture and broad highlights approximate the reflection of the cove and shade on the metal. The game lights the player from the same bulb position as before.

## Rebuild

Run the [generator](../../../tools/blender/lamp_table.py) in PowerShell from the repository root with Blender 5.3. The first command replaces the [runtime GLB](../../../public/after-hours/lamp-table.glb) and writes the lit studio scene. The second keeps all output local.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/lamp_table.py
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/lamp_table.py -- --clay
node tools/blender/pack-after-hours.mjs
```

The files in `assets/after-hours/lamp-table/` are `LampTable-Lit.blend`, `LampTable-Clay.blend` and `Clay.glb`. The live Blender workbench uses a separate `LampTable.blend`. Render frame 1 for the [studio view](baseline/comparisons/05-lamp-table-studio.png). The export embeds the linen emission map and walnut colour map. Material properties identify each finish to the [room renderer](../../../src/render/after-hours/furnish.ts).

With Vite at `http://localhost:5173`, run `node tools/blender/after-hours-shoot.mjs lamp-table`. The fixed inspection views land in `assets/after-hours/lamp-table/room/`. They use the same room renderer and include camera positions outside the player's orbit.
