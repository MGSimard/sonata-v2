# Sonata pianist

An original male mannequin with no hair or clothing, built from fresh geometry for Sonata. He plays the piano in all three Scenes. He replaced a credited figure from Sketchfab on 22 December 2026, and nothing of that one is left.

| What | Where |
| --- | --- |
| Model, carving, gold and seated pose | [`tools/blender/pianist.py`](../../tools/blender/pianist.py), see [how to rebuild him](../../tools/blender/README.md#pianist) |
| Packing for the app | [`tools/blender/pack_pianist.py`](../../tools/blender/pack_pianist.py) |
| Loading, glaze and gold | [`src/graphics/pianist.ts`](../../src/graphics/pianist.ts) |
| Playing | [`src/graphics/playing.ts`](../../src/graphics/playing.ts), [`src/graphics/fingering.ts`](../../src/graphics/fingering.ts) |

## Current decisions

- **Who.** The [Pianist](../../GLOSSARY.md) is the player's own body. An original male mannequin with no hair or clothing, built from scratch with no third-party assets.
- **Look.** Ivory over ebony, described in [the design](#the-design). Study 01 still decides his proportions, hands and blank face.
- **Build.** 1.75 m, with shorter legs by the owner's choice. The sheet sets every thickness and real slim men set the other limb lengths, because the sheet's hands are too long, its feet too short and its knees too high. Pieces with a seam at every joint. The arms and hands bend like skin and the rest are fixed pieces, at least until breathing and sway are settled. One normal map for the planes, nails and rounded seam edges of the hands, and a second map for the gold. The sheet's collarbones are left out. Vertex shading only if the clay needs it.
- **Posture.** Front half of the bench, right foot at the damper pedal, left foot flat. Trunk about 6° forward at rest and up to 10° playing, back nearly straight, head bowed about 15°. Elbows at key height, close to the body and open about 105°. Forearms level or slightly down, wrists slightly extended. The clay follows the sheet instead where they differ: trunk 12° forward, elbows open 99°, forearms level. The closer seat below replaces that with 6° and 94°.
- **Bench.** Seat at 0.48 m, its front 0.294 m behind the front of the keys. The piano stays as it is.
- **Joints.** The glTF holds pieces and joints only. IK and joint limits live in the graphics worker: two-bone arms, limited wrists, three-joint fingers with exact key contact and a two-way thumb base.
- **Motion.** Prototype three options behind a temporary switch and compare them by playing: (A) ambient hands, as today; (B) hands that follow the notes; (C) fingers that touch the keys within reach. Animate in Blender only if A wins. In B and C, breathing and sway stay in code.
- **Camera.** It stays. At most the first-person eye moves. The hand close-up is a development view only.
- **Order.** Seated clay at the piano, hand close-up, motion A, B and C, surface and seams, then clean-up and the deferred checks.

## The design

What he looks like on 22 December 2026. The sections further down have the reasons, the measurements and what was rejected.

A life-size porcelain mannequin that broke once and was mended with gold. He is the piano turned inside out: ivory outside, black lacquer where he bends, brass at the joints. From across the room he is calm and pale. Up close he has been carved by hand, broken and worn.

| Part | How it looks | Status |
| --- | --- | --- |
| Figure | 1.75 m, slim, male, no face, hair or clothes. No nose, collarbones or muscles. | Settled |
| Porcelain | Rigid shells 6.5 mm thick with a soft lip. One warm glossy ivory, with no painted shading. | Built |
| Carving | Long knife cuts along the body, good but crude craftsmanship. Only in the normal map. | Owner likes it |
| Head | The calmest part: a few broad, faint planes and one small mend at the right temple. | Approved |
| Black | A glossy core that shows as even bands at every joint. | Built |
| Brass | A flat bevelled pin at the hips, ringed discs at the knees and elbows. | Built |
| Gold | Clean 3 mm lines that cross whole pieces, ragged here and there, rubbed to black in three spots. | **Locked in** |
| Hands | Almost all porcelain, five separate fingers with nails, thin seams. | Built |

- **Quiet where people look for a face.** The head, hands and feet stay calm. The gold and the carving belong to the torso and limbs.
- **Style over realism, sometimes.** Learn how the real craft works, then bend it when that looks better. The ragged gold is the example.
- **Neutral.** He has to fit every Scene, so no flowers, theme or period. Light and mood come from the Scene.
- **Not him.** Voxels, painterly strokes, facets like a gem, cake-icing gold, a coin for a pin, a headband, veins.

The owner plans to delete the ADRs and rework the docs and skills once he is finished. Until then, everything about him goes in this file.

## Topology

Hard rule from the owner, and it applies to drafts too: he is always a clean cage of quads, and never voxels. The full rule is in the [`sonata-blender` skill](../../.agents/skills/sonata-blender/SKILL.md). With every joint built he has 70 pieces and 10,053 faces, with 572 in the largest, the chest. The generator stops if a piece is over 600 faces, has anything but quads or carries a remesh.

## Ivory over ebony

The owner chose to try this after the hip caved in when he sat, because its mesh bent like skin. It departs from the sheet, which is all white with barely visible seams, and everything since is built on it.

- **Idea.** He is the piano turned inside out: ivory porcelain outside, the piano's black lacquer where he bends, and brass at the joints. At first glance he is calm and white. The black and brass show when he moves or up close.
- **Joints.** Rigid shells that never meet, over a black core that does the turning. Nothing bends like skin and nothing clips. The hands stay almost all porcelain.
  - Hip: the pelvis is cut in a high V. The top of the thigh is round about the hip's axis and slightly proud of the pelvis, so it turns past it. The owner leans towards the version where the porcelain stops under the buttock and bares a black ball when he sits. The risk is that the ball disappears against the black bench.
  - Knee: a black hinge with a separate porcelain kneecap.
  - Elbow: the forearm is a wider cuff around a black hinge, with a teardrop opening inside the bend. The best place to show black.
  - Shoulder: a black ball set into the chest, with the upper arm as a cap over it.
  - Waist: a black band under the ribs. The largest area of black, so it could make him elegant or cut him in half.
  - Neck: a black collar where it enters the chest, and a black cup under the skull.
  - Wrist and ankle: a thin black ring.
  - Brass: large discs at the elbows and knees, small pins at the hips. Each is built with its joint, because it sets the hinge's width, needs a seat in the shell and shows in the outline.
- **Edges.** Every shell shows its thickness and a soft lip that catches the light. Hairline seams look drawn on.
- **Finish.** Warm glossy ivory. The current porcelain reads as matte clay in Winter, tan by the lantern and flat blue on the moonlit side. Planes that catch the light go in the normal map, never in the mesh.
- **Gold cracks.** A few, which may warm up as he plays. The first attempt was rejected because it looked like cake icing: raised, wobbly tubes that stopped in the middle of nowhere. Start again from photographs of real kintsugi. The cracks are thin, stand only just over the glaze, turn sharp corners, meet each other and run from edge to edge, so the piece reads as shards put back together. They are baked.
- **No flowers.** The owner ruled out the painted flowers: they force a theme on a neutral character who has to fit every Scene.
- **Legs and seat.** The owner prefers a closer seat and shorter legs to the first clay: 1.75 m tall, thighs that keep their 42 cm when he sits, 40 cm shins, the seat 0.294 m behind the keys, the left knee 5 cm and the right 7 cm under the piano.
- **Later.** Faint light from inside the joints that builds with the playing. Judge it with the motion options.
- **References.** The owner's picture of him finished is `assets/character/pianist/references/beautified-target.png`. For how the joints are built, Riot and Fortiche's Glorious Evolved from Arcane, in `references/arcane/`. The grey sculpts are the most useful. Leave them their filigree, holes, extra eyes, collar, heels and gold patches. His blank face and calm surfaces stay. Both are ignored by Git.

### The voxel trial, rejected

The first attempt at the joints ran every shell through a voxel grid. He went from 5,154 clean quads to about 960,000 porcelain faces and 245,000 black ones, even on the head, and the owner wasn't told. It is deleted and `Pianist.blend` is back to the clean base. The joint shapes themselves cleared each other when he sat. The elbows and kneecaps still overlapped when he stood straight. `assets/character/pianist/trials/joint-shapes.py` keeps those shapes as measurements for the clean loops to follow, and `trials/Pianist-before-joints.blend` is a copy of the base.

### Phases

One at a time, built in the main chat. The owner stopped the subagents: the hips took one of them 50 minutes and the brass came out as a flat coin, because it was built from the word "pin" instead of the picture. Each phase ends with a report that shows him idle and seated beside the owner's picture. Pictures and `tools.py` are in `assets/character/pianist/phases/`.

The owner has seen the hips and knees and wants to move on: get every joint working, then adjust once the whole design can be judged. Phases no longer wait for approval one by one.

1. Rollback, topology rule and notes. Done.
2. The clean base with the shorter legs and closer seat, in the live file, idle at frame 1 and seated at frame 40. Built, not yet approved.
3. Hips, with their brass, the squarer chin and a seam at the little finger's middle joint. Built, not yet approved.
4. Knees, with their brass. Built, not yet approved.
5. Elbows, with their brass. Built, not yet approved.
6. Shoulders, waist and neck. Built, not yet approved.
7. Wrists and ankles. Built, not yet approved.
8. Brass finish. Built, not yet approved.
9. Glaze and carving. Built. The owner likes the carving, and the head was redone calmer on 22 December.
10. Gold cracks. Locked in by the owner on 22 December, except the head's, which was redone after that.
11. Winter. Built, not yet approved.
12. Playing. Both hands follow the notes. The owner called it fine for now on 22 December, after the wrist was calmed. The right foot works the sustain pedal. See [what playing settled](#what-playing-settled).
13. The other two Scenes, After Hours and Infinite Horizon. Done. See [what the Scenes settled](#what-the-scenes-settled).
14. The owner approved the whole design on 22 December, the calmer head included, and asked for the pedal, both Scenes, the optimization pass and the full swap in one go. The optional ideas come after. All done the same day. See [what the optimization settled](#what-the-optimization-settled).

#### How to build a joint

1. Enlarge that joint in `beautified-target.png`, from the side and from behind, and measure it: sizes as parts of the limb's depth, how wide the black band is, what overlaps what. `beautified-brass.png` has the brass enlarged. The picture decides, not the words in this file.
2. Save the .blend, then change the generator and rebuild only the pieces that change: `build("Thigh", "HipPin")` takes seconds, a whole `build()` over a minute.
3. Shoot it with `tools.py` from the same angle and at the same size as the picture. His right side is `az=270` and the view from behind is about `az=228`. Put them side by side and fix what differs before showing the owner.
4. Run `touching()` at frames 1, 14, 27 and 40. Then do one whole `build()`, which also checks the topology, and save at frame 1.
5. Update this file before starting the next joint.

#### Which reference decides what

The owner pointed out that the pictures are AI images, so what they show in one pose may be impossible in another. The owner's picture decides the style, proportions, brass and how much black shows. The Arcane sculpts show how pieces fit together. The model has the last word: a shape that breaks standing or halfway changes, and the owner hears where it leaves the picture. When two good options conflict, seated wins, because players see him seated.

#### What the hips settled

- **Two arcs around one axis.** Seen from the side, the porcelain on both sides of a joint ends in circles around the axis it turns on: the thigh at about 72 mm and the pelvis at about 88 mm. The black band between them then stays even in every pose, and nothing touches. The first version let the thigh climb to 97 mm, so it stuck out behind the pelvis when he sat.
- **Round ends.** The end of the thigh curves in over the black ball like the tip of a thumb. As a straight tube it looked cut open. The picture's side view also takes the pelvis lower behind the thigh. That was left out: its view from behind contradicts it, and it would hang behind him when he stands.
- **Layers.** `Cage.shell()` gives a piece its 6.5 mm thickness and soft lip, `hip_socket_cage` is the black hollow and `hip_core_cage` the black ball that turns in it. Rigid pieces hang from one bone.
- **Brass.** `brass_cage()` turns a profile around an axis that is square to the surface, and `Cage.seat()` opens the porcelain for it with a raised lip and a 0.8 mm dark gap. The surface stays as it is: a flat spot under the brass showed as a pucker.
- **Hip brass.** The owner chose the pin in the picture: a flat face with a bevel around it on a short upright wall. It is 27 mm across, 0.18 of the thigh's depth, with a face 0.78 as wide, and it stands 6 mm proud. The long highlight in the view from behind runs along the bevel. A full dome was a misreading of it. A small sibling of the knee's disc, still in the generator as `DISC`, wasn't chosen here.
- **Knee and elbow brass, measured from the picture.** A thick domed disc with a bright raised ring, a dark recess and a round bead in the middle. The disc is 0.45 of the thigh's depth at the knee, about 67 mm, and 0.37 at the elbow, about 55 mm. As parts of the disc, the ring is 0.48 across, the recess 0.40 and the bead 0.2. There is a thin second step at the outer edge and a thin dark line around it.

#### What the knees settled

- **The kneecap moves on its own.** In the picture it fills the whole space between thigh and shin, and that space closes when the leg straightens. So it is a separate plate on its own `kneecap` bone, slightly proud of the leg, and turns 0.47 of the bend. It slides over both edges as he stands up. The app's leg IK has to turn that bone too.
- **Shape.** A shield 4 mm thick with a rounded top and a low point, along the brass at the sides. Radius 63.5 mm from the hinge, 90 mm wide. The front of the thigh tapers by 9 mm to pass under it, and the top of the shin swells to a 57 mm radius to meet it.
- **Edges.** The thigh is cut in a 55 mm arc around the hinge. The shin hugs the brass in front and dips behind, or the thigh would hit it.
- **Black.** The thigh carries the hinge, the shin has its own core and the inside of the kneecap is lined. A ridge in the hinge hides the far disc. A thicker hinge pokes through the shin.
- **Brass.** Discs 67 mm across on both sides. `DISC` is a low cone with a raised ring, a hollow and a bead.
- **Still different from the picture.** More black shows between the thigh and the kneecap, and the back of the knee is open and black when he stands. Both are the room the bend needs.

#### What the other joints settled

Built in one go. No porcelain touches porcelain at frames 1, 14, 27 and 40. Pictures are in `phases/05/`. Only the forearm, palm and thumb still bend like skin: the forearm twists along its length to turn the hand over.

- **Elbow.** The knee's construction, with the plate behind. `elbowcap` is a bone of its own that turns half the bend, and the app's arm IK has to turn it too. The discs are 52 mm across, measured as 0.73 of the arm's depth just above them. The upper arm runs over the disc in an arc of 30 mm and lowest behind, the forearm starts 38 mm below the hinge in front. That opening is what a bend of 77 to 90° needs, so the inside of the elbow is black when he stands. The arm is centred on its hinge there, since the sheet's arm steps sideways at the elbow.
- **Shoulder.** The chest ends in an arch of 62 to 66 mm around the shoulder's axis and the arm in a round end of 53 mm around the same axis. The black ring between them stays even as the arm swings. The inside of the arm is flat at 143.5 mm from the middle to clear the ribs.
- **Waist.** The abdomen and pelvis are one piece, as in the picture. The band is 14 mm in front, 9 at the sides and 5 behind when he stands. The chest tilts 20° when he sits, so the band opens to about 26 mm behind and the chest slides over the abdomen in front.
- **Neck.** A porcelain sleeve that starts 10 mm above the collar and ends 20 mm below the jaw. The black inside is one piece from the chest to the skull. The jaw is unchanged. The picture's small brass dot at the back of the neck is left out for now.
- **Wrist and ankle.** Black rings of 6.5 and 8.5 mm, and 12.5 in front of the ankle, because the right foot tips 12° on the pedal.
- **To check when the map is redone.** The last bake warned that one of its 170 islands didn't unwrap.

#### What the finish settled

Pictures are in `phases/08/`, and with the long planes in `phases/09/`. `photo()` in `tools.py` renders him in a scene of its own with the light of the owner's picture. While tuning, bake again on the pieces that are there: `phases/rebake.py` takes about 25 s and a whole `build()` 80 s.

- **Ivory.** Linear (.81, .725, .61) with a roughness of .2. (.83, .75, .635) looked bleached and (.79, .69, .55) turned khaki in warm light.
- **Planes.** See [the carving](#the-carving). Two earlier layouts are rejected: even polygons that tiled across the limb, and long strips with ragged ends that looked painted with a brush.
- **Brass.** Linear (.66, .42, .16), roughness .24. No map: the profile's own ring, hollow and bead make the shading.
- **Gold.** See [the gold](#the-gold). Linear (.88, .5, .13), roughness .36 and only .7 metal, because fully metallic gold mirrored the dark room and went brown.
- **Where he broke.** `CRACKS` in the generator. A Y across the back, one down the left of the chest in front, one down the lower back to the left hip with a branch around the right side, a small fork at the right temple, the right thigh from the hip's pin to the knee, the top of the left knee, the right upper arm, both forearms and both shins. The hands, neck, feet and face stay whole. Small closed chips looked like petals, so breaks run on around the limb. A branch to both hips drew underwear.

Shape every joint in the idle pose, then check it seated with the bones. Work in the owner's live Blender window so they can watch. This is experimenting: try things and keep what looks good, without making rules about what a material means. When the owner is discussing, discuss, and start work only when asked.

#### The carving

The owner calls this one of the most important parts of the character. They saw four ways to make it (`phases/09/carving-demo.html`), couldn't tell a baked carving from a real one, and left the choice to us: make it work and look good, without innovating or planning for the engine that will replace three.js. Built, not yet approved.

- **What it is.** Each piece was carved to its shape and never sanded. Long cuts run lengthwise along the natural shape of the body, with some smaller shavings. Good but crude craftsmanship that looks beautiful. The picture guides it and isn't copied one to one. Maeta's faceted white porcelain is the closest real thing, in the [resources](../resources/graphics.md).
- **What it isn't.** Painterly. Ragged edges and dark patches like brush strokes are out. They came from noise added to copy the picture's strokes.
- **Colour.** One solid ivory, with the shading left to the light of each Scene.
- **How.** All of it is in the normal map, so the mesh stays as it was and the outline stays round. `Carved` in the generator lays every cut out as a knife stroke: a flat that enters, follows the skin and leaves. The deepest one shows, so the edges fall where two flats meet and a cut that ends comes to a point. No noise anywhere.
- **Settled while tuning.** Seven to ten long cuts go around a limb, each 29 to 56° wide, so no flat leans far from the real surface. Edges rounded by more than about a quarter of a millimetre looked melted. Short, deep shavings looked like round dents, so they are long and shallow. Cuts run together and smudge where a piece rounds over its end, so they fade out there. Hands lose 80% of their roundness and the rest all of it.
- **Only sensible cuts compete.** A cut that faces more than about 33° away from the skin used to win and then get dropped, which left smooth patches with a thin outline. The hips have no shavings, because those became dents where he rounds under. Two tiny puckers remain beside the leg openings.
- **If it needs more.** Cut the long flats into the mesh, which carves the outline and the rims too. The chest's front corner in the picture is the clearest case.

#### The head

The owner said the head had too many shaving lines, which looked like veins, and that its gold looked like a headband. They asked for a quieter head, like the reference.

- **Planes.** The body's narrow cuts wander over a round skull, and their ridges looked like veins. `KNIFE["head"]` has six or seven cuts, no shavings, 40% of the depth and edges rounded about six times as much.
- **Gold.** It ran over the crown and down both sides. Now one break leaves the black at the back of the jaw and forks at the right temple, as in the owner's picture. The left side, crown and face are whole. Both arms of the fork thin out to a hairline, which is how a crack in a pot stops when it doesn't reach another edge. In `crack`, `rims` is None at such an end.
- **Pictures.** `phases/10/head-before-*` and `head-after-*`, named by the camera's angle.

#### The gold

The owner found the first gold flat, as if painted on, and asked for a seam that glues fragments together. The second had wedges on every turn, and the owner found it too jagged over short distances. The third followed the patterns below and was clean everywhere. The owner then asked for some of the jagged, slashed, decrepit edges back, occasionally, as a choice of style over realism. The fourth has clean lines with a few rough stretches, and the owner locked it in. In `phases/10/` they are `mend-*`, `smooth-*` and `rough-*`.

- **How real breaks and repairs look.** From the sources under "Kintsugi" in [graphics resources](../resources/graphics.md), read and measured on 22 December 2026:
  - Fine, hard porcelain breaks in long, nearly straight runs with a few clear bends. Only coarse clay wobbles. A weak knock makes few cracks, and only a hard one shatters.
  - One crack runs from edge to edge. The next stops where it meets it, often close to square on.
  - Between junctions the gold keeps its width. The cleanest cup stays within 0.8 to 1.4 of its usual width. Our second version ranged from 0.4 to 1.9 and more. The number of turns was about the same, so the width and the wedges were what looked jagged.
  - Gold webs out where cracks meet and widens at a rim. A lost piece is one clean shape, usually at a meeting point. Fills are sanded to the shape of the pot.
  - The line is a smooth, rounded bead. Written sources put it barely over the glaze, but an old tea caddy in *Flickwerk* has it standing clearly proud. Both are traditional, and lumps are not. A sunken line is not something anyone aims for.
  - The gold is powder on red or black lacquer. Where it wears off, it breaks into dashes and the lacquer shows.
- **How ours is built.** `crack` draws a smooth line through a few points, `off` makes a second crack stop against it, and `Mend` gives it width and lost pieces: a "corner" where cracks meet, a "chip" at a rim or one sliver along the thigh. The line is 3 mm wide, about three times a tea bowl's, because the even line faded from view at 2.5. The two sides lean 1 to 2.5° apart. Three rubbed spots show black lacquer, on his right thigh, upper arm and forearm. Red is more usual under gold, but it could look like blood on ivory.
- **Rough stretches.** `Mend.rough` picks about one stretch per 190 mm of crack, 34 to 60 mm long, and skips the rubbed spots. There the porcelain's edges are chipped unevenly and worn down, and one long, flat sliver is gone from each side. One stretch per 125 mm with three shorter slivers was too many, and slivers that met made fishtails and thorns.
- **Two maps.** The normals, and one with the distance to the gold in red and the rubbed spots in green. `glaze` in `src/graphics/pianist.ts` draws both. The second map is stored lossless, because ordinary WebP mixes red with green and frayed the gold. It costs 4 KB more. Past the edge of a chart the distance has to keep changing at the same pace, or a line that crosses over gets a notch. The broken pieces on his right have their own place on the map.
- **Settled while tuning.** Slopes sharper than a pixel of the map, which is 0.9 mm, turned the line into a rope, so they are softened over one. A round lost piece in the middle of a line looked like a set gemstone. Evenly spaced wear looked like hazard tape.
- **References to follow.** `references/kintsugi/` in the asset workspace: `caddy.jpg` for the bead and the junctions, `porcelain-lid.jpg` for a break in porcelain, `black-caddy.jpg` for wear, `berlin-seam.jpg` and `shikata-dish.jpg`.
- **It must never look like** the rejected cake icing: wobbly tubes that end in the middle of nowhere.

#### What the Scenes settled

- **Light belongs to the Scene.** He keeps one finish everywhere. Each Scene has its own lights on him, all tuned for porcelain, which returns far more light than the old wood did. Dark thigh tops under the moon are Winter's light and no fault of his.
- **Winter.** The moon picks out the flats from above, the lantern from below. The ebony gaps read as black, and the brass and gold catch the lantern.
- **After Hours at night.** The first try split him into cream and dark brown along a hard line. The cove's light now wraps around him and the room's return is over twice as strong on him.
- **After Hours at dawn.** He was a flat grey cutout, because the room's return reaches him evenly from all sides. It now fades on the side away from the window, and the sun warms him.
- **Infinite Horizon.** The old lights gave him the colour of skin. They are cooler and weaker, so he is ivory with a lilac shade.
- **Brass and gold.** They mirror mostly how bright the surroundings are and only a little of their colour. With the full colour, the red room turned them to copper and the blue sky to grey.
- **First person.** The bench is 10 cm closer than before, so its front showed under the player. The downward look stops at 47° instead of 54°, which keeps it out of view as before.
- **Feet.** 27 cm, 15% of his height and long beside his shortened shins. The owner looked at 25.5 cm with thicker toes and kept them as they are.
- **Pictures.** `phases/11/` for Winter and `phases/13/` for all three. `phases/13/shots.mjs` takes them and `round.sh` puts two rounds together.

#### What the optimization settled

He is 771 KB, down from 3.4 MB, and the old figure was 891 KB. `phases/14/` has the scripts and comparisons.

- **The mesh.** gltfpack stores positions in 16 bits, normals in 10 and weights in 8, and compresses the lot. Beside the exact mesh the difference can't be seen. 80,424 triangles, all kept.
- **The normal map.** Lossy WebP keeps colour at half its resolution, and a normal map is all colour. That made the faint rectangles on his shoulders. Now its x and y are one tall grey picture, 195 KB instead of 274, with less than half the error. AVIF was a little smaller again, but Edge 120 can't read it and the build supports that.
- **One texture.** The app joins the normal's x and y, the distance to the gold and the rubbed spots into one RGBA texture. That halves his share of the GPU's memory, from about 45 to 22 MB, and takes one lookup instead of two.
- **Outsides only.** The brass discs on the knees were inside out, which drawing both sides had hidden. They are fixed in the generator, and only the outside of every piece is drawn.
- **Frame cost.** The same as the old figure's, within what the measurement can tell: at 2560×1440 with 20 keys held, Winter 9.1 to 9.5 ms close by, Infinite Horizon 6.2 to 5.9 and After Hours 19.2 to 19.1, on the owner's machine. Moving him takes 0.14 ms. Measured with `cost.mjs`, which takes turns between the two versions.
- **Clean rebuild.** A headless build from an empty file gives the same pieces, and the same picture on screen. Its map is laid out differently each time, so the files are never equal byte for byte. Compare them with `same.py` and `close.mjs`.
- **Watch the map's direction.** Three.js turns the green of a glTF normal map over through `normalScale`. The joined shader first left that out, and the carving looked plausible but was lit wrong. Always compare with the last approved picture and not only with another new file.

#### What playing settled

`src/graphics/playing.ts` moves him, from the same press times that move the keys. It is option C from [the decisions](#current-decisions): fingertips that touch the keys. There is no recorded animation.

- **The file.** `export` binds him as he sits, not as he stands, because three.js pinches a forearm that turns over a quarter of the way. He is one skinned mesh on 65 bones. `bound` adds a bone in the middle of each fingertip's pad. 
- **Who plays what.** `src/graphics/fingering.ts` plans both hands together, from the notes so far. The owner found the first version wrong in three ways: the hand went to whichever key of a chord registered first, the same chord pressed twice moved it, and each hand owned half the keyboard.
  - Notes within 60 ms of each other, and 100 ms in all, are one chord. Each new note plans the whole chord again from where the hands were before it, so the order they land in doesn't matter.
  - Every way to split the chord between the hands is priced in metres of travel, crossed hands included, and the cheapest wins. A hand that is already there pays nothing to stay, so a repeated chord keeps its fingers.
  - A hand in the middle of something costs more to pull away. That is what sends the left hand over the right for a high note while the melody goes on. It goes home 0.55 s after its last note there.
  - What two hands can't reach is left out, inner notes first. The key still goes down by itself.
- **The fingertip** rides the key's real travel, down and back up. Measured on 26 notes from A0 to C8, it sits within 0.6 mm of the middle of its key and 0.1 mm of its top. The other fingers hover 7 mm over whatever is under them, sharps included.
- **The hand** can only start when the note does. It arrives within 0.1 to 0.2 s and hops up to 28 mm on the way, so on a big jump the key goes down before he gets there. The wrist gives about 3 mm into a note and eases back, less when notes come quickly. The owner rejected a bounce when a key is let go and a wobble on landing as too much. The forearm rolls up to 7° towards the fingers that play. A wide chord squares the hand to the keys. No finger joint turns faster than 14 radians a second, or it snaps.
- **Crossing.** The hand that travels furthest goes over, 90 mm up on the way past and 28 mm on the far side, with its elbow out. His back turns up to 8° at the waist and chest each to bring the shoulder round.
- **The arm and back.** The elbow follows from the wrist and the plate behind it turns half its bend. He leans up to 7° for the outer octaves, or the top C is out of reach, looks towards the hand that played last and sways slightly.
- **The pedal.** His right sole lies on the sustain pedal, which takes a pitch of 22.3°, solved from the piano's own mesh by `on_pedal` in the generator. The foot rocks on its heel, the sole follows the pedal's real travel of about 10 mm (`pedalDrop` in `grand.mjs`), and the knee gives way by 2.4 mm. Measured with `foot.mjs`: the sole stays on the pedal to within a thousandth of a millimetre and the heel never slides. `bound` adds a bone at the heel and one at the sole for this.
- **Not there yet.** The thumb never passes under. The little finger can land up to about a centimetre off the middle of its key on an octave with sharps.
- **Checking it.** In `phases/12/`, run from the repository with the dev server on 5199. `fingering.mjs` prints who plays what and needs no server. `chords.mjs` measures the landings, `smooth.mjs` finds snaps, `wrist.mjs` traces the wrist and `play.mjs` films a phrase. The films of this round are `both-hands-body.mp4` and `both-hands-close.mp4`.

## Open questions

- Follow the open Sheet and move the hands early. The owner's idea, not started. The reader's research already describes a [matcher](../research/sheet-reader-layout.md). A letter Sheet says which notes come next but not when, so he would hover over the next chord as soon as he is free. A wrong guess costs little, because the real note corrects it.

## Study 01 · Porcelain

The target for the clay. The moment to capture is the pause before someone plays for themselves. From across the room, the slight bow of the head should say where his attention is. Up close, the fingertips should already have weight on the keys.

Local sheet at `assets/character/pianist/01-porcelain.png`. The three [piano stills](../research/piano-mannequin.md) informed the written direction. The first supplied the shape of the palm and narrow wrist, the second the smooth taper of the arm and the third the seated silhouette. Leave out the strings and forearm inscription.

- **Seated view** — Judge the posture here. The shoulders hang low, the elbows stay close to the body and the forearms are nearly level. The warm edge along the jaw comes from the piano. Each Scene can light the same pale satin surface differently.
- **Front, side and back** — Judge the silhouette and seam placement here. The blank head has a small chin. The shoulders taper to a compact waist. The lower edge of the chest shell arches **up** at the centre in the drawing, reversing the initial prompt. The wrist, elbow and knee joints show as narrow crescents.
- **Hand detail** — Use the revised close-up for the five separated fingers. Use Sonata's own keys for scale and contact. The keyboard drawing and body proportions are illustrative.

## Hand motion

Use Handcraft for observation only. Build the hands, rig and animation from scratch. The [catalogue](https://github.com/kevintngo/handcraft/blob/main/library/catalog.json) suggests three useful studies. Watch the neighbouring finger in [Tap](https://kevintngo.github.io/handcraft/#Tap), the knuckles during [Press](https://kevintngo.github.io/handcraft/#Press) and the thumb's range in [Oppose](https://kevintngo.github.io/handcraft/#Oppose).

For a first close-up, hold one note while the next finger hovers over its key. Keep the porcelain tip rigid and let the knuckles yield as the fingertip follows the [key's actual travel](../../src/graphics/grand.mjs). The neighbouring finger can move a little without sounding a second note.

Where the ideas for his playing stand:

- **Built.** The forearm rolls towards the finger that plays. The fingers without a key follow their neighbours and dip with the wrist.
- **Waiting.** A heavier wrist on louder notes. Today `engine.ts` gives every press the same velocity.
- **From [Zhu et al.](https://www.cs.ucdavis.edu/~neff/papers/cav1477.pdf)** Pricing each fingering and taking the cheapest is their method too, but they plan one hand at a time and list sharing a melody between two hands as unsolved. Two parts are still worth reading: how the thumb crosses under, and how free fingers prepare for the next notes, once a Sheet can tell us what those are.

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
