# After Hours · Wool rug

In Variant C the rug surrounds the bench and the piano with a band of exposed walnut on all sides. Small floral repeats cover the rust field. The main border has larger, lighter flowers between narrow stripes. The raking light at the lamp end picks out the wool. The shadow below the case is broad enough to interrupt the pattern.

Check the opening, the view from the door, the corner at floor level and the caster near the record wall. Estimate a 3.12 × 4.08 m rug with a 12 mm pile and low bound edges. Put the pivot at the centre on the floor. Deliver one static Y-up GLB with a woven colour map. There is no specified budget.

Use [the Mahal example](https://www.1stdibs.com/furniture/rugs-carpets/persian-rugs/antique-persian-mahal-wool-area-rug-muted-madder-red-traditional-design/id-f_48706022/) for the scale of the border relative to the repeats and [the Tabriz example](https://www.1stdibs.com/furniture/rugs-carpets/persian-rugs/antique-persian-tabriz-mansion-carpet/id-f_33087042/) for how the repeat reads at an angle. The ornament is drawn from scratch. Aim for dark indigo #282432, madder #833b2a, rust #a05436, walnut #462c24, ochre #b28052 and faded flax #d2ae7c.

## Placement and finish

The old box extended 10 cm past the straight part of the shelving wall. The shorter rug ends at z = −2.82 m, leaving about 28 cm of floor at the straight wall and 21 cm at the curve. It keeps the bench feet and the three casters inside the binding. Compare [the old tail end](baseline/comparisons/13-rug-before-tail.png) with [the new clearance](baseline/comparisons/13-rug-tail.png).

The [Blender study](baseline/comparisons/13-rug-blender.png) shows the complete repeat. The [floor-level view](baseline/comparisons/13-rug-edge.png) shows the lower cord, mitred border and rounded corner. The knots and dye variation are in the colour map. Sonata adds the light on the pile, the wrap around the cord and the shadow on the walnut. Judge how much of the pattern should stand out from [the door](baseline/comparisons/13-rug-entry.png) and [the opening camera](baseline/comparisons/13-rug-opening.png).

## Approved texture

Draw the pattern at 3120 × 4080, then scale the finished map to 1566 × 2048 in Blender before WebP export. The owner preferred the softer edges because they look like wool fibres. The pattern stays legible from the piano. Compare the [opening](baseline/comparisons/33-rug-2048-opening.png), [bench](baseline/comparisons/33-rug-2048-bench.png) and [border](baseline/comparisons/33-rug-2048-edge.png). Each sheet shows the original on the left and the approved version on the right.

## Rebuild

Run `node tools/blender/rug.mjs` from the repository root to draw `assets/after-hours/rug/Madder.jpg`. In the dedicated `assets/after-hours/rug/Rug.blend` workspace, load the absolute path to `tools/blender/rug.py` with `runpy.run_path`. Call its `build(clay=True)` for the corner study or `build()` for the complete rug. Each pass creates a new scene. The wool pass embeds the colour map and exports `public/after-hours/rug.glb`. Blender and Sonata share `src/graphics/rug.json`.

To generate a separate working file, run the following after drawing the map. The first command exports the model, the second packs it and the third captures the room with Vite running on port 5173.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --python-exit-code 1 --python tools/blender/rug.py
node tools/blender/pack-after-hours.mjs
node tools/blender/after-hours-shoot.mjs rug
```
