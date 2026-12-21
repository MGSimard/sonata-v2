# After Hours · Wall behind the banquette

The opening in Variant C shows roughly nineteen slender, floor-to-ceiling faces between the velvet and the plaster. The dark intervals stay distinct even beside the amber shade. The ceiling cuts a continuous curve across both finishes. From the bench and on the orbit, the edges need depth, a return at the end and a clean junction with the plaster.

One static assembly, exported as a Y-up GLB in metres. Its origin is on the floor where the straight wall meets the bend. The room owns the plaster. The 2.62 m ceiling and 1.10 m bend follow the room plan. The hidden construction is an estimate. Use rounded walnut on a flexible black felt liner. Keep the lamp, curtain, table and upholstery in place.

The lamp lights the faces from below the middle of the wall. Let the wood go dark high up, and keep two scales of variation in the plaster, a broad mineral wash and fine grit. Working palette from shadow to light is `#100906`, `#311c12`, `#6e3920`, `#b16a38` for the slats and `#553426`, `#ac7350`, `#ddb17a` for the wall.

Photo references for the [walnut face and dark backing](https://www.naturewall.com/products/slatwall-acoustic-oiled-walnut) and [limewash on a curve](https://www.limewash.com/products/mahogany). The room uses original geometry and procedural finishes.

## Fitting the curve

The first 1.60 m run stopped at the [left edge of the lampshade](baseline/comparisons/14-nook-first.png). In the [opening view](baseline/comparisons/14-nook-opening.png) the join now falls just beyond the stem. Twenty 43 mm faces sit at 94 mm centres on 9 mm felt. The last six follow the first 56 cm of the curve. The [clay study](baseline/comparisons/14-nook-clay.png) shows the return and the 2 mm radius on each edge.

The plaster starts at the cut edge of the lining. Its coordinates follow the wall so the mineral wash stays continuous through the turn. The two soft patches above the shade and the leather approximate reflected light on that surface. The room lights and furniture stay in their original positions.

## Rebuild

The room and Blender share `src/graphics/nook.json`. In the dedicated `assets/after-hours/nook/Nook.blend` workspace, use `runpy.run_path` with the absolute path to `tools/blender/nook.py`. Call `build(clay=True)` to study the end profile or `build()` for walnut and felt. Each creates a new scene. The walnut pass exports `public/after-hours/nook.glb`. Sonata adds the grain, plaster and light in its room shaders.

For a separate working file, use the first command. With Vite running on port 5173, pack the model with the second command and use the third to capture the five fixed views.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --python-exit-code 1 --python tools/blender/nook.py
node tools/blender/pack-after-hours.mjs
node tools/blender/after-hours-shoot.mjs nook
```
