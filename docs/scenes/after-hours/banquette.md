# After Hours · Curved banquette

One fixed piece frames the player. At the opening angle the lamp should pick out the rolled end and the seat in two separate highlights. From across the piano, the back should read as one long sweep with restrained vertical gathers. From above, the seat should wrap around the table.

The isolated seat in Variant C spans roughly 190 × 68 pixels. Its cushion occupies about a quarter of the height, with a low upholstered base below and a deep rounded crown above. The enlarged seam shows fine warm stitching and grain that gathers toward the seam. The plan suggests a little more than a quarter turn. The exact sweep, division into panels, rear construction and recessed foot are estimates.

The working dimensions are in metres. The outside radius is 1.53, the sweep is 118°, the seat is about 0.45 high, and the back is about 0.9 high. The pivot is at floor level at the centre of the arc. The room plan lives in [banquette.json](../../../src/graphics/banquette.json). One Y-up GLB carries the upholstery, trim and plinth. There are no moving parts or supplied geometry budgets.

The colour targets under the lamp run from the foot and seam recesses through the hide and thread to the reflected shade. The samples are `#100a08`, `#24120d`, `#44251a`, `#70402a`, `#a76a45` and `#f5c49e`. Look for a broad brown reflection with a narrow cream centre on the turning edge.

## Visual review

Compare the [clay](baseline/comparisons/04-banquette-clay.png) and [leather](baseline/comparisons/04-banquette-studio.png) from the same 72 mm studio camera. The [opening](baseline/comparisons/04-banquette-opening.png) and [reverse](baseline/comparisons/04-banquette-reverse.png) use the room's 50° lens and the lighting study's 1920 × 786 crop.

- **Match** · A continuous rounded back frames the player. The cushion and low base read separately [under the lamp](baseline/comparisons/04-banquette-across.png).
- **Close** · The five seat panels and ten back panels give the seat a more regular rhythm than the sheet suggests. The [stitched edge](baseline/comparisons/04-banquette-seam.png) is visible [at close range](baseline/comparisons/04-banquette-end.png). At the opening distance the rolled edge carries the highlight.
- **Close** · The [plan](baseline/comparisons/04-banquette-plan.png) puts the table at the open end of the arc. Moving the lamp and table toward the piano exposed the near cushion. Keep them fixed for further leather comparisons.

## Rebuild

Run from the repository root in PowerShell with Blender 5.3. The [generator](../../../tools/blender/banquette.py) creates the geometry and both leather maps from scratch. The leather pass replaces [the runtime GLB](../../../public/after-hours/banquette.glb). The clay pass writes only to the local workspace.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/banquette.py
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/banquette.py -- --clay
node tools/blender/pack-after-hours.mjs
```

The generated Blender files are `Banquette-Leather.blend` and `Banquette-Clay.blend` in `assets/after-hours/banquette/`. The live MCP session uses a separate `Banquette.blend` there. Only the six parts under the banquette root go into the GLB. The camera, lights and floor stay in Blender.

Sonata uses the embedded dye, normal map, seam shading and roughness with the [room shader](../../../src/render/after-hours/shaders/finishes.wgsl). Broad reflections follow the shape of the upholstery. Fine grain breaks up the lamp highlights. A floor shadow and the camera clearance follow the same arc as the model.

With Vite serving Sonata at `http://localhost:5173`, run `node tools/blender/after-hours-shoot.mjs banquette` to save the across, end and plan views in `assets/after-hours/banquette/room/`. These inspection cameras use the room renderer and can sit outside the player's orbit.
