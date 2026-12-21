# After Hours · record wall

Variant C shows a cut into the walnut with a level head, a long rounded right return, two slim shelves and a continuous lower cabinet. The plan shows the cabinet bending behind the piano. Keep the bright spines, dark gaps, lone tree sleeve and the turntable's bright platter edge legible from the opening. Check the depth from the bench and the right jamb from across the room. Local crops live in `assets/after-hours/record-wall/`.

Dimensions are estimates. The wall bends on a 2.2 m radius. A 2.37 m opening sits above a 665 mm counter, with 425 mm of depth for 315 mm LPs. The built-in follows the room in Three.js. One stationary record player, about 452 × 362 × 151 mm, sits on rubber feet with its origin at the centre of its footprint. The concealed construction, parked arm and controls are inferred. Deliver it as a Y-up GLB with finishes tagged for Sonata. No animation or separate asset budget was specified.

Warm light comes from the slot above the panelling and from behind the lips of the shelves. Aim for oiled walnut #60412d, veneer #453026, charcoal #211919, brass #cd9755, nickel #c2b7a7, paper #e4d4bc and oxblood #933c2e. Check the arc from the opening first, then the sleeve, platter and stylus in the fixed inspection views.

## Current pass

The [opening](baseline/comparisons/07-wall-opening.png) crops the bottom of the curve at the right of the screen. Check the full return [from the side](baseline/comparisons/07-wall-oblique.png) and the view [over the keys](baseline/comparisons/07-wall-bench-up.png). The [tree sleeve](baseline/comparisons/07-wall-print.png) is an original sepia landscape on an open gatefold. The [turntable](baseline/comparisons/07-wall-deck.png) has an enamel top plate, walnut sides, a stepped platter and a parked pickup. The positions, shelf lights and camera limits share the same wall radius. The shadows from the stacks and the reflections from the shelf lights are approximations.

## Rebuild

From the repo root in PowerShell with Blender 5.3 and Chrome installed, run

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/turntable.py -f 1 -- --clay
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/turntable.py -f 1
node tools/blender/pines.mjs
```

Keep the exported `public/after-hours/turntable.glb` and `public/after-hours/pines.webp` with the scene. The work files, neutral renders and clay GLB stay under `assets/after-hours/record-wall/`. To inspect the finished assets with Vite running at localhost port 5173, run `node tools/blender/after-hours-shoot.mjs record-wall`. The setup writes four views in the workspace's `room/` directory.
