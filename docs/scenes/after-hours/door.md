# After Hours · room entrance

The original composition never showed an entrance. This proposal puts one closed, inward-swinging door in the panelling behind the opening camera, on the keyboard side. The clear floor in front of it leads to the bench. Keep the corner beside the rug empty.

Check the door across the piano, from the approach and close to the latch. The leaf is 900 × 2100 mm, with its own pivot at the left hinge. The frame origin is the floor at the centre of the wall opening. These are design estimates. The door rests closed in Sonata. The Y-up GLB contains the frame and a separate hinged leaf with its hardware. There is no supplied asset budget.

Use the room's cove grazing down the wall, a dark outline, a shallow recessed panel, and a brass lever just over a metre from the floor. The walnut and brass echo the record wall and turntable. Target colours include wall #453026, frame #352219, walnut #704b36, shadow #211713, aged brass #b18148 and highlights #ebc58d.

## Placement

The front wall has an opening centred at x = 4.3 m, z = 0.75 m. At [90° in Blender](baseline/comparisons/10-door-swing.png), the door reaches 0.91 m into the room, leaving about 1.8 m to the rug. The [view from the entrance](baseline/comparisons/10-door-entry.png) shows the route to the bench. Compare [from the piano](baseline/comparisons/10-door-room.png), [the approach](baseline/comparisons/10-door-approach.png), [the lever](baseline/comparisons/10-door-handle.png) and [the opening shot](baseline/comparisons/10-door-opening.png).

## Rebuild

The live Blender workspace is `assets/after-hours/door/Door.blend`. In that file, call `runpy.run_path(absolute_script_path)["build"]()` with the absolute path to `tools/blender/door.py`. This creates a new scene, exports `public/after-hours/door.glb` and saves the workspace. Use `build(clay=True)` for the separate swing study. Rotate the clay leaf around its local Z axis by −90° to check the swing. Keep the exported walnut leaf closed.

To regenerate the GLB in a separate background file from the repository root, run

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --python-exit-code 1 --python tools/blender/door.py
node tools/blender/pack-after-hours.mjs
```

Both Blender and the wall geometry read the opening dimensions from `src/graphics/door.json`.
