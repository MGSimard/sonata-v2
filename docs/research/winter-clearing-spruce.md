# Winter Clearing · Spruce reference study

The tree should look heavy enough to bend, with enough air between branches to see how it carries the weight. At the piano, the first things to read are a fine spike, an uneven staircase of dark branches and a few catches of firelight.

All observations come from [the concept sheet](../../assets/winter-clearing/05-concept-sheet.png). Crop boxes below use sheet pixels from the top left. The supplied trace uses the [420 × 640 prop reference](../../assets/winter-clearing/trees/ref.png). The enlargements reveal clusters and gaps. Individual needles, hidden branch counts and the exact viewing angle remain open to interpretation.

## Whole tree · props strip

Sheet (995, 830)–(1100, 990). Read this as a near-front elevation. Hold the foot at (220, 610) and the leader at y = 35. The 575 px height is one model unit. The broadest traced span is 316 px, about 55% of the height. At y = 300 the span has narrowed to 210 px, about 37% of the height. The taper tightens sharply into a thin upright twig.

| Tip y, low to high | 530 | 445 | 370 | 300 | 240 | 185 | 140 | 110 | 70 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Reach from trunk, px | 158 | 145 | 127 | 105 | 82 | 60 | 42 | 27 | 12 |

Treat these as side-view landmarks. The branch origins span y = 500 to 62. At the base, the long side arms frame a lower, forward-facing fan whose ends reach about y = 565. Only a short dark stem shows below it. One tier up, a pair of sprays parts around a deep central notch. Higher up, the trunk shows through narrow breaks between the left and right arms.

For clay, follow the trunk into a whorl of individual arms. Let each arm carry shorter, spreading side shoots. The arm sweeps out and down, then its finer ends hang more steeply. Turn some fans toward the viewer so their foreshortened ridges interrupt the longer side profiles. Vary which side projects and where the gaps open between layouts. The trace constrains the envelope without dictating the number of arms in depth.

## Across the clearing · keyframe

Left (65, 78)–(385, 388), right (630, 78)–(948, 388). On the left a long low arm reaches toward the piano. Its lit tips separate into little hooks. On the right, the nearer crown has a sparse spire, a long left-reaching shoulder and overlapping low fans. Behind it, tall crowns break against the aurora with patches of sky between their upper arms. Preserve uneven heights and gaps as the trees recede. Needle detail disappears early.

The brightest edges face into the clearing, on the right of the left tree and the left of the right tree. Most snow stays deep steel blue. A thin amber edge appears in fragments where a lobe turns toward light. The isolated prop has much brighter lavender and dusty rose planes. Use it to judge shape and use the keyframe to judge scene exposure. Let the scene supply the warm edges and the blue haze across the far silhouettes.

## Within one arm · branch tile

Sheet (140, 862)–(245, 997). The centre-left fan has a broad snow shoulder that divides into several pendant fingers of unequal length. Deep narrow cuts rise between them. The upper-right mass bridges neighbouring shoots before rolling over the edge in thicker, rounded lips. Dark sprigs stick out below the snow and break the rim into short dashes.

Model a connected cap over the supporting fork, then let it split as the shoots diverge. Keep the crest soft, the overhang thick enough to cast a shadow, and the tips ragged. At card size the forked silhouette and shadow under the lip should survive even when individual twigs disappear.

## Painted colour targets

Sampled sRGB pixels in the sheet, including illumination. Keep lantern colour, contact shadow and atmospheric light separate from the baked base colour.

| Sample | Sheet pixel | Read |
| --- | --- | --- |
| `#080C10` | 1049, 938 | Deep gap beneath a fan |
| `#2A2221` | 1046, 977 | Exposed trunk |
| `#142137` | 832, 305 | Snow in deep shade on the right |
| `#24324B` | 207, 302 | Blue snow on the left |
| `#3A445E` | 175, 944 | Rounded face of a hanging shoot |
| `#716C8C` | 1048, 951 | Lavender crest on the prop |
| `#8F7C89` | 1025, 917 | Rose-grey side of the prop |
| `#F1A679` | 238, 901 | Narrow warm rim on the branch |

## Review in the app

Reopen all four crops each round. For clay, judge the taper, the gaps and the low fan from the front and at an angle. For the surface, judge the cap and the broken rim at the size of a single branch. For distance, check whether the fine leaders and dark gaps still separate the skyline. Change one variable per pass and rate up to five visible differences Match, Close or Miss once a render exists.

Use the trunk foot as the ground contact. The winter scene provides the night light, local lantern response and distance haze through `NIGHT`, `lanternLight` and `AIR`. Keep those effects live. ComfyUI and Tatami are out of scope for this spruce. Later, a flat bark or ground sample could use Tatami to derive tileable material maps.

## Review of the first textured GLB

I used Norway spruce (*Picea abies*) as a visual analogue because its fine hanging branchlets suit the painting. The sheet does not identify a species. The target is a tree beside a clearing with fresh snow still resting on adjacent shoots and a few areas of exposed needles. Preserve the supplied outline and the painting's open silhouette. The field observations below guide the distribution of mass inside that outline.

I compared the [front](../../assets/winter-clearing/trees/blender/surface-v1/Spruce-front.png), [three-quarter](../../assets/winter-clearing/trees/blender/surface-v1/Spruce-angle.png), [branch](../../assets/winter-clearing/trees/blender/surface-v1/Spruce-detail.png) and [winter close-up](../../assets/winter-clearing/trees/blender/surface-v1/Spruce-night-detail.png) views. These are isolated Three.js captures. The live clearing's surroundings and exposure remain unjudged.

### 1. Crown outline · Match

