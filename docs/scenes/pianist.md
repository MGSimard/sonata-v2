# Sonata pianist

The owner wants an original male mannequin with no hair or clothing, to replace the credited figure shared by the Scenes. The [current performer](../../src/graphics/mannequin.ts) still uses the [credited asset](../../public/mannequin/CREDITS.txt). Start the replacement from fresh geometry. The existing model, textures and rig played no part in this sheet.

## Study 01 · Porcelain

Proposed, awaiting review. The moment to capture is the pause before someone plays for themselves. From across the room, the slight bow of the head should say where his attention is. Up close, the fingertips should already have weight on the keys.

Local sheet at `assets/character/pianist/01-porcelain.png`. The three [piano stills](../research/piano-mannequin.md) informed the written direction. The first supplied the shape of the palm and narrow wrist, the second the smooth taper of the arm and the third the seated silhouette. Leave out the strings and forearm inscription.

- **Seated view** — Judge the posture here. The shoulders hang low, the elbows stay close to the body and the forearms are nearly level. The warm edge along the jaw comes from the piano. Each Scene can light the same pale satin surface differently.
- **Front, side and back** — Judge the silhouette and seam placement here. The blank head has a small chin. The shoulders taper to a compact waist. The lower edge of the chest shell arches **up** at the centre in the drawing, reversing the initial prompt. The wrist, elbow and knee joints show as narrow crescents.
- **Hand detail** — Use the revised close-up for the five separated fingers. Use Sonata's own keys for scale and contact. The keyboard drawing and body proportions are illustrative.

The faceless head, slim build, porcelain finish and joint shapes are proposals. Dimensions and joint clearances at the bench remain open.

## Hand motion

Use Handcraft for observation only. Build the hands, rig and animation from scratch. The [catalogue](https://github.com/kevintngo/handcraft/blob/main/library/catalog.json) suggests three useful studies. Watch the neighbouring finger in [Tap](https://kevintngo.github.io/handcraft/#Tap), the knuckles during [Press](https://kevintngo.github.io/handcraft/#Press) and the thumb's range in [Oppose](https://kevintngo.github.io/handcraft/#Oppose).

For a first close-up, hold one note while the next finger hovers over its key. Keep the porcelain tip rigid and let the knuckles yield as the fingertip follows the [key's actual travel](../../src/graphics/grand.mjs). The neighbouring finger can move a little without sounding a second note.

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
