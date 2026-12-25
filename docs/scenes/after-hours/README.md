# After Hours: creative direction

**What draws someone here?** The pleasure of playing alone late at night in a room full of music. The records are within reach, the headphones are down, and the only person here is at the piano. The small strip of blue beyond the curtains makes the hour legible. Deep shadows separate the pools of light.

The owner approved the design in December 2026. The [performance pass](https://github.com/MGSimard/sonata-v2/issues/13) is underway. The lighting and model compression changes are in place. Shader compilation and the whole-game review remain open.

The starting reference is [Variant C · The Listening Room](baseline/Variant%20C%20-%20The%20Listening%20Room.png). In its upper-left frame the player sits left of centre. A low ceiling curves over the raised lid. The shaded lamp and leather seat gather around the player on the left. The cove leads the eye along the lacquer to the records on the right. The sheet's plan suggested a footprint and its grey study the massing. Dimensions, the piano's angle, clearances, the player's view, sound and key reactions were all resolved in 3D. The `baseline/` folder holds the reference, the [original phase list](baseline/Workflow.md) and every comparison. Git ignores it, so it exists only on the owner's machine.

## What the owner chose

**The camera stays inside the room.** In third person it comes nearer wherever a wall, the furniture against it or the ceiling is in the way, and zooming out stops at the room. The owner chose this over a cutaway, which frees the camera but loses the closeness once it is outside, and over a bigger room, which would fit Sonata's shared orbit but stop feeling close. Sonata's shared orbit left the room behind the player even at its nearest distance of 3 m, because the curtain wall stands 1.7 m behind the bench.

**The orbit circles the keyboard end.** After Hours uses Sonata's usual 50° lens. The second blockout landed within about 10 px of the keyframe across its 929 px width, against about 50 px with the shared orbit, which always aims 0.8 m into the case. The keyframe itself suggests a 31° lens from 4.5 m away, which would put the camera behind the room's front wall.

- The orbit centre sits 0.94 m up and the opening camera 10 cm farther back than the first fit, so the keys show under the hands with a sliver of the plate. At 0.624 m the case hid the keys.
- Behind the tail, the camera rises over the rim and looks down the strings rather than facing the case from a few centimetres away.

**All the light comes from the lamp, the cove, the shelf strips and the window.** The lamp lights the seat and the plaster behind the player. A thin cove follows the walnut wall. Bounced light is gathered once from what they light, at the strength of a single bounce plus a little more for the dark walnut. The lamp casts shadows from a depth map. The console, frame, tables and banquette shade the cove and the bounced light. Compare [Variant C](baseline/comparisons/03-reference.png) with the [opening](baseline/comparisons/20-lighting-opening.png), the [console](baseline/comparisons/20-lighting-console.png), the [banquette](baseline/comparisons/20-lighting-seat.png) and the [lamp table](baseline/comparisons/20-lighting-lamp.png).

The owner chose to leave the plaster behind the player as the lamp lights it. The lamp is 2.3 m from that wall, so the player reads less dark against it than in Variant C. Brass and bronze reflect only the room and the lamp. From the tail side, the case and lid fall almost black against the dark room. The rug and floor carry soft shadows based on the footprints of the instrument and furniture. The keys and their reflection in the fallboard share the warm palette.

**The piano mirrors the room.** Keep light sources and bright bands invented for a reference image out of the piano shader. After Hours uses the shared lacquer response, a capture of the room and a view of the plate and strings at rest. The lacquer mirrors 4.5% face on in every Scene, like the polyester on a real grand. At 14% the owner found this piano almost a mirror ([#22](https://github.com/MGSimard/sonata-v2/issues/22)). The reflection follows the measured angle of the open lid and the curve of the case. Compare the [earlier highlights](baseline/comparisons/16-lacquer-opening.png) with the [room reflections](baseline/comparisons/17-reflections-opening.png), the [rim](baseline/comparisons/17-reflections-rim.png), [open lid](baseline/comparisons/17-reflections-lid.png) and [view from the bench](baseline/comparisons/17-reflections-bench-up.png). `node tools/blender/after-hours-shoot.mjs lacquer` captures five fixed views and nine orbit angles. Watch the flat cheek beside the keys for diagonal streaks and the area near the hinge for reflections of the rug.

**The foreground stays clear.** The owner rejected the armchair. The [door](door.md) stands in the walnut wall behind the opening camera, with a clear path to the keyboard.

## The room

Each object has its own page with its references, dimensions and rebuild steps.

- **[Curved leather banquette](banquette.md).** The lamp stands at its open end, because in the curve the opening view hid it behind the player. The table stands far enough toward the piano to reveal the cushion and the rolled end. Compare the [opening](baseline/comparisons/04-banquette-opening.png), [across the piano](baseline/comparisons/04-banquette-reverse.png) and [along the seat](baseline/comparisons/04-banquette-across.png).
- **[Lamp and side table](lamp-table.md).** The table gained 4 cm of radius over the stand-in and the shade has a warmer centre and deeper folds. Compare the [pair](baseline/comparisons/05-lamp-table-pair.png), the [opening](baseline/comparisons/05-lamp-table-opening.png) and [across the piano](baseline/comparisons/05-lamp-table-reverse.png).
- **[Headphones and record sleeve](headphones.md)** rest beside the lamp. The owner spotted an odd angle where the band joined the rails. Compare the [first joint](baseline/comparisons/06-headphones-before.png) with the [aligned joint](baseline/comparisons/06-headphones-aligned.png), and the [table top](baseline/comparisons/06-headphones-top.png).
- **[Record wall](record-wall.md).** A walnut book grid takes the corner's curve. The glass bay and the open record shelves stand on the straight wall beside it, over a continuous counter with a light strip under each shelf. The walnut itself forms the opening and the top turns down into the right jamb; the owner spotted the first straight unit standing proud of the wall. See [the wall layout](#the-wall-layout) for how it was chosen and the [built version](baseline/comparisons/31-library-run.png).
- **[Furnished entrance](decor.md).** A stepped baseboard, slim cornice and plain walnut behind Whistler's *Nocturne*. A small tea table sits at the far end of the banquette. The orbit accounts for both tables. Compare the [opening](baseline/comparisons/19-furnished-app.png), the [view towards the door from the bench](baseline/comparisons/19-furnished-bench.webp) and the [tea table](baseline/comparisons/19-furnished-tea.webp).
- **[Window and velvet curtains](window.md).** The blue in Variant C is the view outside. The recessed window behind the bench has a walnut lining and two velvet curtains. The glass reflects the room and shows a dark canopy against the night sky. The owner found the first folds too triangular; compare [the pointed hems](baseline/comparisons/12-folds-before.png) with the [rounded folds](baseline/comparisons/12-folds-seam.png). Look [through the glass](baseline/comparisons/11-window-pane.png) and at the [opening](baseline/comparisons/12-folds-opening.png).
- **[Wool rug](rug.md).** It leaves walnut floor between the tail and the shelves. Compare the [opening](baseline/comparisons/13-rug-opening.png), the border [beside the bench](baseline/comparisons/13-rug-bench.png) and [from the door](baseline/comparisons/13-rug-entry.png).
- **[Walnut slats and plaster](nook.md).** The wall behind the banquette curves from the velvet into warm plaster. Check the [slats](baseline/comparisons/14-nook-slats.png) and the [light above the seat](baseline/comparisons/14-nook-seat.png).
- **[Walnut floor and ceiling](timber.md).** They run from the curtains toward the records. Check the [sheen by the rug](baseline/comparisons/15-timber-floor.png) and the [light at the cove](baseline/comparisons/15-timber-cove.png).

### The wall layout

The owner compared the wall as it stood, with curved glass doors round the corner, a 32 cm divider and open shelves behind the tail, against three blockouts in the live room: [opening](baseline/comparisons/27-wall-compare-opening.png), [over the lid](baseline/comparisons/27-wall-compare-bench-up.png) and [across the piano](baseline/comparisons/27-wall-compare-across.png).

- A · records low in a knee-high recess, the walnut above dark.
- B · open cubbies from floor to ceiling with three small downlights.
- C · flush walnut doors around one lit alcove.

The owner kept the existing units and wanted B's grid, but saw that a grid beside the rounded corner of the sleeve shelf would sit awkwardly. Moving the glass bay and shelves right and putting the grid in the corner lets the curve end the run instead of sitting between two rectangles. The owner asked for [books rather than record sleeves](baseline/comparisons/29-wall-books-compare.png) in the grid, then for the [right spread, occupancy and gaps](baseline/comparisons/30-wall-spread-compare.png).

- The units moved 3.11 m along the wall, so the glass doors are flat instead of curved.
- Plain walnut margins of 0.41 m at both ends. Matching 0.32 m piers stand between the grid and the glass and between the glass and the shelves.
- The grid shares the counter, both shelf lines and the head of the glass bay and open shelves. Below the counter, two rows suit books.
- Fuller and emptier cubbies alternate. A partly filled cubby leaves a gap at one side, with the last books leaning into it and sometimes a pile lying flat. Two cubbies have a small downlight and the cove lights the rest.
- The turntable stands about 3 m along the shelved wall, beside the opening camera and out of the opening view. The glass bay with its vessels and tape deck shows right of the lid.

## Note visuals

The owner asked for notes closer to Rousseau's piano videos. Compare the frames the owner chose, from the [white](baseline/comparisons/26-rousseau-white.png), [gold bands](baseline/comparisons/26-rousseau-gold-bands.png), [blue glass](baseline/comparisons/26-rousseau-glass.png), [moon](baseline/comparisons/26-rousseau-moon.png) and [amber](baseline/comparisons/26-rousseau-amber.png) videos, with the result at [night](baseline/comparisons/26-compare-night.png) and [sunrise](baseline/comparisons/26-compare-dawn.png).

- **Shape.** Each Stem is a solid rounded bar no wider than its key, with a bright rim and a halo. It is fixed in the room and traced per pixel, so it keeps its shape from any view.
- **Where it starts.** The foot sits at the far end of the key, 4 cm in front of the red felt, clear of the lip above the keys.
- **Timing.** It rises at 22 cm a second. While the key is down the foot stays on it, so the length shows how long the key was held. A tap still leaves a short block. Lifting the finger frees the whole bar, even with the pedal down. It climbs unchanged and breaks up from the top between 0.95 m and 1.45 m above the keys.
- **Strike.** A white-hot flare with a short glint along the keys marks where the note leaves the key, strongest at the strike. Sparks fly off as the key lands, then rise from the held key in a curling wisp.
- **The key.** The pressed key lights up from its far end and keeps the glow to itself, with little spread to its neighbours, because a pressed key sits lower than them. Compare [at night](baseline/comparisons/27-keys-night.png) and [at sunrise](baseline/comparisons/27-keys-dawn.png).
- **Colour.** Silver blue at night, gold during awakening. Both are solid. Transpose's music note on the Overlay piano changes with them.

## Awakening

After 30 seconds of playing, the window and held notes warm together over 10 seconds. The rain on the pane clears and the [weather](sound.md#weather-at-the-window) fades, including any thunder already rolling. The lamp, cove and shelf lights dim and go out. Once dawn has arrived, 4.5 seconds of quiet brings night back. If the music continues, the return starts 65 seconds after the first light. It takes 12 seconds, with a 45-second cooldown.

Watch the [full transition](baseline/comparisons/24-awakening.mp4) with the weather isolated and raised 29 dB. Compare the opening at [night](baseline/comparisons/24-night.png), [halfway](baseline/comparisons/24-mid.png) and [sunrise](baseline/comparisons/24-day.png). From [the bench](baseline/comparisons/24-bench.png), the treble keys catch the sun. Look [toward the window](baseline/comparisons/24-window.png) to see the exposure settle, then [across the room](baseline/comparisons/24-side.png) for the dust and the shadow of the piano.

The curtain folds, furniture and instrument at rest shape the sunlight and the dust visible in it. The moving player casts a shadow too, drawn each frame into its own map from the sun's direction ([#17](https://github.com/MGSimard/sonata-v2/issues/17)). The beam is aimed past the player's right side at the treble keys, so the shadow mostly cuts the haze and the sunlit rug around the legs. Compare the [opening](baseline/comparisons/32-player-shadow-opening.png), its [detail](baseline/comparisons/32-player-shadow-opening-detail.png), the [view over the keys](baseline/comparisons/32-player-shadow-keys.png) and the [rim](baseline/comparisons/32-player-shadow-rim.png), each without the shadow above and with it below. While the player is shown at dawn, the room is redrawn every frame instead of reusing the cached image. The room has separate captures for bounced light and reflections at night and sunrise.

## Sound

The piano plays through a [simulated room](sound.md) with short echoes off the walnut and plaster, the lid turning the treble toward the door wall, and about half a second of ringing. The owner chose the realistic balance. Faint rain, occasional drops on the glass and soft distant thunder play outside the [window](sound.md#weather-at-the-window).

## Superseded ideas

- **The previous build** was discarded. The rebuild started from Sonata's current instrument, player and shared systems and left the old room, assets, code, camera settings and decisions behind.
- **The armchair** in the foreground. Variant C shows too little of it to infer a design. The owner kept the foreground clear.
- **Curved glass doors round the corner**, and the three wall blockouts above. The owner combined the existing units with B's grid instead.
- **Record sleeves in the grid.** The owner asked for books.
- **Note bars that turned to face the camera**, and any lean that depended on where the camera looked. The owner also kept the width within the keys, and tried faint vertical bands at sunrise, after the gold video, then removed them. Smoke wisps and denser sparks were not adopted.
- **Lightning** in the sky or the room. The storm stays audio-only.
- **Dense synthetic patter** sounded like a tarp overhead. The bungalow recording included roof noise, so it no longer sets the sound of the drops.

## What the build taught us

- **Fit the reference's camera before building.** Fitting the keyframe's camera to a few measured landmarks predicted both the framing gap with the shared orbit and its fix. The [production guide](../guides/production.md) now asks for this, and for checking the orbit's nearest distance against the walls indoors.
- **Choose a layout in the live room before modelling it.** Three throwaway wall blockouts behind a runtime picker, shot from the same fixed views, settled the wall in a few rounds. The owner chose by combining two of them. See [When comparison is slow](../guides/production.md#when-comparison-is-slow).
- **Weigh a shader change against compile time too.** Every room finish compiles the shared lighting again, about 33 programs in all, so 90 ms added to one program cost over a second on a first visit. A furniture cull that saved 1.3 ms, only while orbiting at night, was removed for this reason. Skipping the electric light at dawn cut that frame from 17 ms to 6 ms for almost no compile time.
- **Number comparisons by round.** Each round's images share a prefix in `baseline/comparisons/`, such as `27-` for the first wall blockouts. Check for prefixes another session has just taken.
