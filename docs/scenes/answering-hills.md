# Answering Hills

Scene 5, [#37](https://github.com/MGSimard/sonata-v2/issues/37). In the app, in `src/render/print/`. The owner approved the design on 25 December 2026, and it is finished.

## Decided by the owner

- A flat, living woodblock print with a locked camera. Lively colours, graceful, more interesting than the old prints. The references are for awareness, never to copy.
- The feeling is wonder: discovering a heavenly, mythical Asian world for the first time. Not touristic.
- The piano must not be the first thing seen. Opening the Scene is a breath. The player is found in the picture, and playing draws attention to where the music comes from.
- Colour flows inside the picture, along the shapes it makes, like *Foundation*'s Mural of Souls.
- Rest, then a gradual response to playing, then an awakening.
- No snow, auroras, cherry blossom, mirror-still water, Great Wave or piano on top of a rock pillar. People are fine if they never become an audience.
- Get the place right first. Then decide how notes affect it.
- The whale is revealed gradually. It was too big all the time.
- No barnacles on the whale.
- **Playing prints the picture.** At rest it has no colour and little contrast, only soft grey ink on cream paper. The owner named the game *Gris* here, where a washed-out world gets its colours back. Each note sends ink from the piano to one shape and colours it in. The colours come back one after another, also as in *Gris*: blue, green, the warm ones, then red with the whale.
- It wakes after about as long as in the other Scenes, but nothing gives it away until shortly before. Rising from the first notes was too early.
- Never show the whole creature. It feels more mystical when only a part of something huge is seen, as in films. It lies low, sunk into the clouds.

## Name

**Answering Hills**, chosen by the owner on 25 December 2026. The painter Zong Bing, too old to travel, hung the mountains he had painted on his walls and played to them so that they would all ring. Here a painted landscape answers too, and one of its hills is the whale. "Woodblock Print" was the working title. The code still calls the Scene `print`, and the working files are in `assets/woodblock-print/`.

Not chosen: Undertone, Mountains and Seas, Unnamed Sky and Pond of Heaven, from *Gris* and the other references (`docs/resources/graphics.md`), and before those Sea of Clouds, Floating World, Sleeping Mountain and First Impression.

## Rejected by the owner

- Enlarging, filtering, tracing or warping a finished picture. The Scene has to use the real technique, drawn live.
- Layout sketches made of simple shapes. They looked like clip art.

## How it's drawn

Based on [the research](../research/woodblock-print.md). A print is built in layers, so the Scene is too:

- **Colour blocks** are flat shapes, each wiped from one ink into another (*bokashi*).
- **Key lines** are their own strokes that swell and taper. Clouds, rock and needles each have their own way of being cut.
- **Clouds** come in three kinds: round banks, long flat drifts with a scalloped top and a thin tail, and mist that is wiped away to nothing. The mist hides the creature's jaw. Drifts drawn as plain ribbons looked like rolled paper.
- **The creature** is a body around one curve, so bending the curve carries every line and gold scroll with it. It's about 2,130 units long on a sheet 1,600 wide: the head and one eye show, the back leaves through the top, the tail past the right edge, and its jaw dissolves into mist behind the piano. The eye looks down at the player. A front fin was tried and taken out, because only a stub of it showed. So were two whiskers, which the clouds cut into scraps.
- **Flow** is cut into flat bands of ink in each shape's own direction. Nothing is stretched.
- **Paper, wood grain and uneven ink** stay fixed to the sheet and are worked out once per screen size.

## The reveal

The numbers are in `music.ts`.

1. **At rest** the whale is a hill. It lies 235 units lower, paler, with the mist 78 units higher, and hills cover it, with pines and a small hall along their crest. Its eye and gold are hidden.
2. **For the first 20 seconds of playing** it stays a hill while the notes print everything around it. Over the next 10 it rises. The mist sinks, its shut eye comes clear and the gold scroll draws itself.
3. **It wakes** at 30 seconds, like Horizon and Winter. The lids part, fall shut, then open. The eye finds the player, and only then do the loud inks spread, from the eye outward.
4. **After 5 seconds of silence** it closes its eye, then sinks back over about 25.

Ordinary playing keeps to blues, greens and gold. Red belongs to the awakening, because it was too heavy when any busy passage could bring it out.

## How notes print the picture

- **Blocks.** The drawing is divided into 104 shapes that take their ink together (`within` in `drawing.ts`). `survey.ts` finds where each one can be seen, once with the whale low and once with it risen, so ink never lands out of sight or behind something.
- **At rest** every shape holds only watered-down black ink (`washed` in `print.wgsl`): its colour's own grey, squeezed into the light half of the range. Shapes go no darker than .5 and lines no darker than .2, before the paper. The piano and Pianist are washed out too, so they don't stand out before anyone plays. The first woodblock prints were black only, so colour arriving with the notes follows the craft's own history. Two earlier versions made the notes stand out less: thin, pale colour (transmittance raised to .34), and grey shapes under full black lines.
- **The first note** inks the piano. Every note also sends a ribbon to a block: low notes to large ones, high notes to small ones, and the sky no later than fourth. Holding the key keeps it pouring for up to 6 seconds.
- **Where it lands** the ink spreads along the streams with a ragged, darker wet edge. A printed block that is hit again only stirs.
- **Colours in turn** (`WAVES` in `printing.ts`). Blue is in by 8 seconds of playing, pines by 14, bridge, trunk and pink clouds by 20, and the red halls by 27, while the whale rises. Its own red still comes last, from the eye. A block no ribbon can land on fills in by itself once the rest of its colour is there. The version with every colour mixed is kept in `assets/woodblock-print/printing-mixed.ts`.
- **Pace.** It is the same at any tempo (`node assets/woodblock-print/pace.mjs`). Slow notes split into up to 5 ribbons, and fast ones stir what is printed. The whale is the last block, and most notes go to it once it rises.
- **The sea of clouds** (25 December, the owner's choice, "B"): it covers everything below the bridge, with bare paper tops and colour wiped in underneath, aqua at the back and peach in front (`COOL` and `WARM` in `drawing.ts`). The colour has to start above the middle of each lobe, because the lobes in front hide its foot. What shows between lobes takes its ink with the 240 units of bank around it. Replaced: fully coloured lobes, which the owner wasn't sure about (`drawing-coloured-clouds.ts` in `assets/woodblock-print/`, shown as A in `clouds/covered.png`), and paper with a thin coloured rim, which barely showed when printed (`drawing-pale-clouds.ts`).
- **What real prints do with clouds** (25 December, the owner wasn't sure about the coloured ones): the cloud is nearly always bare paper, and the colour goes behind it, in the gaps and under its foot. Coloured clouds are the exception: grey or black ones that carry somebody, a coloured rim on Chinese prints, and pink or orange streaks at sunset. Each cloud is one merged shape with a few hooked lines, not many outlined balls. Sources are in `docs/resources/graphics.md`.
- **White clouds over deep blue, rejected** (25 December: "Not a fan, I preferred a covered sky"). No gaps in the sea of clouds. Kept in `assets/woodblock-print/drawing-white-clouds.ts`. There, `billow` draws each cloud as one scalloped shape whose outline runs on into a few curls, and `deep` puts blue behind them, which floods in with the first wave. The front row is wiped to pink under its feet, and has to start high because the piano covers everything below y 740. The first try had fussy round feet, inner curls that crossed the outline and straight stretches between the swells. The swells are now spaced along the edge, few feet curl, and an inner curl that would touch another line is left out. 110 of the 112 blocks are in use. Finished and at rest: `assets/woodblock-print/clouds/white-clouds.png`.
- **In silence** the ink leaves over 9 to 24 seconds, the last colour first, once the whale has closed its eye.
- **Ribbons fan out from the strings** (25 December, approved: "thin enough"). They used to start by pitch and bend at random, so they crossed right above the lid. Now each takes one of 9 places along the opening, in the order of where the ribbons are headed (`#from` in `printing.ts`), and leans the same way. While a ribbon is still on the strings its base is solid instead of breaking into hairs. It curves straight into what is above, falls onto what is beside or below, and goes around the piano and the pianist to what is under them. `node assets/woodblock-print/ribbons.mjs` takes 12 pictures of it. All are as thin as the high notes' were ("do thin on all"): low notes used to pour ribbons up to 2.6 times as wide. The old files are `printing-crossing-ribbons.ts` and `stream-crossing-ribbons.wgsl` there.
- **Real hills over the whale's back** (25 December, accepted: "move on to the next thing"). Asleep it used to be one smooth shape that stayed blank until the whale printed, which gave it away. `hills` in `drawing.ts` now covers it with rows of hills, folds and small trees that live along its body (group `HILLS`) and print with the greens. The whale's first ink washes them off along its own edge (`ink.wgsl`), so its back shows through from about 21 to 25 seconds. Its ink spreads at under half the speed of the rest, because at full speed the change was over in 1.5 seconds. After the music stops, the whale fades and sinks, and the hills come back over it. The first try had straight-sided slabs under every hill, bells that all looked the same, tree dots like beads and a neon green. 104 of the 112 blocks are in use. `node assets/woodblock-print/hills.mjs` takes pictures of every stage, `hills.png` shows four, and `before-hills/` has the old files.
- **Rejected on the way:** single tapered strokes, which looked like blades of grass. The ribbon now turns over like silk and has flat bands of dark and thin ink inside.

## Sound

Everything is made in code from noise and the piano's own recordings, so nothing is downloaded. `src/audio/print-air.ts` holds the world and `src/audio/whale-song.ts` the voice.

- **The world waits in the pauses.** While the piano plays, a tenth of it is left. 1.1 seconds after the last note it comes back, fuller for every colour printed: thin air at rest, wind and the far falls (right) with blue, the pines (left) with green, a slow sea of clouds with the warm colours. *Gris* mutes its ambience when a colour returns, which is where this comes from.
- **The whale breathes from the start**, every 12.6 seconds, quietly enough to pass for wind. The hill lifts with it.
- **As it rises** something moves below nearly every note. Rejected: the mountains sending the piano back, first long, then at a quarter of that. The owner's rule: a Scene here never changes how the piano itself sounds. Only the whale's voice and the world ring in the valley.
- **It answers when the player stops.** Four seconds after the last note, and two after the last key is let go, it breathes in, the colour drains, and it sings the top of the last three chords for 8 seconds, two octaves or so down (around 120 Hz, because lower than that the tune is lost). One held string slides from note to note through a throat that opens and closes. The player's own strings tremble along. The song turns the whole print to its loud inks, wave after wave from the eye. A new note hushes it, and it answers again after 6 more seconds of playing. Left alone, it lets out one breath and sinks.
- **When it answers** was tied to how much had been playing (1.8 s after sparse notes, 3 s after busy ones), so it cut into slow songs up to five times a minute. It's now a fixed wait, and the owner chose 4 seconds after trying it. Rests shorter than those 4 seconds count as music for waking it, for the colours and for the next answer, so a slow song wakes it in 30 seconds too. They used to take progress back, and single notes 2 seconds apart never woke it.
- **The sky** is laid with one long brushstroke, as wide as its ink runs.
- **Levels** (`node assets/woodblock-print/listen.mjs` renders, `hear.py` draws them): Horizon's approved ambience is about -57 dBFS and a piano phrase about -28. The full world is about -47, the voice about -23 at its loudest. The first render had the voice 13 dB louder than the piano.
- **The voice is Ancient**, chosen by the owner from four: one held string with an octave below, a light growl and slides. Rejected: Choir (six airy voices, out of tune and spread wide), Throat (slowed most, distorted, a heavy growl) and Backwards (each note reversed, no slides). Their settings and the panel that compared them are gone.

## In the app

- `drawing.ts` draws the whole picture once as one mesh on a 1600 by 900 sheet. `inks.ts` holds every ink in three states: at rest, fresh and loud.
- The piano and Pianist are the real models, seen straight on, drawn to a small target and then cut into the picture in flat inks with a dark outline and thin gold creases. The creases need their own shorter reach, or gold swamps the piano.
- The piano and the bridge share one viewpoint: exactly from the side and .2 radians from above (`PITCH` in `drawing.ts`), without perspective. The piano was turned a little before, which didn't match the bridge. The player stands between the two railings.
- **A plain railing** (25 December): two rails and 5 posts on each side, without thin bars between them. The deck has planks laid across it (the owner: "bring back planks"), drawn on the floor, so they pass behind the player. It is darker than the rails, which stand out against it. With 8 posts, one stood right in front of the player's feet and the pedals. Two of the 5 now frame them. The old version is `drawing-busy-railing.ts` in `assets/woodblock-print/`, and `railing.png` shows the new one.
- **Skipped by the owner** (25 December): dark ink for the "Transpose" label, which is pale pink and hard to read on this Scene's cream. Leave it as it is.
- The camera is fixed (`cameraFixed` in `src/graphics/camera.ts`), so the first-person button is hidden.
- Every new shader also has to be listed in `tools/webgl/collect.ts`, or browsers without WebGPU can't open the Scene.

`node assets/woodblock-print/shots.mjs` takes pictures of it. It starts its own server. Add `none` for the version without WebGPU, `ink` for the printing from the first note to the awakening, `song` for the answer, or `waves` for one picture of each colour coming back.

## Study

`assets/woodblock-print/study/` (kept out of git): `print.html` holds the shaders, `draw.js` the drawing, `woodblock-study.html` both in one page.

## Finishing pass

On 25 December 2026, after the owner approved the design. Everything below was measured on a production build in Chrome, on the owner's RX 6600 XT.

- **Speed**, milliseconds on the graphics card at 2560×1440 on High: at rest 1.15, playing 1.25, awake 1.52, and 1.88 for the slowest hundredth of frames. The goal is to stay below 6.06. The processor takes .3 to .46.
- **Nothing hidden is coloured in.** The picture used to be drawn from back to front, which took 2.84 at rest and 3.27 awake. Now a corner's place in the drawing is its depth. What nothing shows through is drawn first, from front to back, and lines, mist and hills go over it in their old order. At most one step in 255 changes, in about 500 pixels of a 1920×1080 picture. It takes 59 MB of graphics memory at 2560×1440.
- **Screens** (`print.ts`, `node assets/woodblock-print/sizes.mjs`): at 16:9 it is framed as it was approved. Before, the keyboard hid the piano on a phone held sideways, and the whale's eye fell off a phone held upright. Low screens now cut the picture at the top instead of the foot, until the bridge stands clear of the keyboard. Narrow ones move it left and shrink it, down to a strip that holds both the pianist's stool and the whole eye.
- **Loading**: 1.9 seconds on a first visit, 1.2 on a return, .05 when changing to it again. The other Scenes take 3.1 to 4.5 on a first visit.
- **Starting the sound** blocks the page for 66 ms, down from 168. Of those, 42 are the browser preparing the echo. The valley's decays are multiplied along instead of worked out for every sample.
- **Works too:** without WebGPU (a few hundred pixels differ), Low, Medium and High, leaving mid-phrase and coming back, reloading, and 36 seconds of eight-note chords with the pedal down (`switch.mjs`). One run logged "The graphics device was lost", and the picture after its reload was right. 30 more reloads (`reloads.mjs` and `switch.mjs <port> scene`) didn't bring it back, so the cause is unknown.
- `solid.wgsl` is split. `posed.wgsl` puts the models in place, and `solid.wgsl` lights them, which a print doesn't need. All 313 of the engine's pipelines got exactly the same code as before (`codes.mjs`).
- `steady-shots.mjs` is `tools/fixed-shots.mjs` with the limit on a frame's length lifted, which is what this Scene needs to look the same twice.

## Transpose

**A scrap of cloud** (`src/ui/piano/cloud.ts`), chosen by the owner on 25 December from four drawn on the real piano. It's cut like the Scene's clouds: a line that is heavier underneath, hooks that wind up and thin out, and an ink wiped from bare paper to blush. It trails behind when it slides, rocks on the way down, and a note close by puffs it up. At rest it isn't redrawn.

Rejected: a wood shaving off the carver's block (could be a snail), two pine needles (thin, looked like tweezers) and gold leaf (looked like butter). Not drawn: a maple leaf and a paper crane (touristic), a sheet of paper (rejected before for Transpose), a red seal (doesn't float).
