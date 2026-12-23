# Blender assets

## Piano bench

`bench.py` models Sonata's adjustable artist bench from scratch and writes `public/piano/bench.glb`. It has no textures. Each material is a colour, roughness and metalness for the piano's shader.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --factory-startup --python-exit-code 1 -P tools/blender/bench.py
node tools/blender/pack-after-hours.mjs
```

The second command compresses it with the After Hours models, from 574 KB to 152 KB.

The generator and the game both read [bench.json](../../src/graphics/bench.json), in metres. The top is 580 × 400 mm. The seat winds from 450 to 560 mm, inside the ranges of the [real benches](../../docs/resources/graphics.md#models-and-props) measured, and rests at 480 mm. `gap` is the distance from the front of the naturals to the front of the seat.

`sit(height, gap)` in [bench.ts](../../src/graphics/bench.ts) moves it, and `loadPiano` returns it on the instrument. A screw with opposite threads carries two nuts. They slide the upper ends of the crossed arms, whose angle sets the height. Rebuild after changing any size in the plan. `height` and `gap` need no rebuild.

## Pianist

`pianist.py` models the [Pianist](../../docs/scenes/pianist.md) from scratch, bakes his carving and gold, and seats him at the piano. Its work files go in `assets/character/pianist`, which Git ignores. The build takes about two minutes and replaces `Pianist.blend` there. Give it another `.blend` path after `--` to leave that file alone.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --factory-startup --python-exit-code 1 -P tools/blender/pianist.py
pnpm pianist:pack
```

The build also exports `pianist-raw.glb` beside the `.blend`, 5.0 MB with nothing compressed. The second command needs Python with Pillow and NumPy. It writes `public/pianist/pianist.glb`, 771 KB.

## After Hours

