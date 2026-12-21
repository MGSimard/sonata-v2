# After Hours · record wall

Variant C shows a cut into the walnut with a level head, a long rounded right return, two slim shelves and a continuous lower cabinet. The plan shows the cabinet bending behind the piano. Keep the bright spines, dark gaps and lone tree sleeve legible. Since the [layout review](README.md#the-wall-layout), the turntable stands beside the opening camera, out of the opening view. Check the depth from the bench and the right jamb from across the room. Local crops live in `assets/after-hours/record-wall/`.

The wall bends on a 2.2 m radius. Along the wall, a 0.41 m walnut margin leads to the [library](#library) round the curve, then a 0.32 m pier. The glass bay starts where the curve ends, then another 0.32 m pier, the open shelves, and a 0.41 m margin before the front corner. Positions along the wall live in `NICHE`, `DISPLAY`, `STACKS` and `LIBRARY` in `src/graphics/after-hours-place.ts`. A 2.37 m opening sits above a 665 mm counter, with 425 mm of depth for 315 mm LPs. The built-in follows the room in Three.js. One stationary record player, about 452 × 362 × 151 mm, sits on rubber feet with its origin at the centre of its footprint. The concealed construction, parked arm and controls are inferred. Deliver it as a Y-up GLB with finishes tagged for Sonata. No animation or separate asset budget was specified.

Warm light comes from the slot above the panelling and from behind the lips of the shelves. Aim for oiled walnut #60412d, veneer #453026, charcoal #211919, brass #cd9755, nickel #c2b7a7, paper #e4d4bc and oxblood #933c2e. Check the arc from the opening first, then the sleeve, platter and stylus in the fixed inspection views.

## Library

Books fill an open walnut grid round the corner's curve, in seven cubbies across. The grid keeps the counter, both shelf lines and the 2.045 m head of the glass bay and open shelves. Below the counter, two rows of about 0.27 m suit books, over a recessed toe kick like the counter's. Inside, the walnut darkens toward the back. The board under the books is lit only along its front edge.

The books stand 5 cm behind the face, 22 to 52 mm thick and 0.2 to 0.31 m tall. Fuller and emptier cubbies alternate. A partly filled cubby leaves a gap at one side, its last books leaning into it, sometimes with a pile lying flat. Most books are bound in dark, worn cloth with foil rules, a label or a column of title type on the spine. About a quarter keep a cream or white paper jacket with a coloured band. A cream page block shows at the head and tail.

The cove lights the front of each cubby. Two cubbies, one above the counter and one below it, have a small downlight behind the front lip that grazes down the spines. The books, boards and light are built in `src/graphics/library.ts` and the `books` finish. Compare [close up](baseline/comparisons/31-library-elevation.png) and the [whole run](baseline/comparisons/31-library-run.png).

## Before the layout review

Before the review, the glass bay sat round the curve and the open shelves behind the tail. The [opening](baseline/comparisons/07-wall-opening.png) crops the bottom of the curve at the right of the screen. Check the full return [from the side](baseline/comparisons/07-wall-oblique.png) and the view [over the keys](baseline/comparisons/07-wall-bench-up.png). The [tree sleeve](baseline/comparisons/07-wall-print.png) is an original sepia landscape on an open gatefold. The [turntable](baseline/comparisons/07-wall-deck.png) has an enamel top plate, walnut sides, a stepped platter and a parked pickup. The positions, shelf lights and camera limits share the same wall radius. The shadows from the stacks and the reflections from the shelf lights are approximations.

## Rebuild

From the repo root in PowerShell with Blender 5.3 and Chrome installed, run

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/turntable.py -f 1 -- --clay
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/turntable.py -f 1
node tools/blender/pack-after-hours.mjs
node tools/blender/pines.mjs
```

Keep the exported `public/after-hours/turntable.glb` and `public/after-hours/pines.webp` with the scene. The work files, neutral renders and clay GLB stay under `assets/after-hours/record-wall/`. To inspect the finished assets with Vite running at localhost port 5173, run `node tools/blender/after-hours-shoot.mjs record-wall`. The setup writes four views in the workspace's `room/` directory. `node tools/blender/after-hours-shoot.mjs library <folder> [prefix]` shoots the whole wall, the books and the fixed opening, bench and third-person views.
