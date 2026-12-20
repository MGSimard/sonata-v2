# Open Grand reconstruction

Read the [export notes](../../../tools/open-grand/README.md) before editing. The shipping collection is `game-ready`. Keep the original and reconstructed collections as references.

Use the original piano for dimensions and the assembled piano for visibility. Protect what the seated player and orbit camera can see, especially the keyboard and the reflected highlights on black lacquer. Choose detail per surface. A triangle target alone cannot settle a visual decision.

## Work in the gallery

1. Match the live Blender path to `assets/open-grand/Open Grand - Optimized.blend`. Preserve the owner's live edits, including deletions. Keep `Open Grand.blend` untouched as the source. Use temporary storage for recovery copies so the workspace stays at two working files.
2. Keep the full original on the left and the preserved optimized piano in the back row. For each new part, replace the center reference with the corresponding full-quality geometry. Put the rebuilt part in `03 | Reconstruction` at its assembled position. Preserve earlier work there. Preserve the existing gallery layout.
3. Match the original's local axes, pivot, material boundaries and moving clearances. Check mesh users before editing shared data. Staging changes belong on gallery parents. Use independent mesh data for the build so edits leave both reference pianos intact.
4. Apply the change to the live build and save in place immediately. Show matching before/after images at the same scale, including the detail most likely to fail. Label Blender previews clearly. Reserve claims about in-game appearance for Sonata captures.
5. For counts and export, select the intended collection explicitly. Count evaluated triangles per placed object, including repeated parts and tessellated strings. Name the scope, especially while the build is incomplete. A scene total includes the gallery. Render visibility alone does not define an export selection.

## Techniques and failure signs

For a moving gallery comparison, remove the gallery offset in the same matrix expression used to rotate the temporary copy. Reading matrix_world immediately after editing location left the reference hinge displaced. The folding lid turns around the long Finish 114 pin, not the panel origin. Inspect the plate and lid in MatCap at several grazing angles.

Agraffes use Finish 107.001 from both Wrest objects. Measure each guide bore at its center plane and both mouths separately. The mouths are offset, so straight concentric tubes would change the wire clearances.

Hitch pin caps (089) overlap their shafts (090) by about 0.02 mm. Pair them by position and share the lower cap ring. Keep the original 14-sided taper and separate corner normals across the bevel to preserve the narrow highlight.

Fit winding sleeves after laying out the windings. Fit three ridges to each pin axis and measure winding height and wire gauge from the original. Retain the exposed lead and both finishes. Twelve sides showed corners in close-up.

Match string endpoints to the centers of five-sided wire ends. Include the short sections from Wrest-right and Cast plate in the terminations. Five bridge loops share one vertex with a straight section. Split those shells at the break in source face indices before welding each piece separately.

Use Reference | Iron plate as the source when reconstructing the casting. Preserve source profiles and corner normals. Remove opposing internal face pairs before welding. The simplified rims produced visible outline seams, the Boolean build pinched reflections and the parametric trial lost source details. Keep the original rims. Both trials are hidden comparisons. Exclude Finish 091.001 and the existing red felt from later hardware passes. Compare each isolated edit with the full-quality reference before applying it.
The solid soundboard uses an 88 mm quad grid sampled from both sides of the crown, with triangles at the perimeter and a continuous 0.74 mm bevel. The 0.12 mm simplification tolerance applies to the outline. Check crown deviation separately on both faces and count narrow triangles after triangulation. Leave the 17 covered mounting holes filled. When rebuilding Bridge, Tail and Bracing, retain visible fittings and exposed rod sections, omitting the buried portions of the 14 mounting pegs and three rods. The 486 string pins are separate.

On bridge caps, match each corner normal by position and original face orientation after simplifying. Automatic smoothing left diagonal marks below the notches. Inspect the treble end at a grazing angle.

The soundboard ribs and pins are staged separately. Exclude the 17 rib shells and 486 pins when adding the remaining panel and bridges. Trace each rib at its source stations and keep extra sections through the tapered ends. Compare the tilt of each soundboard pin using both cap centers.

Find pin axes from the two source cap centers. A length cutoff and shortest-axis estimate tipped three 4 mm linkage pins sideways. Compare both rebuilt endpoints with the source for every pin. A manifold check alone missed the rotation.

Join the damper guide liners directly to the board openings. Keep the 1.05 mm bore radius around each 0.84 mm wire and check all 71 alignments in the saved pose. Isolate the boards for comparison because the damper heads hide the openings from above.

Keep each polished damper head and slice each felt pad across its length to recover the grooved underside. A convex outline fills the grooves. Build the straight and bent wire sections as one tube. Keep both spring instances per note distinct because their source names differ only by the Blender suffix.

Keep the gold rail's original section and corner normals through the bend. Remove paired internal triangles from the red strip before welding. The pale pads needed a small bevel and 12 sides in the oblique close-up. For each rail screw, replace the backing disc, rectangular slot strip and head pieces with one closed head spanning the full mounting depth. The separate strips poked out through the sides.