The notes for the [banquette](../../docs/scenes/after-hours/banquette.md#rebuild), [lamp and side table](../../docs/scenes/after-hours/lamp-table.md#rebuild), [headphones and sleeve](../../docs/scenes/after-hours/headphones.md#rebuild), [record wall](../../docs/scenes/after-hours/record-wall.md#rebuild), [door](../../docs/scenes/after-hours/door.md#rebuild), [window](../../docs/scenes/after-hours/window.md#rebuild), [rug](../../docs/scenes/after-hours/rug.md#rebuild), [slatted wall](../../docs/scenes/after-hours/nook.md#rebuild) [entrance decor](../../docs/scenes/after-hours/decor.md#rebuild) and [floor and ceiling](../../docs/scenes/after-hours/timber.md#rebuild) cover the clay and material passes and the Blender workspaces.

The generators export into `public/after-hours`, with textures as WebP at quality 90. Then run `node tools/blender/pack-after-hours.mjs`, which compresses the geometry with gltfpack and skips files that are already packed. The ten packed models total 6.1 MiB, down from 29.6 MiB with PNG and JPEG textures and plain geometry. This includes the [approved 2048 px rug](../../docs/scenes/after-hours/rug.md#approved-texture).

## Winter Clearing spruce

Run from the repository root in PowerShell. The Python script owns the scene. Use a new Blender window for this work.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/surface.py
```

After exporting the family, run `pnpm dev` on port 5173 and run `pnpm spruce:pack` from another terminal. It needs Chrome, and Python with Pillow and NumPy. Repeat the packing step after changing the family or its baked material. Keep the original GLB for editing and distance captures. The app loads the packed files from `public/winter/`, which are committed.

The GLB carries wood, folded needle sprays and separate snow meshes. In `spruce.py`, each main arm gets an estimated snow load based on shelter from the next whorl, a directional drift and occasional shedding. Each side shoot inherits some of that load. The same value drives extra bend and the amount of snow in `surface.py`. Resting branch angle depends on height, habit and tip growth. Snow flex increases toward the end of each branch and reduces the upturn of exposed tips. The gaps between main whorls determine how many intermediate shoots grow there. Each shoot carries new sprays above and below its plane. These are static poses with artistic controls.

To inspect growth without changing the family export, generate a matched pair from the existing atlas. Both use layout A and the same branch seeds. The dry version omits snow deposits and uses the bare spray tile throughout.

```powershell
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/surface.py -- --reuse-atlas --growth
```

The `Snow` class joins deposits across neighbouring shoots by voxel remeshing each whorl. The snow lip keeps its thickness in profile. Baked cards carry the exposed needles and smaller traces of snow. The shader adds fine snow relief, bark scales and reflected light from the snow below. Those details require the shader in `src/render/winter/shaders/spruce.wgsl` when integrating the GLB. A generic GLB viewer shows the underlying materials.

The surface script rebuilds the branch sources, bakes the atlas and exports the eight named roots in `Spruce.glb`. It also saves the high-poly sources in `Spruce-atlas.blend` and the assembled trees in `Spruce.blend`. To adjust placement without baking again, append `-- --reuse-atlas` to the command above.

For a new spray shape, first run `spray.py` with `-- --single` and inspect the four `Spray-0` maps. The padded colour, tangent normal and AO passes use a 48 mm cage and matching ray distance over a 120 mm target. The mask uses zero margin so padding cannot bridge the needle gaps. Each 1024 px projection resolves to a 512 px tile with a 16 px texture margin. The GLB embeds alpha in base colour and keeps AO separate.

## Clay only

```powershell
& $blender --background --factory-startup --python tools/blender/spruce.py
```

Open [the clay study](http://localhost:5173/tools/blender/clay.html) on the Vite dev server. Reload after exporting. The GLB has two named roots, each one unit tall with its origin at the trunk foot. The page scales them to ten metres. The isolated scene uses a flat studio ground and a constant sky for AIR. Winter light uses the project's key direction, lantern response and atmosphere. All surfaces share a neutral clay material on the trees.

## Live Blender Lab session

This workstation uses Blender 5.3.1 and [Blender Lab MCP](https://www.blender.org/lab/mcp-server/) from [the official source](https://projects.blender.org/lab/blender_mcp/commit/dbbf836ad4b1025f14a2b3b504c43903f39e0b04). The checkout is in `%LOCALAPPDATA%\Sonata\blender_mcp`. The add-on was packaged with Blender's `-c extension build --source-dir ./addon/blender_mcp_addon` in that checkout, then installed with `-c extension install-file mcp-1.0.0.zip --repo=user_default --enable`. The project MCP command follows the [Windows setup](https://projects.blender.org/lab/blender_mcp/wiki/Setup) and runs `uv --directory <checkout>\mcp run blender-mcp` over stdio.

The bridge runs Python without a sandbox. Auto Start is disabled. To resume, open the generated `Spruce-clay.blend` with `--online-mode`, then use **Edit → Preferences → Add-ons → MCP → Start MCP Server** on localhost. Only one window should own port 9876. Confirm the saved path with `get_blendfile_summary_path_info`. Use `search_api_docs` and `search_manual_docs` before writing Blender code.

Save the file before each code call. For a rebuild, also make a recovery copy before running the script. This replaces all objects in the working scene. The example reuses the current atlas. For clay only, run `spruce.py` with `run_name="__main__"` instead.

```python
import bpy, runpy
from pathlib import Path

work = Path(bpy.data.filepath)
if work.name not in ("Spruce-clay.blend", "Spruce.blend") or work.parent.parts[-4:] != ("assets", "winter-clearing", "trees", "blender"):
    raise RuntimeError("Open the generated spruce workspace first")
backup = work.with_name("Before-surface.blend")
if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(backup), copy=True, check_existing=False):
    raise RuntimeError("Could not save the recovery copy")
runpy.run_path(str(work.parents[4] / "tools/blender/surface.py"))["build"](rebake=False)
result = {"saved": bpy.data.filepath}
```

Generated files and review captures stay in `assets/winter-clearing/trees/blender/`. Use **Stop MCP Server** in the same panel when finished.

## Runtime geometry and distance

`pack.mjs` groups neighbouring whorls by material so the camera can reject parts of a crown. It locks open mesh borders, limits simplification error locally and writes a Meshopt-compressed `Spruce-runtime.glb`. Keep floating-point positions in tree space for procedural bark and snow.

`bake-distance.mjs` renders the original family in Chrome with the shaders in `distance.ts`, which bake colour and normals without light. It saves `Spruce-colour.bin` and `Spruce-normal.bin` as losslessly deflated RGBA, bottom row first. Both retain the 4× multisample coverage. `atlas.py` then turns them into the app's WebPs, with that coverage exact and the normals within about 1.5° for half the pixels. Each row has eight 320 × 480 views. Regenerate both together when the view count, layout order, framing, surface maps or capture shaders change.

The atlases store coverage, square-root encoded colour with occlusion, and normals. The impostors use camera-facing quads, lit like the meshes.

Trees within 20 m of the piano use the packed meshes. A fixed split keeps each tree in the same representation in the piano, the ice and the main camera. At oblique angles the nearest view can change abruptly. The impostor also approximates interior shade and the depth of branches.

## Forest levels of detail

`pnpm spruce:pack` includes both mesh levels. Run `pnpm spruce:lod` to regenerate just those meshes. `src/render/winter/place.ts` draws them: inside 20 m of the piano it picks between `spruce-near.glb` and `spruce-mid.glb`, and farther trees are impostors.

The forest downloads about 21.5 MB: `spruce-near.glb`, `spruce-mid.glb`, two `spruce-far` pictures and three `spruce-needles` textures shared by both meshes. gltfpack cannot read those linked textures and would make the needles opaque, so `pack.mjs` copies their cut-out back. Meshopt decodes in WebAssembly, which is why `public/_headers` allows `wasm-unsafe-eval`.

`spruces()` in `src/graphics/groves.ts` plants the forest the same way every visit. It refers to varieties by the order of the root letters in `spruce.py`. Keep A and B for the original studies, C and D for younger forms, E for a raised crown, F for one-sided growth, G for heavy snow and H for old, uneven branches. Append new entries without reordering the old ones.

## Ice

`ice.py` builds the seamless 8 m ice tile in `public/winter/`. It is a computed height field, with no Blender modelling. `ICE_SIZE=1024` gives a quick draft.

```
blender --background --factory-startup --python-exit-code 1 --python tools/blender/ice.py
```

The material is in `src/render/winter/shaders/ground.wgsl`. The shoreline is `shore` in `src/graphics/winter-place.ts`, and the material never reads it.

## Rocks

`rock.py` downloads a CC0 boulder scan from Poly Haven, simplifies the stone and grows the snow on it as real geometry. Run it once for each of `a`, `b`, `c` and `d`, all at the same time.

```
blender --background --factory-startup --python-exit-code 1 --python tools/blender/rock.py -- a
```

`ROCK_GROUPS` in `src/graphics/winter-place.ts` places them, and `groundHeight` drifts snow against them. Megascans and other Fab assets stay out: this repository is public, and the Fab Standard License bans standalone redistribution.

## Hand lantern

`hand_lantern.py` models the oil lantern on the ice by the piano's front caster, after the Feuerhand Baby Special: 26 cm tall, with side tubes, a guarded globe and a tipped handle. `src/render/winter/shaders/lantern.wgsl` shades it and draws its flame, its halo and its pool of light on the ice.

```
blender --background --factory-startup --python-exit-code 1 --python tools/blender/hand_lantern.py
```

`FLAME` in the generator must match the last number of `HAND_LANTERN` in `src/graphics/winter-place.ts`.
