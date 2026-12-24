# Sonata pianist

An original male mannequin with no hair or clothing, built from scratch for Sonata with no third-party assets. The [Pianist](../../GLOSSARY.md) is the player's own body and plays in all three Scenes. The owner approved the whole design on 22 December 2026.

| What | Where |
| --- | --- |
| Model, carving, gold and seated pose | [`tools/blender/pianist.py`](../../tools/blender/pianist.py), see [how to rebuild him](../../tools/blender/README.md#pianist) |
| Packing for the app | [`tools/blender/pack_pianist.py`](../../tools/blender/pack_pianist.py) |
| Loading, glaze and gold | [`src/render/world.ts`](../../src/render/world.ts), [`solid.wgsl`](../../src/render/shaders/solid.wgsl) |
| Playing | [`src/graphics/playing.ts`](../../src/graphics/playing.ts), [`src/graphics/fingering.ts`](../../src/graphics/fingering.ts) |
| Working files, references and checks, on the owner's machine only | `assets/character/pianist/` |

## The design

A life-size porcelain mannequin that broke once and was mended with gold. He is the piano turned inside out: ivory outside, black lacquer where he bends, brass at the joints. From across the room he is calm and pale. Up close he has been carved by hand, broken and worn.

| Part | How it looks |
| --- | --- |
| Figure | 1.75 m, slim, male. No face, nose, hair, clothes, collarbones or muscles. |
| Porcelain | Rigid shells 6.5 mm thick with a soft lip. One warm glossy ivory, with no painted shading. |
| Carving | Long knife cuts along the body, good but crude craftsmanship. Only in the normal map. |
| Head | The calmest part: a few broad, faint planes and one small mend at the right temple. |
| Black | A glossy core that shows as even bands at every joint. |
| Brass | A flat bevelled pin at the hips, ringed discs at the knees and elbows. |
| Gold | Clean 3 mm lines that cross whole pieces, ragged here and there, rubbed to black in three spots. |
| Hands | Almost all porcelain, five separate fingers with nails, thin seams. |

- **Quiet where people look for a face.** The head, hands and feet stay calm. The gold and the carving belong to the torso and limbs.
- **Style over realism, sometimes.** Learn how the real craft works, then bend it when that looks better. The ragged gold is the example.
- **Neutral.** He has to fit every Scene, so no flowers, theme or period. Light and mood come from the Scene.
- **Not him.** Voxels, painterly strokes, facets like a gem, cake-icing gold, a coin for a pin, a headband, veins.

## Proportions and posture

- **Limbs.** The sheet sets every thickness. Real slim men set the limb lengths, because the sheet's hands are too long, its feet too short and its knees too high. The legs are shorter than that by the owner's choice: 42 cm thighs and 40 cm shins.
- **Feet.** 27 cm, long beside his shins. The owner compared 25.5 cm and kept them.
- **Bench.** Seat at 0.48 m, its front 0.294 m behind the front of the keys. The left knee reaches 5 cm under the piano and the right 7.
- **Seated.** Front half of the bench, right foot on the sustain pedal, left foot flat. Trunk 6° forward at rest, head bowed about 15°, elbows close to the body and open 94°, forearms level. The [posture research](../research/pianist-posture.md) has the measurements behind this.

## Construction

- **Clean quads, never voxels.** A hard rule from the owner, drafts included. The full rule is in the [`sonata-blender` skill](../../.agents/skills/sonata-blender/SKILL.md). He has 70 pieces and 10,053 faces. The generator stops if a piece is over 600 faces, has anything but quads or carries a remesh.
- **Rigid shells over a black core.** Nothing bends like skin except the forearm, palm and thumb. A single skin caved in at the hip when he sat.
- **Two arcs around one axis.** At a joint, the porcelain on both sides ends in circles around the axis it turns on. The black band between them then stays even in every pose and no porcelain touches.
- **The plates at the knee and elbow move on their own.** The kneecap turns 0.47 of the bend and the elbow's plate half of it, each on its own bone. The app turns them too.
- **Brass** sits square to the surface in a round seat with a raised lip and a 0.8 mm dark gap.
- **Room for the bend.** The back of the knee and the inside of the elbow are open and black when he stands. Players only see him seated.

### Changing a piece

1. Measure the part in `references/beautified-target.png`, the owner's picture of him finished. `beautified-brass.png` has the brass enlarged. It decides style, proportions and brass. The Arcane sculpts in `references/arcane/` show how pieces fit together. These are AI images and concept art, so a shape that breaks in another pose has to change. When two good options conflict, seated wins.
2. Save the .blend, change the generator and rebuild only that piece: `build("Thigh", "HipPin")` takes seconds, a whole `build()` about two minutes. While tuning the finish, `phases/rebake.py` bakes again in about 25 s.
3. Shoot it from the picture's angle with `phases/tools.py` and put them side by side.
4. Run `touching()` at frames 1, 14, 27 and 40, then one whole `build()`. Frame 1 is standing and frame 40 seated.

## Surface

- **Colour.** The linear colours and roughness are in the generator. Lighter ivory looked bleached and darker turned khaki in warm light. The gold is only .7 metal, because fully metallic gold mirrored the dark room and went brown.
- **Shading comes from each Scene's light.** Nothing is painted on.

### Carving

Each piece looks carved to its shape and never sanded. Maeta's faceted white porcelain is the closest real thing, in the [resources](../resources/graphics.md). `Carved` in the generator lays every cut out as a knife stroke that enters, follows the skin and leaves. The deepest one shows. There is no noise, which made ragged, painterly edges.

- Seven to ten long cuts go around a limb, each 29 to 56° wide. Edges rounded by more than about a quarter of a millimetre looked melted, and short, deep shavings looked like dents.
- A cut can't face more than about 33° away from the skin. The hips have no shavings, because those became dents where he rounds under.
- **The head is quieter.** The body's narrow cuts looked like veins on a round skull. It has six or seven cuts, no shavings and 40% of the depth.
- **If it needs more,** cut the long flats into the mesh, which carves the outline and the rims too.

### Gold

`CRACKS` in the generator says where he broke. The hands, neck, feet and face stay whole. Cracks run on around a limb, because small closed chips looked like petals and a branch to both hips drew underwear. The head's one break forks at the right temple. An earlier one over the crown looked like a headband.

How real breaks and repairs look, from the sources under "Kintsugi" in [graphics resources](../resources/graphics.md):

- Fine, hard porcelain breaks in long, nearly straight runs with a few clear bends.
- One crack runs from edge to edge. The next stops where it meets it, often close to square on.
- Between junctions the gold keeps its width. It webs out where cracks meet and widens at a rim. The line is a smooth, rounded bead.
- The gold is powder on red or black lacquer. Where it wears off, it breaks into dashes and the lacquer shows.

What ours does with that:

- **Width.** 3 mm, about three times a tea bowl's. At 2.5 the line faded from view.
- **Worn spots** show black lacquer. Red is more usual, but it could look like blood on ivory.
- **Rough stretches.** The owner wanted some jagged, decrepit edges back. `Mend.rough` picks about one stretch per 190 mm. One per 125 mm was too many.
- **Slopes** sharper than a pixel of the map, 0.9 mm, turned the line into a rope, so they are softened over one.

## In the Scenes

He keeps one finish everywhere and each Scene has its own lights on him. Porcelain returns far more light than wood.

- **Winter.** The moon picks out the flats from above, the lantern from below.
- **After Hours at night.** The cove's light wraps around him and the room's return is over twice as strong on him. Otherwise he splits into cream and dark brown along a hard line.
- **After Hours at dawn.** The room's return fades on the side away from the window, or he turns into a flat grey cutout. The sun warms him.
- **Infinite Horizon.** Cool, weak lights keep him ivory with a lilac shade. Warmer ones gave him the colour of skin.
- **Brass and gold** mirror how bright the surroundings are and only a little of their colour. With the full colour, the red room turned them to copper and the blue sky to grey.
- **First person.** The downward look stops at 47°, which keeps the empty bench out of view.

## The file

771 KB, with 80,424 triangles and one 22 MB texture on the GPU.

- **The normal map** is stored with x above y as one grey picture. Lossy WebP keeps colour at half its resolution, which put faint rectangles on his shoulders. AVIF was a little smaller, but Edge 120 can't read it and the build supports that.
- **The gold map** has the distance to the gold in red and the worn spots in green. It is lossless, because ordinary WebP mixes the two and frayed the gold. The app joins both maps into one texture.
- **Watch the map's direction.** A shader that reads the green of the normal map the wrong way round looks plausible but is lit wrong. Compare with the last approved picture, not only with another new file. The engine had it wrong until 24 December 2026: Three.js turns the green around by itself when it loads a model without tangents, and `solid.wgsl` has to do the same.
- **Only the outside of every piece is drawn,** so a piece that is inside out disappears.
- **A clean rebuild** gives the same picture, but the map is laid out differently each time and the files never match byte for byte. Compare them with `phases/14/same.py` and `close.mjs`.
- **Frame cost** at 2560×1440 with 20 keys held, on the owner's machine: 9.5 ms close by in Winter, 5.9 in Infinite Horizon and 19.1 in After Hours. Moving him takes 0.14 ms. Measured with `phases/14/cost.mjs`.

## Playing

`playing.ts` moves him from the same press times that move the keys, so his fingertips touch the keys they play. There is no recorded animation.

- **Who plays what.** `fingering.ts` plans both hands together, from the notes so far.
  - Notes within 60 ms of each other, and 100 ms in all, are one chord. Each new note plans the whole chord again from where the hands were before it, so the order they land in doesn't matter.
  - Every way to split the chord between the hands is priced in metres of travel, crossed hands included, and the cheapest wins. A repeated chord keeps its fingers.
  - A hand in the middle of something costs more to pull away. That sends the left hand over the right for a high note while the melody goes on.
  - What two hands can't reach is left out, inner notes first. The key still goes down by itself.
  - Pricing each fingering and taking the cheapest is the method of [Zhu et al.](https://www.cs.ucdavis.edu/~neff/papers/cav1477.pdf). They plan one hand at a time from a known score.
- **The shape of the hand.** He was posed with curled fingers, and every movement used to bend as little away from that as it could, so he always played with a claw. Now the hand sits further back and lower and the long fingers reach in between the sharps. It opens on sharps, wide chords and crossings, and rounds for a repeated note. The numbers come from [15 real pianists](../research/pianist-hand-shape.md#6-measured-real-hands-against-ours). The owner asked for this and approved it on 24 December 2026.
- **Thumb under, fingers over.** In a line of single notes, the thumb passes under the finger that just played, or a finger passes over the thumb.
  - The finger it crosses at stays on its key while the hand turns 14° and passes. Once that key is free and 0.14 s have passed, the hand opens over its new place.
  - The next note is planned as if the hand were open already. Without that, scales of more than seven notes a second went thumb, finger, thumb, finger.
  - A run that goes on past the ring finger prefers the thumb to the little finger. In a run the thumb goes a little way under before it is needed.
  - The cost of a crossing and the turn of the wrist are from Zhu et al., sections 3.1.3 and 4.2. They know the next notes and Sonata doesn't, so he goes by the direction of the run. The distances are from the real pianists.
- **The fingertip** rides the key's real travel. The other fingers hover 7 mm over whatever is under them, sharps included.
- **The hand** can only start when the note does. It arrives within 0.1 to 0.2 s, so on a big jump the key goes down before he gets there.
- **Restraint.** The wrist gives about 3 mm into a note and eases back. The owner rejected a bounce when a key is let go and a wobble on landing. No finger joint turns faster than 14 radians a second, or it snaps.
- **Crossing.** The hand that travels furthest goes over, with its elbow out and his back turned to bring the shoulder round.
- **The body.** He leans up to 7° for the outer octaves, looks towards the hand that played last and sways slightly.
- **The pedal.** The foot rocks on its heel and the sole follows the pedal's real travel of about 10 mm.
- **The skeleton.** `export` binds him as he sits, because blending the joints pinches a forearm that turns over a quarter of the way.
- **Checking it.** The scripts in `phases/12/` run from the repository with the dev server on 5199. `fingering.mjs` prints who plays what and needs no server. `chords.mjs` measures the landings, `smooth.mjs` finds snaps, `foot.mjs` follows the pedal and `play.mjs` films a phrase. `phases/13/shots.mjs` photographs him in every Scene. `phases/15/` compares his hands with real pianists and takes close pictures of them. `arrive.mjs` there counts fingers that aren't on their key 0.15 s after a note: 8.4% over the first two minutes of 40 pieces, against 8.6% before the hands were reshaped. Use all 40. Five pieces gave 6.5% against 5.6%, because one early choice changes which hand plays a whole passage. `scales.mjs` prints the fingers for scales at four speeds.

## Still rough

- The little finger can land up to about a centimetre off the middle of its key on an octave with sharps.
- The thumb goes under less often than a real pianist's, and fingers go over it more often: 195 and 1,301 times in 40 pieces, where real pianists did it 547 and 720 times. Ours are counted from his fingering and theirs from the filmed hands, so only the direction is sure. The thumb can only prepare for a note it knows is coming.
- A line that rises five notes and turns back passes the thumb under for the fifth. A pianist who knows the piece would use the little finger.

## Ideas, not started

- **Follow the open Sheet and move the hands early.** The owner's idea. The [reader's research](../research/sheet-reader-layout.md) describes a matcher. A letter Sheet says which notes come next but not when, so he would hover over the next chord as soon as he is free. A wrong guess costs little, because the real note corrects it.
- **A heavier wrist on louder notes.** Today `engine.ts` gives every press the same velocity.
- **Faint light from inside the joints,** or gold that warms, as the playing builds.

## Study 01 · Porcelain

The sheet he started from, at `assets/character/pianist/01-porcelain.png`. It still decides his blank face, thicknesses and hands. The rest of him moved on: the sheet is all white with barely visible seams. The three [piano stills](../research/piano-mannequin.md) informed the written direction.

The moment to capture is the pause before someone plays for themselves. From across the room, the slight bow of the head should say where his attention is. Up close, the fingertips should already have weight on the keys.

## Sheet prompts

<details>
<summary>Reproduce the sheet with the built-in image generator</summary>

The first pass used text alone.

```text
Create an original, meticulously drawn landscape 3:2 character design sheet for SONATA, a contemplative piano experience. A single design, the same adult male artist’s mannequin in every view. Make this a beautiful production model sheet with the sensitivity and line economy of hand-drawn Japanese feature animation. It should feel like seeing a very private moment just before the first note. The drawings are the star.

Layout: one very slim header on a deep midnight ink-blue field, small ivory elegant serif wordmark “SONATA” at left and quiet spaced uppercase “PIANIST    /    01” at right. Delicate desaturated blue-grey hairline rules, ample breathing room. Left 49 percent: a large lyrical finished key illustration at top, with a wide close-up of ONE playing hand across the bottom quarter. Right 51 percent: three unobstructed full body construction turnarounds together on the same plain slightly lighter slate-indigo field. Only lettering besides the header is very small clean spaced labels “FRONT” “SIDE” “BACK” below the three figures. No caption blocks.

Character: a life-size articulated studio drawing doll, made entirely of smooth unpainted satin bone-white porcelain, distinctly a sculpted object. Adult masculine proportions (7.75 heads), lean and graceful, broad gently sloping shoulder line, long tapered ribcage, modest waist, narrower compact hips, relaxed long arms, long slim legs. Everything abstracted into flowing unbroken solid shell volumes. Plain smooth breastplate with no anatomy, simple rounded solid pelvis, plain one-piece tapered porcelain feet. No human skin, musculature, anatomy details, nipples, genital detail, clothes, shoes, hair, accessories or markings. The head is a beautiful featureless sculpted solid, softly flattened face plane with a subtle angle at the jaw and a small squared chin giving the profile a direction. Rounded skull. No eyes, nose, ears, mouth, facial markings or faceplate lines. Slim neck seated in a shallow socket. Let only his head angle and fingers express feeling.

Construction: extremely quiet. Small ivory porcelain ball ends mostly nested INSIDE the shells, thin crescent shadow gaps at shoulder, elbow, wrist, hip, knee and ankle. Continuous limbs taper across the joints. One distinctive low sweeping arch cut into the bottom edge of the ribcage, rising at the sides and dipping to a softly rounded point at the sternum, overlapping a short smooth waist piece. Echo this sweep at the wrist. No exposed mechanics, bolts, wires, metal, black undersuit, armor, sci-fi panels, puppet strings, serial numbers or ornament. All parts the same ivory.

Left illustration: intimate near-side profile of the seated mannequin facing RIGHT at a glossy ebony grand piano. Compose large, from head through hip and part of thigh, keyboard entering from the right, bench just glimpsed. Make his gesture convincing. Slight forward tilt from his hips and head inclined toward the keys, neck relaxed, shoulders low, upper arms hanging easily, elbows near a right angle, forearms nearly level, supple wrists continuing the forearms, both hands resting with curved fingers on the keys. Cool diffuse moonlight high left, a thread of warm reflected light from the piano along the underside of his arm and jaw. Luminous ivory against quiet deep indigo, exquisite silhouettes, subtle violet-blue reflected half-tones, crisp ink contours, restrained cel shadows with delicate gradients. Simple dark field, no scenery.

Lower left detail: a different, enlarged high oblique view of the back of his RIGHT hand and wrist over black and white piano keys. One smooth palm shell, small nested crescent at the wrist, gently arched knuckles. Exactly five separate elegant rounded porcelain digits, four long curved fingers of graduated lengths and one shorter opposed thumb, fine seam at the base of each finger and a delicate bend joint. Show the fingertips touching different white keys naturally, clean groups of two and three black keys.

Right turnarounds: precise neutral front, strict side facing left, and straight rear, same character, exactly equal height and scale, heads and soles aligned on subtle registration lines, fully visible head to toe with margins. Relaxed standing with arms slightly clear of the sides. Use neutral luminous chalk-white local color, fine controlled dark ink line, cool pale blue-grey form shadows for legible sculpting reference. Match the head silhouette, cut lines, joints and proportions in ALL panels. Nothing overlaps. Aim for quiet elegance and exceptionally clear silhouettes, no photorealism or CGI.
```

The first hand study showed only four distinct digits. The edit used the first sheet as the sole image input.

```text
Edit this character model sheet in place. The ONLY area to change is the lower-left hand detail panel below the seated pianist. Preserve every other panel, all figure drawings, the framing, layout, lines, colors, text and labels exactly as supplied. Output the whole landscape 3:2 sheet.
In the lower-left panel correct the digit count. There is a thumb and only THREE long fingers visible. Draw a complete elegant right mannequin hand with FIVE separately visible fingertips on the keys: a short opposed thumb at lower left, and four long, gently arched and clearly separated fingers in sequence (index, longest middle, ring, visibly shorter little finger on the far RIGHT). Show all five from knuckles to tips with NO occlusion of any fingertip. Fan these fingers comfortably apart over the keys. The pinky must be separately legible at the far right, gently curled, its tip touching a white key. A slightly higher view from above is fine if needed. Leave enough room by shifting the wrist slightly left. Preserve the refined satin ivory porcelain finish, thin inset wrist joint, rounded plain fingertips, delicate ink outlines, subtle articulated finger seams and cel-shading of the original. Piano white and black keys are clean, straight and parallel. Do not add any lettering or annotation.
```

</details>
