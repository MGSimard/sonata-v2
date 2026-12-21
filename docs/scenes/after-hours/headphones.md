# After Hours · Headphones and record sleeve

The [main frame and nook detail](baseline/Variant%20C%20-%20The%20Listening%20Room.png) show one pair of dark headphones on a cream-edged record jacket to the right of the lamp. In the nook detail, the nearer cup spans about 15 pixels. It has a bright ring and a dark centre. A highlight follows the headband. The cover has a patch of warm red. The rest of the artwork and construction are interpretations.

Keep the lamp and table fixed. The [placement](../../../src/graphics/headphones.json) uses metres and degrees. Allow 314 mm across the sleeve and roughly 100 mm across each pad. The jacket pivots at the middle of its underside and the headphones between the cups at the contact plane. Both are fixed in one Y-up GLB with no supplied geometry budget.

Use the cream edge, the glint on a dark cup and the curve of the band to make them legible from the 50° opening camera. Check the pad contact from the side and the sleeve from above. Compare clay and finish from a fixed 72 mm studio camera. Light comes from the lamp at the left. The palette runs from `#141217`, `#291e1b` and `#59301e` through `#b37847`, `#c64b2e`, `#e6cfa3` and `#ffebc5`.

## Visual review

- **Match** · The [opening](baseline/comparisons/06-headphones-opening.png) shows the cup against a pale edge. The [nook](baseline/comparisons/06-headphones-nook.png) keeps the lamp and seat in place.
- **Close** · The [cup](baseline/comparisons/06-headphones-detail.png) has a walnut face and fine concentric ribs. The [jacket](baseline/comparisons/06-headphones-sleeve.png) carries an original illustration for a fictional solo piano LP, *Night Pieces*. The band partially covers the moon.

The [first pose](baseline/comparisons/06-headphones-before.png) sloped the band independently of the rails to reach the paper. The joint looked bent. The [second pose](baseline/comparisons/06-headphones-aligned.png) uses straight slides in a single plane with the headband. The generator rotates the assembly around the cup centres until the crown touches the sleeve, about 12.6° in this pose. The metalwork stays clear of the paper. [Sony's parts guide](https://helpguide.sony.net/mdr/wh1000xm4/v1/en/contents/TP0002752814.html) illustrates the slider function. The joint dimensions here are estimates.

## Rebuild

From the repository root, run the [cover printer](../../../tools/blender/night-pieces.mjs) with Chrome installed. It uses Sonata's local Newsreader and Figtree files. The [Blender generator](../../../tools/blender/headphones.py) packs the cover and the walnut texture into the [GLB](../../../public/after-hours/headphones.glb).

```powershell
node tools/blender/night-pieces.mjs
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
& $blender --background --factory-startup --python-exit-code 1 --python tools/blender/headphones.py
node tools/blender/pack-after-hours.mjs
```

Append `-- --clay` for a local clay export. The working files stay under `assets/after-hours/headphones/`. The live session uses `Headphones.blend`. Headless passes write separate files. Render frame 1 to see the [studio view](baseline/comparisons/06-headphones-studio.png).

With Vite at `http://localhost:5173`, run `node tools/blender/after-hours-shoot.mjs headphones` to capture the fixed inspection views. The room renderer approximates contact shadows under the pads, headband and jacket from the same placement used by Blender.
