# Build in playable stages

Follow the [design iteration loop](../../../AGENTS.md#design-iteration) at each stage. Show the smallest running change that lets the owner judge the current decision. Update the brief when a choice changes.

- **Hand the Scene to the engine.** A Scene says what it contains, and the engine decides how to draw it, so a new Scene starts out fast and works without WebGPU too. Read [How the engine is structured](../../engine/architecture.md) before writing its code, and implement `Scene` from [frame.ts](../../../src/render/frame.ts).
- **Block out the space.** Place the piano, player, ground, main silhouettes and light sources in the [graphics worker](../../../src/render/worker.ts). Match the opening frame, then sit at the keys and orbit. Fit the reference's camera to a few measured landmarks, such as the piano's feet, rim corners and lid tip, before building: After Hours' fit showed that Sonata's shared orbit couldn't frame its keyframe. Indoors, check the orbit's nearest distance against the walls. Fix scale and sightlines before detailing props.
- **Show the Scene at rest.** Add materials, depth, idle motion and the ambient mix. Let the owner see and hear the place before the first note.
- **Play a phrase.** Try any musical response as soon as the Scene can show it. If the Scene changes during sustained playing, include the transition and the return to rest. Show the same passage from the bench and from a distance. Include the silence afterwards.
- **Make the Scene selectable.** Check the [Scene-specific Transpose object](../../interface.md#overlay-piano). Trace the Scene through the [worker protocol](../../../src/graphics/protocol.ts), [opening camera](../../../src/graphics/camera.ts), [picker](../../../src/ui/ScenePicker.tsx) and [saved settings](../../../src/settings.ts). Switch away mid-phrase, come back and reload. Check that the right place opens with fresh reactions and the chosen sound.

After design approval, run the [project checks](../../../README.md#running-it) together with performance and regression checks. Cover sparse and dense playing, sustained notes, any transitions, Scene switching and every graphics quality setting. For a pull request, link the brief and give reviewers a way to experience the full passage, such as a short recording with sound or steps to play it themselves.

## When a landmark carries the Scene

1. Crop the reference at the scales that matter. Mark the outline, gaps, proportions and where the weight sits. Separate visible evidence from guesses about hidden structure. See the [spruce study](../../research/winter-clearing-spruce.md).
2. Compare the plain shape with the reference at a matching angle. An overlay exposed the exact sweep of Horizon's crown. For a family of objects, show silhouettes at equal height, then turn them to inspect depth.
3. Isolate the uncertain detail. Winter's [Blender studies](../../../tools/blender/README.md) paired the same branches with and without snow. Use neutral light to see the form and Scene lighting to judge exposure. Check which details remain visible from the bench.
4. Put the result back beside the piano. Check contact shadows, reflections and sightlines from the bench and around the orbit. Look for the surroundings in the lacquer. Winter's aurora appears in both ice and piano.

## When comparison is slow

Use a small development view when it lets the owner compare the same camera, lighting or passage without rebuilding the setup. Reuse the runtime materials and assets where the decision depends on them. Label stand-ins. Keep reusable studies available and retire temporary controls once the decision is settled.

When the layout of a large element is open, try two to four plain blockouts in the live room behind a runtime switch, and shoot each from the same fixed views before modelling any of them. After Hours settled its [record wall](../after-hours/README.md#the-wall-layout) this way; the owner chose by combining two options. After an edit, Vite can serve a module under a second URL, so a page that inspects the room should set the option before the room loads.

After approval, compare the shipped Scene with the study. Winter's approved spruces appeared in the study while the built app still drew the earlier trees. [The integration fix](https://github.com/MGSimard/sonata-v2/commit/b59340a) brought the same family into the app.