For the action frame, fit each front washer's slope and spacer height separately. Twelve sides showed corners in the close-up, so use 16 for the green felt. Preserve the oval upper section of the front pins and the round balance pins. Check both rows in isolation.

After replacing a shared mesh, check the mesh assigned to each instance, including the active object. The first wippen repair counted 88 targets but 059 still used the old mesh. Confirm the saved file has all 88 on the same rebuilt mesh.

Build the wippen fork and pivot tongue into the lever with shared root vertices. Separate closed shells overlapped and left visible seams. Use explicit side normals on the concave profile and inspect both ends at a grazing angle.

Trace both edges of the wippen lever to keep the capstan step. Project the XZ outline into the sweep basis before extrusion. A closed mesh still passed the edge checks when the lever was rotated 90 degrees. Compare one complete side profile before judging the row.

Hammer heads use separate bass and treble profiles. Match heads to shanks by assembled position for previews because the treble numbering restarts at 001. Trace the felt with a 24-point outline and smooth shallow turns. Keep the four small pin ends as six-sided cylinders. Check the slightly sharper felt edges in close-ups.

The keyframe pins and sockets meet at two 24-sided rings. Weld each material separately there to keep both pieces closed. The lock inserts instead shared 54 pairs of opposing triangles. Remove both faces of each pair before joining the outside wall. Check that every edge has two consistently wound faces.

On white keys, remove hidden contact faces between the wood, cap and front facing before welding their boundaries. Split the underside of the cap where the facing ends to preserve the overhang. Welding by position first produced four faces on one edge. Check for one closed body per key. Preserve each note's pivot and keep the counterweights separate because their count and width vary.

After closing a housing, inspect its isolated wireframe for buried hardware. The solid pedal-box floor concealed eight screw assemblies and two strips. Keep the three physical pedal axles as a fixed assembly aligned with the moving pedals' pivots. Apply this distinction to both the generator and the live build.

For polished pedal tips, follow the original cross sections and align successive loops before bridging them. Halving the 32-point sections visibly faceted the brass. Keep the full tip profile and simplify the housing around the felt openings instead. Give each moving pedal its own axle pivot.

When extracting repeated parts, check material boundaries inside connected shells. Three keybed boards shared a shell with the base. Rebuilding only the disconnected boards left gaps that were obvious from above. Compare the exposed assembly from both sides before covering it with the next layer.

| Observation | Technique to reuse | What to inspect |
| --- | --- | --- |
| The case highlight followed the original curve after rebuilding the long bevel strips. The lid trial produced a fan in the lacquer even when the outline looked right. | Trace paired contours from the full-quality shell. Add stations where curvature changes. The case retained its 7 mm radius with six bevel segments along the rebuilt run. Keep the sculpted keyboard ends. | Follow a grazing highlight through the tightest bend and the transition into untouched geometry. Treat the lid simplification as rejected. |
| The bracing perimeter went from 23,434 to 1,522 triangles. The first outline missed the front beam. | Slice the original at several heights. Join the upper wall and lower strip with shared vertices. Map the original layer widths and colors across the underside and exposed ends. Use subtle seam normals and pack both images. | Compare the return, crosspiece and end grain from below. Check that the rim closes and the packed textures survive reopening. |
| Simplification squared the pins and distorted the felt washers. | Rebuild regular rings around a shared axis. Keep shaft diameter, bore, tilt, cap normals and material slots. A 12-sided hammer shank worked at 44 triangles. | Look along the axis for uneven sides and across it for broken highlights. Verify each bore is centered on its pin. |
| Rails lost their rounded profile. Key sticks developed diagonal cracks and collapsed pin openings. | Recover the source profile. Dissolve nearly coplanar faces within material boundaries. Keep sharp edges at slots and smooth only shallow changes of angle. | Compare the whole row at an oblique angle so one damaged repetition stands out. |
| A lid panel turned gold. Darker soundboard pins still matched the original shader. | Compare face assignments, object overrides, shader inputs and normals with the source before changing color. Material indices are local to each mesh. | Check caps, sides and inserts separately under the same light. A reflection change can mimic a material swap. |
| Isolated bracing exposed pins hidden by the assembled piano. Some notches were visible only from underneath. | Sample sightlines through the assembled instrument using the seat and orbit limits in [camera.ts](../../../src/graphics/camera.ts). Retain a simple shape where gaps or motion reveal a part. | Check open and moving states relevant to the part. Limit visibility claims to the cameras and poses sampled. |

## Maintain this record

After a pass, ask what evidence would change the next modeling decision. Add a row for a new failure or reusable technique. Amend the existing row when a better method wins. Keep a rejected approach only while its failure sign helps diagnose future work. Delete superseded instructions and merge duplicates. Leave progress totals, transient object lists and session history in the project or conversation.
