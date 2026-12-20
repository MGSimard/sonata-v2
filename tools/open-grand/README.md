# Open Grand

Sonata uses the instrument and action from [Open Grand](https://github.com/o-zhu/open_grand) under the [MIT license](LICENSE). The action and instrument folders contain source modules imported by the game, including the surface grain generator. Keep the [public notices](../../public/piano/CREDITS.txt) with the shipped assets.

For Blender edits, geometry comparisons and export decisions, read the [reconstruction record](reconstruction.md). Update it when a comparison changes the technique.

## Rebuild the instrument

A normal app build uses the packed files in `public/piano`. Re-exporting requires Blender 5.3 and the local files below. Git ignores `assets/`, so back these up separately before moving to a new workstation.

- `assets/open-grand/Open Grand - Optimized.blend` contains the shipping `game-ready` collection. Save the intended edits before exporting.
- `assets/open-grand/Open Grand.blend` supplies linked source data. Keep the two files together.
- `assets/open-grand/full/` contains `scene.json`, `4p`, `4t`, `5p` and `5t`. These map linkage positions to mechanism IDs for the back action and pedals.

Run from the repository root after installing dependencies.

~~~powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b 'assets/open-grand/Open Grand - Optimized.blend' --python-exit-code 1 -P tools/open-grand/export-rebuild.py -- --game-ready
if ($LASTEXITCODE -ne 0) { throw 'Piano export failed' }
pnpm piano:pack
~~~

The export creates an intermediate `assets/open-grand/game-ready.glb` and bakes `pin-bank.png` and `plate-relief.png` into `public/piano`. Packing writes `public/piano/grand.glb`. Ship all three public files together. The intermediate can be regenerated.

The bench is separate. Run `node tools/prepare-bench.mjs` with ffmpeg on PATH and [tevy’s source](https://tevy.dev/models/grand-piano/v1/lod0.glb) at `assets/piano/tevy.glb`.

## Check changes

Check the seated and orbit views in Horizon and Winter. Play a chord and use sustain to check the action. Pan slowly across the tuning pins and rolled edges. Tags 4 and 5 select the casting and pin bank. The signed glow weight in `piano.ts` flags fine detail for filtering in `glare.ts`. Keep those shaders in sync.
