---
name: sonata-foliage
description: Sources or builds trees, shrubs and other vegetation for a Scene. Load before searching for a plant asset, judging its licence, or modelling, shading or placing foliage in code.
---

# Foliage

Vegetation is the asset class most likely to look cheap: the eye knows trees. The work runs in two steps: **source** first, because a good existing asset beats any amount of modelling, then **build** from what sourcing taught. Record every run in the [foliage entries](../../../docs/research/foliage-entries.md), newest last, so the next plant starts from what the last one learned.

Read the entries before starting: an earlier entry may already have covered the species, the sources or the technique.

## 1. Source

Search for a ready asset of the right **species and state** (a spruce under heavy snow, not a summer pine), in a style near the Scene's reference.

- **Licence:** any that allows shipping the file to a browser. Attribution and non-commercial terms are fine: Sonata makes no money and [credits its assets in the app](../../../docs/resources/README.md). Sonata loads assets in a web page, so anyone can download them: a licence that requires end users to be kept from extracting the content cannot be met.
- **Where to look, in order:** Poly Haven (its API lists every model: `https://api.polyhaven.com/assets?type=models`), Quaternius and Kenney (CC0, low-poly only), Sketchfab (filter by licence), then marketplaces as references only.
- **Weight:** check the triangle count and file size against the instance count. A forest of 500 needs a tree well under 5k triangles, or impostors at distance.
- **Provenance:** say if the asset is AI-generated, and look at it before judging it. Listings flatter.

Download each candidate into the Scene's ignored `assets/<scene>/<subject>/sources/` and render it from three sides under the Scene's light. Judge the renders against the reference, not the thumbnails.

Done when every candidate is rendered and judged, or the search turned up no candidate worth rendering, and the entry records each candidate's licence, weight, provenance and verdict. If one passes, place it and go to [`sonata-reference-modeling`](../sonata-reference-modeling/SKILL.md) for the comparison rounds.

## 2. Build

When nothing passes, build in code. Study the best candidates, even unusable ones, for how they solve the subject, and write what you learn into the entry.

The techniques below come from published breakdowns, read as text summaries without their images (sources are in the entries). Where a line applies a technique beyond the subject its source used, it says so. Treat those lines as untested until a build proves them. Pick by the reference's look, then trace the result with `sonata-reference-modeling`.

- **Cards carry the detail.** Geometry gives the masses, and an alpha-tested card with a real texture gives the needles, leaves and snow. Bake that texture once: model or paint a single branch, render it top-down into an atlas (SpeedTree's is two large branches, six small and six smaller pieces), and lay cards of it along the limbs. If the large branches get too little of the atlas, the whole tree looks blurred. Plain noise on a bare card reads as a placeholder at any distance.
- **Hull normals** give foliage soft painterly volume. Each card takes the normal of a smooth shell around the crown (a cone for a spruce, a blob for a broadleaf), blended with its own normal, so light falls across the tree as one mass instead of faceting card by card. The sources used it on broadleaf canopies and bushes; on a conifer it is untested.
- **Baked occlusion drives the colour:** bake occlusion into a vertex colour and drive a colour ramp with it, broken by blocky noise. The source did this on broadleaf trees; running it from trunk to tip on a conifer is untested.
- **A jagged silhouette.** Paint the alpha edge in blocky strokes, as the painterly source did for its firs. It also let a few leaves float free of the branches on its broadleaf trees, so the outline breaks.
- **Snow:** on trees, the sources painted snow into the branch texture, used a vertex channel for how much snow, and added an up-facing blend aligned to the world. The mask from the up axis broken by world-aligned noise was used on ground and rocks. Driving it from the hull normal is untested.
- **Distance:** fewer cards in the lower LODs, then a billboard (SpeedTree exports both). One free pack makes its background trees as image cards from the start.

Done when the build matches the reference in a `sonata-reference-modeling` overlay and holds up from the Scene's cameras, and the entry says which techniques were used and what was left out.
