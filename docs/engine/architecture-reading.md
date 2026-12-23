# How the engine should be structured: reading notes

The question, from the owner on 23 December 2026: why does every Scene need its own speed work, when this is a custom engine? The reading list in [issue #20](https://github.com/MGSimard/sonata-v2/issues/20) comes first. The decision is in [How the engine is structured](architecture.md).

## What our own code shows

Read on 23 December 2026 at commit `7c10712`, all three Scenes side by side.

**The same frame, written three times.** Every Scene does these steps in this order, each in its own class:

| Step | Horizon | Winter | After Hours |
| --- | --- | --- | --- |
| 1. Refresh what light needs | a grid of the music's lights | aurora, then the sky as a cube | the Pianist's shadow in the sun |
| 2. The mirrored view | water | ice | none |
| 3. Depth of what stands still | wood and blossom, not the piano | all but the rocks | the room, after the piano is shaded |
| 4. Shade what stands still, anew or 24 times into a kept picture | three kept pictures, written apart from the shared one | shared kept picture | shared kept picture |
| 5. What the notes move, over the kept picture | in a small picture of its own | in the same pass | in the same pass |
| 6. What is see-through or glows | mist, notes, whale, koi, sparks | lantern | rain, dust, Stems, sparks |
| 7. Glow, then the screen | and petals | and snowflakes | nothing more |

What really differs is a short list: what stands in the Scene, its lights, which surface mirrors, and the effects in steps 1 and 6.

**Copied by hand.** The check whether the camera moved, resizing, making and dropping targets, samplers, the common bind group and the "nothing changed" shortcut are in two or three classes each. The first seven entries of the common bind group (frame, view, the Scene's light, two samplers, two cubes) mean the same in all three, except the third in Horizon, which holds the routes its creatures swim.

**A surface is already half a description.** Each of After Hours' finishes fills in a `Surface` (colour, normal, gloss, blur, sheen), and shared functions light it. But each finish then calls the lighting itself and carries its own line for the bounced-light bake, `if (room.survey > 0.) { return measured(s, l); }`. An engine would add both. A few finishes add light of their own at the end, such as velvet's lamp and the shade's glow, so a description needs a place for that.

**The piano already asks a Scene for its light.** `solid.wgsl` calls `skylight()`, `keylight()`, `lampsOn()`, `surroundings()` and `atmosphere()`, and each Scene brings its own. That is an interface between engine and Scene, but only the piano uses it. Winter's rocks, trees and snow and After Hours' finishes each call their Scene's light by other names.

**Pictures hold different things.** Horizon stores light, Winter and After Hours store display values with the glow's weight in alpha. Shared passes have to work with both or settle on one.

**Size.** Of about 6,700 lines, After Hours has 1,843 to itself and Winter 1,487. Horizon's own part sits in the shared folder: 803 lines of shader and 729 of TypeScript.

**The kept picture is lost when it matters most.** After Hours at sunrise, seen from outside the Pianist, draws the whole room anew for every picture, because the Pianist's shadow moves in the sun (`cast` in `after-hours.ts`). Winter does the same for as long as the aurora is open (`#light()` in `winter.ts`). Horizon keeps the tree's surface facts beside its picture and relights them, but in code the other two can't use.

## What a Scene hands over, and the plan of a frame

Read on 23 December 2026 in the engines' own source, docs and talks. I checked the claims about Bevy, Babylon Lite, PlayCanvas and our own code again myself.

- **A Scene hands over things, lights as numbers, and a few functions of its own.** A thing is a shape, a surface, its bounds and how it moves. Filament, Godot, Wicked, Rerun and [Babylon Lite](https://github.com/BabylonJS/Babylon-Lite/tree/master/docs/lite/architecture) all let the engine decide which passes a thing joins. Babylon Lite (Apache-2.0, WebGPU only) is the closest to our size: a surface picks its pipeline once for each kind of target.
- **A surface has to return facts, not a finished colour.** Only then can the engine relight a kept picture.
- **A fixed order in plain code is enough for 5 to 15 passes.** Render graphs mostly handle barriers and shared memory, which WebGPU does itself or doesn't offer. [Bevy removed its graph](https://github.com/bevyengine/bevy/pull/22144) on 28 January 2026. [PlayCanvas](https://github.com/playcanvas/engine/blob/main/src/scene/frame-graph.js) and Babylon Lite run an ordered list and derive only small things from it, such as load and store.
- **The engine compares its inputs with those of the last picture.** [Firefox WebRender](https://github.com/mozilla-firefox/firefox/tree/main/gfx/wr/webrender/src/invalidation) does this and records why it redrew. Babylon.js's snapshot mode, where the user calls a reset, is the version that goes wrong. Movement made in a shader can't be seen from outside, so it has to be declared.
- **Extract from finished cases.** [Muratori](https://caseymuratori.com/blog_0015) reuses nothing before it exists twice. [Metz](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction) names the sign of a wrong abstraction: shared code that gains a condition for each new case. [Weissflog](https://floooh.github.io/2016/02/15/coding-habit-changes.html), who wrote sokol, warns against big architecture ideas.
- **Choose at load, then walk flat lists.** One pipeline and one bind group for each thing and kind of picture. The danger is the number of shader variants, not the frame.

**Three designs, from that reader:** (A) the Scene is a description and the engine owns the frame. (B) The Scene writes an ordered list of shared passes. (C) Every picture is a kept result that knows what it read. The reader picks A with C's comparing inside. B is less work, but a new idea would still have to go into three lists.

**Strongest argument against A:** three Scenes are few and their frames differ. Horizon puts its solids and the water together in one full-screen pass, which doesn't fit A's order.

**Cheapest test:** write all three Scene files against a pretend interface before building anything.

**Not found:** any WebGPU measurement of a shared frame against hand-written code.

## Surfaces and light

Read on 22 and 23 December 2026, in the source of Filament, Godot, Bevy, PlayCanvas, Wicked, three.js and Babylon Lite, and in papers and talks. Some papers were read only in part.

- **A surface is one function that fills in colour, normal, gloss and so on.** The engine writes every shader around it. Filament's [main shader](https://github.com/google/filament/blob/e617d5e/shaders/src/surface_main.fs) works this way. For velvet, leather and metal, it lets the author add one function that is called for each light.
- **Three rules keep shader variants few.** Plain surfaces share one depth shader ([Godot](https://github.com/godotengine/godot/blob/1d0a6fe/servers/rendering/renderer_rd/forward_clustered/scene_shader_forward_clustered.h) does this). A bake of visibility needs no surface code. Only what a Scene uses is built.
- **Keep joining WGSL text.** An `override` can't remove a binding, WESL isn't at 1.0, naga_oil is archived and Slang's web build is 10.8 MB.
- **Store how much of each light arrives, never the lit colour,** and multiply by the live colour in each frame. [Quake](https://github.com/id-Software/Quake/blob/master/WinQuake/r_surf.c) did this in 1996. Unity's shadow masks and Unreal's stationary lights do it for up to four lights. [Ghost of Tsushima](https://www.realtimerendering.com/advances/s2021/jpatry_advances2021.pdf) does it with the sky.
- **Sort light by what changes:** a small still light keeps a mask, a wide one-coloured one a vector, sky and bounced light an average with a direction for each set of lights. Lights that move or appear are gathered live.
- **Our light map holds up.** The lamp's mask and the cove's vector are right. The bounced light is the weak part: a coarse grid with six directions.
- **Baking on the card with ordinary drawing is right for one or two seconds.** Traced bakes took 0.18 to 3.3 s on an [RTX 4090](https://github.com/gkjohnson/three-gpu-pathtracer/pull/949). We lack three things others have: blending across seams, pushing sample points out of walls, and compression, which could take the 56 MB to about 18 (an estimate).
- **One map won't fit every Scene, but one set of rules will.** Flat charts suit a room, a map seen from above suits snow, a 3D grid suits what moves, and a value for each leaf suits a tree.

**Ideas for speed:** mix the night and morning bounce grids into one while the sunrise moves, so a pixel reads 3 values instead of 6.

**Strongest argument against a shared description:** three Scenes, all written already, each with unusual light. If moving the light map into the engine adds more code than it takes out of After Hours and Winter, stop there.

**Not found:** how long WebGPU takes to build a pipeline, or baking times on a card like ours.

## Speed decisions the engine can take by itself

Read on 23 December 2026. Unreal's entries come from a wiki that quotes its source.

- **Every engine decides by rule or by a developer's switch. None measures.** [Unreal](https://indxzero.github.io/ue544cvarwiki/articles/r.earlyzpass) uses material and size on screen for its depth pass, Wicked always draws depth first, and Godot leaves the choice to the developer.
- **A thing drawn depth first can only save two things:** its own hidden layers, and whatever is shaded before it. So the number that matters is how much a model covers itself, which can be counted once without a graphics card. It explains our measurements: trees always gain, the piano gains from the seat, the rocks never do. This rule is the reader's own. No engine was found that uses it.
- **Order:** whole surfaces before cut-outs, nearest first. [Pettineo](https://therealmjp.github.io/posts/to-earlyz-or-not-to-earlyz/) measured 440,640 shader runs near to far against 648,000 far to near, on an RX 7900 XT.
- **Merged buffers with groups culled on the CPU are right for our size.** Culling on the card pays at thousands of draws or millions of triangles.
- **Our snow mesh already uses the known good method.** At the opening view it runs its shader 1.51 times for each pixel it covers, counted on the CPU. About 0.1 ms is left there.
- **Automatic tuning pays little on whole frames.** NVIDIA's [automatic fast paths](https://arxiv.org/pdf/2011.10550) gave 3.5% over 8 games. FFTW saves the choices it timed, and warns that they can be wrong on another machine.
- **Timing variants one after the other can mistake drift for a gain.** [Chromium](https://chromium.googlesource.com/chromium/src/+/main/docs/speed/perf_trybots.md) alternates them. `profile-scenes.mjs` doesn't yet.
- **WebGPU, December 2026:** nothing new makes our frame cheaper on a desktop card. Multi-draw indirect and bindless are behind Chrome's unsafe flag. Setting depth in a shader while keeping early rejection is [switched off for now](https://developer.chrome.com/blog/new-in-webgpu-155-156).

**Strongest argument against automating:** the large gains came from noticing wasted work, and a tuner only flips switches that someone already built. So the engine should hold rules, and measuring should check them.
