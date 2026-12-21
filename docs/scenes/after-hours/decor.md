# After Hours · Furnished entrance and banquette

Keep the walnut wall plain around the print. The 3.33 m bay between the door casing and the corner holds a 1.626 m console, a pair of ceramic vessels, books and a bronze dish. The table at the far end of the banquette has a 468 mm top with a brass edge and a small tea bowl. The plaster behind the player stays clear.

The 105 mm stepped baseboard stops at the door casing. The slim cornice follows the curved wall through the existing cove light and around the plaster to the slats. Light comes from the existing room sources. The room capture includes the furniture before the piano is drawn.

## References

- [SOUND by Aimé Leon Dore](https://www.aimeleondore.com/blogs/news/sound-by-aime-leon-dore) pairs a small brass-edged table with a leather seat. Leave the stools and track lighting out.
- [Lagrand Interior Design · Warm reading room](https://www.besouw.nl/en/inspiration/warm-reading-room/) inspired the dark mouldings. The extra panel frames competed with the print in the entrance study.
- [Whistler · Nocturne, The Met](https://www.metmuseum.org/art/collection/search/372754), accession 41.1.200, is a public domain etching. The framed reproduction uses the full sheet.

## Compare

The [bare wall](baseline/comparisons/18-decor-before-door.webp), [trim alone](baseline/comparisons/18-decor-trim-door.webp), [furnished study](baseline/comparisons/18-decor-plain-door.webp) and [panel option](baseline/comparisons/18-decor-full-door.webp) share the same camera. The furnished study is in the app. Check the [door](baseline/comparisons/19-furnished-door.webp), [view from the keys](baseline/comparisons/19-furnished-bench.webp) and [banquette](baseline/comparisons/19-furnished-seat.webp).

## Rebuild

Run in PowerShell from the repo root. Blender writes the Y-up model to `public/after-hours/decor.glb` in metres about the piano origin. The camera and approximate contact shadows use its footprints in `src/graphics/decor.json`. Keep the source image, working Blender file and inspection views in `assets/after-hours/decor`.

```powershell
$dir = 'assets/after-hours/decor'
New-Item -ItemType Directory -Force $dir | Out-Null
curl.exe -fsSL 'https://images.metmuseum.org/CRDImages/dp/web-large/DP813609.jpg' -o "$dir/372754.jpg"
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --python-exit-code 1 --python tools/blender/decor.py
node tools/blender/pack-after-hours.mjs
# With the Vite app running on port 5173
node tools/blender/after-hours-shoot.mjs decor "$dir/live"
```
