---
name: sonata-blender
description: Model or texture 3D assets for Sonata, match a concept in Blender, run Blender Lab MCP, bake maps, or integrate and review GLBs, LODs and impostors in Three.js.
---

# Blender for Sonata

The tracked generator owns the asset. Blender is the live workbench. Judge the result in Sonata at the size the player sees it.

Start at the first affected step. For an existing asset, keep the approved layers and reproduce the current view before editing. A setup task ends when the bridge and both documentation searches work.

## Hard rule: clean topology, never voxels

**No voxels in a model we keep. Ever.** A mesh that stays in the `.blend`, goes into a GLB or reaches the app never comes from a voxel remesh, an OpenVDB grid, marching cubes or any other automatic remesher. Drafts and trials included. No deadline, shape or joint is a reason.

The one exception is the snow already on Winter Clearing's spruces and rocks, made before this rule. It stays as it is. Don't copy its voxel step from `tools/blender/surface.py` or `rock.py` into anything new.

- Build the model as a clean cage: loops of quads that follow the form and run around its openings, as few as the shape needs, smoothed by a subdivision surface. When a shape is hard, lay better loops.
- A voxel or other dense mesh has one use, as a source to bake onto that clean model. Delete it once the bake is done.
- Every report on a model shows its wireframe and face count beside the picture, and names any shortcut taken.

## 1. Establish the target

Before opening Blender for a new asset, crop and enlarge the whole subject, its scene context and a material detail. Keep the originals for scale. For a blind build, respect the owner's source boundaries through the agreed comparison point.

Write a short brief covering the intended cameras, physical size, pivot, moving parts, number visible together, delivery format and any supplied budgets. Mark estimates. Record the silhouette, landmark proportions, construction, material boundaries, light direction and colour, 5–8 palette hex values and the few traits that have to survive at a distance. Distinguish measured features from guesses about hidden geometry. Where behaviour matters, check real photographs and relevant artist breakdowns and keep the links.

Show the crops and analysis at the requested checkpoint. Before modelling, establish a repeatable view with known projection, framing, ground contact and scale. A flat comparison also needs the reference pixel grid and anchor.

## 2. Prepare a recoverable build

- For installation, reconnection or recovery, follow [Live Blender Lab session](../../../tools/blender/README.md#live-blender-lab-session). Use the official Lab server in a dedicated window. Check the active file path against the intended asset workspace. Confirm both API and manual searches return relevant results before writing `bpy` code. Repeat the searches for each new operation.
- The bridge executes arbitrary Python. **Save the working .blend before every live code call.** Make a separate recovery copy before a destructive rebuild. Stop if the path is wrong or the save fails. If a manual action is required, give the exact control and wait.
- Keep the generator, source inputs, seeds, export settings and any custom shader in versioned source. Put generated work files, passes and review captures in the asset's ignored workspace. Give the live bridge and factory-startup headless Blender the same entry point. Record the command and the expected outputs. Recreate every accepted live edit in that entry point.

## 3. Work one layer at a time

Reopen the reference crops each round. Use the review loop below before advancing a layer.

1. **Clay.** Build the load-bearing structure with curves, meshes, modifiers or Geometry Nodes. Block large masses first, then separate overlapping forms, then add secondary detail. Check the outline, holes and contact from the matched view and an oblique view. For repeated assets, compare distinct silhouettes at the same scale. Finish when the forms read in grey.
2. **Surface.** Keep geometry where thickness, parallax or a cast shadow defines the form. Bake detail that survives projection. For atlases and transfer errors, use [Baking](BAKING.md). Check the palette under neutral light, then inspect the exported asset under the scene's key, local lights and atmosphere. Finish when material boundaries and highlights read at the intended viewing size.
3. **Distance.** Compare each proposed LOD or impostor beside its source at the same projected height. Turn the camera through view changes. Check holes, edge coverage, light direction, contact and reflections. Record where the difference becomes visible. Choose transitions from those observations. Leave optimization and measurement for the owner's approved phase.

## 4. Review every pass in the app

Export named GLB roots with a deliberate pivot and scale. Verify Y-up, dimensions, transforms, normals, texture channels and alpha on import. Reuse the scene's camera, lighting and colour pipeline. Label any stand-in sky or isolated viewer. Capture the actual scene before making a final judgement.

- Compare the same crop at the same scale. Rank the gaps **Match / Close / Miss**, worst first. Check registration first, then silhouette, depth, values, lighting and fine features. Give each Miss a specific next change.
- Change one major variable. Save the previous capture, reshoot and show the pair. Follow the repository's design iteration rule and the owner's approval gates. If a pass stalls, revisit the earliest mismatched layer.
- For alternatives, hold transforms, camera gestures, quality and exposure fixed. Reset the camera between independent views. Report mask overlap separately from material and scene judgement. State what a crop cannot establish.
- After approval, rebuild from a clean start, reimport and compare with the accepted captures. Run the deferred checks and report remaining defects. Confirm a fresh checkout can obtain every runtime asset before making it a production dependency.

For the Winter Clearing spruce, use the [reference study](../../../docs/research/winter-clearing-spruce.md) for visual decisions and the [workbench guide](../../../tools/blender/README.md) for generators, capture commands and comparison settings. The layered review process adapts [blender-skills](https://github.com/arjun988/blender-skills) to Sonata.