Keep A's split lower fan, the narrow leader and the way the shoulders retreat toward the top. A has more visible trunk below the lowest spray than B. B has a useful offset lower arm for a second silhouette. [G. Aas's field photographs and description, figures 4–7](https://www.lwf.bayern.de/boden-klima/baumartenwahl/171646/index.php) show that the main stem and whorls are genuine spruce traits. They can remain legible.

### 2. Density · Close

The front view has plenty of fine detail at the ends. Look between the lowest two whorls on B, then turn to the angled view. The open space runs across much of the tree at the same height. In [Aivars Gulbis's forest-edge photograph](https://www.redzet.lv/en/photo/spruce-tree-forest-covered-by-snow-A-008-18), dark needles connect adjacent levels while individual outer branches remain distinct. [Maurizio Broglio's Alpine spruce photograph](https://www.archiviofloravda.it/FOTOFLORA/PINACEAE/0380.0010/0380.0010-02.jpg) shows this especially well below the airy leader. [D. Oreshkin's taller specimen](https://www.plantarium.ru/lang/en/page/image/id/724566.html) demonstrates how much the outline can vary.

The [structure script](../../tools/blender/spruce.py) gives each major level a set of arms. Short shoots between those levels are concentrated near the spire in [the surface script](../../tools/blender/surface.py). Put a few short, dark sprays between selected lower and middle whorls, mainly behind the trunk. Keep an open wedge on the other side. Judge by the change in overlapping shapes when turning the tree. Evidence from [young Norway spruce stands](https://bioresources.cnr.ncsu.edu/resources/crown-architecture-and-structural-development-of-young-norway-spruce-trees-picea-abies-karst-a-basis-for-more-realistic-growth-modelling/) ties branching to light and competition. A forest-wide density target would be misleading here.

### 3. Snow load and branch response · Miss

The tree droops convincingly in aggregate. The local evidence of weight is inconsistent. In [arm](../../tools/blender/spruce.py), the branch path and side-shoot sag are decided before [Fans.sweep](../../tools/blender/surface.py) picks a snow tile. A heavy patch has no influence on the wood carrying it. Dark exposed ends often hang just as steeply as their more heavily covered neighbours.

[Michael Bründl's Swiss field study, chapter 4](https://doi.org/10.3929/ethz-a-001859435) follows individual spruce branches under load. [Hedstrom and Pomeroy](https://research-groups.usask.ca/hydrology/documents/pubs/papers/hedstrom_pomeroy_1998.pdf) describe the influence of foliage area, prior accumulation, canopy density and unloading. [Yale's Norway spruce observations](https://naturewalk.yale.edu/trees/pinaceae-pine/picea-abies/norway-spruce-200) also show a natural droop independent of snow.

For the next pass, choose a sheltered, loaded or partly shed state for each connected fork. Use it for both snow coverage and additional bend. Keep the stiff base, let the outer length give under load and allow a relieved tip to lift slightly. Preserve the underlying pendant branchlets. This is an artistic approximation. A still image cannot establish snow mass, moisture or wood stiffness.

### 4. Snow silhouette and needles · Miss at close range

[BG Landin's loaded branch](https://bglandin.se/snotyngd-grangren/) shows a continuous cap bridging several twigs. The lip rolls down in unequal lobes. Some green pendants stay entirely visible. [Fotoakuten's backlit branch](https://www.fotoakuten.se/gratisbilder_foto-2894.html) shows shorter, separate pillows. The painting combines both. The GLB repeats narrow white points, with thin planar seams along the outside of the right arm in the close-up.

The [atlas sculpt](../../tools/blender/spray.py) has real depth. Its top projection loses that depth in profile. Give one leading fork a shared cap that spans neighbouring shoots. Test a side projection or a shallow curved lip only there. Leave a longer fringe of bare needles below it. Check the same fork from the side before revisiting the rest of the atlas.

### 5. Materials and night light · Close

The cool snow and interrupted warm highlights are promising. The dark interior becomes nearly uniform at night. In the [shader](../../tools/blender/surface.ts), the standard material already uses the AO map, then a second contact term attenuates the full result. The additional radial darkening affects the interior again. Compare a single AO application before raising overall exposure. Judge against the branch tile's blue shadow planes and narrow amber edge. Keep snow's base colour neutral and let the illumination supply the warm edge. [NSIDC's explanation of scattering in snow](https://nsidc.org/learn/parts-cryosphere/snow/science-snow) gives the optical background. The exposed trunk also reads as a smooth taper. [Yale's bark photos](https://naturewalk.yale.edu/trees/pinaceae-pine/picea-abies/norway-spruce-305) suggest restrained grey-brown scales on the visible foot.

### Production references

- [Ilari Lampinen, Procedural Arctic Forest](https://80.lv/articles/procedural-artcit-forest-environment-production) varies snow coverage by branch and upward exposure. Use the physical supporting surface for placement. The transferred cone normals serve lighting and would misrepresent the slope of an individual shoot.
- [Michael Gerard, snowy Skellige environment](https://80.lv/articles/tutorial-the-witcher-3-inspired-snowy-scene-featuring-rich-vegetation) builds the trunk and main arms first, then uses a baked branch atlas with distinct large and small pieces. Give the ridge, tip and hanging fringe different silhouettes.
- [Quentin Rapicault, Abies Alba](https://gamesartist.co.uk/abies-alba/) keeps deliberate holes while adjusting individual branches and checking normals. This is a fir workflow reference. The species observations above come from spruce.
- [Erik Polasek, cinematic spruce](https://erikpolasek.artstation.com/projects/4bOP11) shows a kit of sculpted branches baked onto intersecting cards. It provides a useful comparison for the thickness of a single arm seen obliquely.

Start with one low fork on A. Hold light, camera, tier reach and neighbouring branches fixed. Judge whether the loaded fork looks heavier than the partly shed one in both the front and angled views. Only then revisit density and material response in separate passes.
