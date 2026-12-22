# Winter Clearing: creative direction

The owner's direction for the second Scene, and what was chosen along the way. Working title.

- **Chosen:** a forest clearing in falling snow, at night. It is the snow Scene the owner asked for from the start, and the opposite of Infinite Horizon: cold, enclosed and quiet where Horizon is warm, open and bright.
- **Nothing is approved yet.** Everything below is a starting point for the first concepts.

## What the owner chose

- **Follow the concept sheet,** `05-concept-sheet.png`. Where an earlier choice disagrees with it, the sheet wins: this replaced the frozen creek and the teal-only aurora. The moon and a true aurora came back later, below.
- **A round clearing** ringed by narrow, snow-laden spruces, with the piano at its heart. Snow-capped rocks and mounds gather toward the trees.
- **One hand lantern is the only warm light.** An old oil lantern stands on the ice by the piano's right front caster. Once seated, the player leaned over and set it there with their right arm, clear of their feet. It stood on the piano's music shelf until that was removed to show the strings. On the ice it lights the player and the piano from below, and leaves the keys and the strings to the moon and the aurora. It replaced the sheet's ring of lanterns and the piano's own golden glow, which hid the moonlight and the aurora on the snow. Roman Zavada's concerts under the aurora near Yellowknife are the reference.
- **The opening view is the sheet's keyframe:** low, the piano side-on with the player on the left, and the sky filling most of the picture.
- **Its palette:** `#0e1724` `#1c2b41` `#384766` `#7d7f9d` for the night, `#f3ccab` and `#da8445` for the warm light.
- **A moon first, then the aurora.** Slight moonlight until the awakening, when the moon dims and makes way for the aurora. It hangs low in the valley's gap, behind the piano.
- **A valley.** The forest is low behind the piano and climbs to the sides, so the opening view looks down it, as in the keyframe. A frozen stream winds from the ice up into the gap.
- **An aurora as close as possible to a real one,** in its look, path and colour. Its bands run along the valley at their true height, so perspective gathers them into the gap. Green, faint red high above, pink along the lower edge where it is most active. Gold stays with the lantern.
- **The music moves through the sheet's four states:** calm, build, peak and resolution.
- **The large moment follows the sheet's sequence:** snowfall, hush, the aurora opens, full resonance. The band that winds from the gap to overhead takes the place of the sheet's golden ribbon.
- **A hush, not a burst.** Horizon's night arrives fast, as a front with a ragged glowing edge. Here the world goes still and quiet first, and the falling snow stops in mid-air. The aurora is the exhale.
- **What sets it off** is in `src/graphics/winter-music.ts`. After about 30 seconds of playing, the next strong moment (a chord, or a quick run) starts the hush, or it starts by itself 8 seconds later. The aurora opens 7.5 seconds after that, stays 35 to 170 seconds, and leaves when the music stops.
- **Its light never flickers.** Notes brighten the aurora in waves at least 1.2 seconds apart, so fast playing swells one wave instead of starting many.
- **The spruces are the Blender family,** eight varieties shown as meshes near the piano and as pictures further out. They replaced the trees built in code.

## The references

Four concepts from the owner, in `assets/winter-clearing/`.

- **`01-golden-ribbon.png`, the strongest.** A clearing ringed by snow-laden pines, with layered snowy hills behind. Teal aurora curtains hang down the sky, and a golden ribbon spirals up from the piano into them. The piano glows gold from within and lights the snow around it. Small lanterns on posts stand in a loose ring. Golden flakes and sparks drift everywhere, and a patch of meltwater in front of the piano reflects the gold.
- **`02-pianist-moon.png`.** The Pianist at the grand. A full moon, an aurora in green, teal and violet, and a stream of blue-white sparks rising from the piano like a galaxy. A lantern hangs from an old tree in the foreground, more lanterns sit on the snow around the piano, and gold light glows on the strings. A frozen pond in front reflects the lanterns.
- **`03-ice-ring.png`.** A glacier landscape and a glowing ring of ice under the piano. Its floating note glyphs and ice crystals do not belong: the owner rejected crystals for Horizon, and glyphs are the generic version of the idea.
- **`04-violet-crescent.png`.** A lavender snowfield, with a great crescent of light sweeping around the piano and another ribbon arcing in from the side.

What they share:

- **Warm against cold.** The gold of the piano and lanterns against a blue night.
- **The aurora** is in every one.
- **A ribbon of light** leaving the piano for the sky.
- **Lanterns around the piano**, not one.
- **A small patch of ice or water in front**, reflecting the warm light. It is a pond, not Horizon's endless mirror.

## The concept sheet

`05-concept-sheet.png` gathers the Scene on one page, and is now what the Scene follows.

What to take from it:

- **Its keyframe is `01-golden-ribbon.png`**, which confirms the foundation.
- **The music has four states:** calm (snowfall, no aurora), build (gold motes rising around the piano), peak (aurora) and resolution (the aurora gone and a faint glow low on the horizon).
- **The large moment has four steps:** snowfall, hush, the aurora opens, full resonance. A ribbon spirals up from the piano into the aurora. This is the hush the owner chose.
- **Camera shots worth keeping in mind:** low angle, medium, wide and overhead.
- **Details:** a classic lantern with a domed cap, snow-laden spruce boughs, gold streaks of light on wet ice, snow-capped rocks, bare twigs holding snow, and soft out-of-focus flakes.
- **Props:** the piano, a lantern, snow-capped rocks, a bare shrub, and a narrow spruce under heavy snow.
- **Palette**, sampled from its swatches: `#0e1724` `#1c2b41` `#384766` `#7d7f9d` for the night, then `#f3ccab` and `#da8445` for the warm light. Darker and more muted than the first blockout.
- **Layers, back to front:** sky and aurora, tree line, snow particles, ground and ice, light bloom.

The owner then chose to follow it over the creek, the moon and the teal-only aurora.

## Starting point

- **The place.** A round clearing ringed by tall spruces, with steep forested hills behind.
- **Light.** A dark navy night lit warm only by the hand lantern. Snowflakes turn gold only where they pass through that light.
- **The notes.** Snowflakes near the piano catch the light and hang in the air while the key is held, so a Stem's length still shows the hold. Frost spreads where a note settles.
- **The large moment.** The awakening above. It is rare and the build-up stays invisible. The snow stopping and rising may still belong in it.
- **Ambient audio.** The hush of snow, which absorbs sound, with distant creaking pines and an occasional clump falling from a branch. The same restraint as Horizon: no howling wind.

## Carried over from Infinite Horizon

- Music brings the environment to life. Small notes are small events, and the large phenomena are rare.
- A painted cube sky for the distance. What is near is built in code, except the spruces, which come from Blender.
- The glare pass for the lantern and the aurora, and the lesson about bright skies: cover part of the sky with colour first, and keep white for small hot points.
- Tiny sharp points that share a path read better than soft round blobs.
- Background sound stays unpitched or takes its pitches from what is being played, and never masks a soft note.

## Choosing the Scene

Players choose a Scene beside the Sonata logo during play, and the app remembers their choice locally.
