# Baking a representative tile

Pick a tile containing a hard boundary, a thin feature and an overlap. Keep a high-detail source and a UV-mapped target. Match their transforms. Inspect the target from front, side and the intended camera before projecting. A silhouette that disappears edge-on needs geometry.

1. In Cycles, select the source and make the target active. Set an active image for each pass. Use selected-to-active with a cage that clears the relief without catching adjacent pieces. For metre-scale objects, 0.01–0.05 m is a starting range. Match the ray distance to the projection depth and inspect both extremes.
2. Bake unlit base colour, tangent-space normal, AO and coverage separately. Use supersampling for fine edges. Pad colour and material channels by at least 16 px at delivery resolution, 32 px at 4K. Keep coverage unpadded so the gaps stay open. Check the tile against light and dark backgrounds at reduced size.
3. Treat base colour as sRGB and normal, AO, roughness, metallic and masks as data. For packed ORM use red for occlusion, green for roughness and blue for metallic. Apply AO once to indirect light. Verify normal direction under a moving light and check cutouts in both the colour and shadow passes.
4. Inspect the tile on its receiving mesh in Three.js. Trace black spots to ray misses or intersections, seams to the cage, UVs or tangent splits, and bright fringes to padding or alpha handling. Bake the atlas after the representative tile passes. Reuse it for placement-only changes.

For botanical cards, anchor at the attachment point. Use the physical surface for deposition and the shading normals for light. The [spruce example](../../../tools/blender/README.md) covers folded sprays, real snow caps and a single-tile bake. ComfyUI and Tatami are optional candidates for tileable bark or ground when hardware permits. Branch cards here come from the modelled source.
