# How the engine is structured

Agreed by the owner and built on 23 December 2026. The sources are in the [reading notes](architecture-reading.md).

**A Scene says what it contains, and the engine decides how it is drawn.** A speed-up then reaches every Scene, and a new Scene starts out fast. Before this, each Scene had its own light, passes and order, so all nine drawing commits of the push helped one Scene only.

## What a Scene hands over

`Scene` in `frame.ts` is the interface:

- **`look(seen)`** returns *batches*: a surface with its buffers, its pictures and what to draw of them. `seen` says which view asks, what it can see, and how many metres nobody can see at a distance (`fine`).
- **`update()`** brings the Scene up to date, draws what its light needs, and says what changed.
- **`loose()`** draws what light shines through, and **`over()`** what falls between the eye and the finished picture.
- **`pictures`** are its views, the mirrored one first.
- **Fixed lights,** if its light changes slowly, with `relit()`, a shader function that mixes them.

The engine owns the passes, depth, order, pipelines, kept pictures, resizing, glow and the decision to draw anew.

## The rules it draws by

- **The order of a frame is fixed, in plain code.** There is no render graph.
- **Depth first in every view, then shade only what shows.** A surface opts out with `apart: "alone"`: the rocks, the mirrored piano, and whatever moves over a kept picture. The depth pass keeps the order in which a Scene lists things, so list what hides the most first.
- **A parked view is kept.** What never moves is averaged over 24 frames once, and only what moves is drawn over it. What lies under a moving reflection stays out: Winter's ice and After Hours' window.
- **When only the light changes, kept pictures are mixed.** The engine keeps up to three, each in one fixed light, and draws one of them in each frame. Awake and parked, After Hours went from 5.35 to 2.28 ms and Winter from 6.17 to 3.81.
- **The depth of a kept picture gets a frame of its own,** shared by the fixed lights, so settling costs 4 to 5.2 ms a frame instead of 5 to 7.3. The first frame after the camera stops draws both, unless another picture can stand in. Without that, the view from the last stop flashed for a frame.
- **A model is drawn with only as many triangles as can be seen.** A background thread makes versions that are off by at most 0.5, 1, 2, 4 and 8 mm (`detail.ts`), and the engine takes the coarsest one that is off by at most half a pixel. The piano went from 799,000 triangles to 187,000 in Horizon, 201,000 in Winter and 473,000 in After Hours.
- **What polished things mirror is photographed by one shared photographer** (`photo.ts`).

## What to watch when building on it

- **Light has to add up.** A surface that multiplies two changing lights, or compresses bright light, is right at both ends and slightly off in between. The lampshade in After Hours jumped by 15 of 255 that way.
- **A kept picture holds a whole light, not its share.** The screen's values are averaged, so shares would average differently from today's look.
- **Air is worked out live** from the kept depth, and so is whatever mirrors a changing light.
- **Coarser models need a strict limit on normals.** With a loose one the outline was right, but the lacquer's reflections broke into zigzags. A tilted normal counts like moving a point 0.75 m away from it.
- **Never resize the canvas for speed.** On a new size, [Firefox](https://github.com/mozilla-firefox/firefox/blob/main/dom/webgpu/CanvasContext.cpp) drops the canvas's whole swap chain, starts an empty one and shows it at once (`SetDimensions`, `Configure`, `ForceNewFrame`). In Firefox 162, 12 of 13 changes flashed black. So a lower resolution draws a smaller picture and stretches it over the canvas, as three.js's `PassNode.setResolutionScale` and Filament's dynamic resolution do. The window's own size still resizes it, right before a picture is put on it. Firefox flashed for a second reason too, so it [draws with WebGL2](README.md#firefox).
- **Coarser versions arrive 2 to 3 seconds after the first picture.** Until then, and if the thread fails, everything is drawn at its finest.

## What it costs

| | |
| --- | --- |
| A kept picture for each fixed light | 29.5 MB at 2560x1440 |
| The depth they share | 59 MB, only while a picture settles |
| Making coarser versions | a 44 kB script that loads apart, and about 4 s of one processor thread for each visit |
| Depth first at Horizon's opening view | 0.07 to 0.09 ms, against 0.63 gained from the seat |

## What stayed with its Scene

- **Horizon's picture** (`Lit` in `horizon.ts`) uses the shared order of passes with its own samples. The music's lights can appear anywhere, so it keeps facts about surfaces and not colours, and its tree sways while parked.
- **The light map** (`unfold.ts`) stays in After Hours, because no other Scene has light to put on it.
- **Effects:** the aurora, the sunbeam, the lake, the creatures, rain and snow.

**Left out: the engine writing the shader around each surface.** Only Horizon needs two kinds of pixel from one surface, and only After Hours measures bounced light through its surfaces. Look again when another Scene needs either.

**Rejected:**

- Each Scene writing its own list of shared passes: every new idea would still have to be added to each list.
- A tool that times each choice and stores the winners: rules carry over to the next Scene, and stored winners don't.

## When to rethink it

- **An option that serves one Scene only** goes back to that Scene.
- **Two Scenes that need a frame of their own:** switch to a list of shared passes for each Scene.
