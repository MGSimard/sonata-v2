# Establish one place across every image

1. **Collect references.** Caption each with its source, what to borrow and what to ignore. A photo might settle the scale of the trees while its lighting is completely wrong. Include a reference for motion if a still can't convey it.
2. **Explore different compositions.** Sketch or generate a few opening views with the piano and player at the intended scale. Judge them at rest. Pick one frame that already makes the place worth entering before the music starts.
3. **Make a consistent reference sheet.** Use the chosen image as the input for each new view. Keep a short list of fixed details such as the piano's orientation, landmark positions, light direction, palette and materials. Change one thing per pass. If a landmark drifts, correct that panel against the original frame before using it again.
4. **Show space and time separately.** Include the opening view, the seated view, a reverse or overhead view, material close-ups and colour swatches. Then hold the camera still across a strip showing rest, anticipation, the change and the return. Label what moves and which light sources change. For a steady Scene, show what stays visible during dense playing.

For example, an image edit for Winter Clearing might read “Keep the lantern above the high keys, the gap in the valley behind the piano and the same blue snow. Move the camera to the bench at eye height. Keep the moon visible and the sky clear of aurora.” For the next state, reuse that seated image and change only the light and snowfall.

## Reference sheet template

A sheet lets someone building the Scene see what belongs where, how it feels from the piano and what changes during play. Adapt the panels to the questions the Scene raises. One keyframe per direction is enough for an early comparison.

Use a landscape 3:2 canvas. Use a narrow header: the Sonata wordmark, “Environment concept sheet”, the Scene number and name, and the variant name or a one-line description at the right. Give the main view about three fifths of the top row. Use a dark background, fine dividers and short labels in small spaced capitals so the images carry the detail.

| Position | Panel | What to show |
| --- | --- | --- |
| Top left | Keyframe — main view | The opening composition at rest. Show the player, the whole grand, the dominant landmark and where the light falls. |
| Top right | Alternate moods / music states | A 2 × 2 comparison from one camera. Calm, build, peak and resolution are useful examples. Keep exposure consistent so the lighting change is legible. |
| Middle left | Top down (furnished or level layout) | A furnished overhead view. Place the bench, keys, piano tail, nearby objects and boundaries. Outdoors, show terrain and sightlines. |
| Middle centre, upper | Evolution / sequence | Four captioned frames joined by arrows, showing **how** a change travels. If the states show a bright room at peak, this strip might follow the first glint along the wall, across the lid and back into shadow. Combine the two panels if they tell the same story. |
| Middle centre, lower | Camera shots (examples) | Show the player's actual eye line over the keys, a reverse view and an angle that reveals depth or a potential obstruction. Label cinematic close-ups separately. |
| Middle right, upper | Level blockout (3D) | A plain grey perspective or cutaway showing the main volumes, heights and clearances without surface detail. |
| Middle right, lower | Layout / flow | A simple plan with the opening camera, viewing direction, orbit and likely obstructions, keyed in a small legend: playable area, camera radius, light sources, cover and focal direction. Distinguish camera movement from movement of the player. |
| Bottom left | Environment details | About six close crops of the surfaces that give the place character. Show what makes a seam, a snow edge or a reflection distinctive. |
| Bottom centre | Assets / props | Isolate the objects someone will need to model or source. Show their silhouettes and relative scale. |
| Bottom right, upper | Palette & lighting | Sample shadow, midtone, accent and light colours from the keyframe. Label what each swatch belongs to. |
| Bottom right, lower | Atmospheric layers | Five or six captioned thumbnails that separate the contributions to the image, such as distant haze, falling snow and lantern spill, or window light, shelf glow and reflected amber. |

Earlier sheets show only cinematic camera shots and leave the swatches unlabelled. When you use one as a layout reference, follow this template where they differ.

For a steady Scene, use the music panels to explore a question that matters, such as how much of the view stays clear during dense playing. Omit panels that add no information.

## Generate a sheet from a written brief

Start with the main view on its own. Replace the bracketed text and use the first paragraph below to explore compositions. Once you choose a frame, attach it to the full prompt or keep it visible beside the panels you draw. If you have a measured plan or blockout, include it and specify which dimensions it settles.

```text
Show [Scene name] from [camera height, distance and angle]. The player
would choose this place for [specific mood]. Place the pianist [position],
the keys facing [direction] and the piano tail [direction]. Frame them
with [landmarks]. Light comes from [sources] and catches [surfaces].
Keep [details that carry the mood] visible. Leave [area] in shadow.

Create a landscape 3:2 Sonata environment concept sheet for [variant].
Header: the SONATA wordmark, "Environment concept sheet", "Scene [number]
— [name]" and [variant name or one-line description] at right.
Use the selected main view for composition, light and colour. Preserve
[fixed spatial relationships] across views. Use [layout input, if any]
for geometry. Keep the same instrument and player across views.

Top row — large main view at left. At right, repeat the same camera
for [musical states]. Only [specific elements] change.
Middle — overhead plan, [transition sequence], views from [positions],
grey cutaway and camera path. Show the view from the player's eyes.
Bottom — close-ups of [details], isolated [props], palette swatches
and small crops showing [atmospheric layers]. Use short panel labels.
```

Compare the panels against the main view. Follow the keys to the bench, the lid to its hinge and each light to its source. Check landmark positions against the overhead plan as the camera moves. Regenerate a drifting panel separately or assemble the sheet from individual images. Treat generated dimensions and colour codes as estimates until measured.

## If the artwork stays local

Keep enough text in the [Scene brief](../README.md#keep-the-brief-current) for another contributor to recreate the direction. For generated images, include the prompt you used, describe each input's job and record corrections made after generation. Include the panel or crop name alongside any local filename. A contributor without the image should still know which details to preserve and which decisions remain open.

For example, “The overhead view fixes the bench and piano positions. The close-up shows the hands from the side. The view from the player’s eyes remains open.”

## When the layout matters

Give each input a job. Use the keyframe for composition and mood, photographs for physical behaviour, a prop study for silhouette and the measured 3D layout for placement. A previous Scene's sheet can supply the page layout alone.

If the layout is uncertain, use a simple 3D model to guide the next round of images.

1. Place the actual grand, raised lid, bench and player in an untextured blockout. Check clearances and sightlines from the opening camera, the seat and the orbit. Save the plan and the view together.
2. Use each candidate's own clay render as the image input. Fix the lens, camera, piano orientation and proportions. Explore what finishes, furnishings and lighting do to that view.
3. For the full sheet, supply the chosen artwork, corresponding clay layout and any layout template. Tell the generator which reference governs each panel. Save the inputs and prompt beside the result or link them from the brief.
4. Compare the generated plan against the blockout. Check the angle of the grand and what supports each light. Flag discrepancies in the brief and correct the affected views before using them for construction.

If an approved choice departs from the image, annotate it. Horizon's owner kept the lighter Dusk crown even though darker versions matched the painting more closely.
