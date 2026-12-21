# After Hours · Sound

## The room around the piano · chosen

The owner chose the most accurate room: what a player at the bench would hear in a room like this. `src/audio/room.ts` builds it from the room's plan and the [acoustics research](../../research/after-hours-acoustics.md). The piano recordings were made about 12 cm above the strings, with almost no room in them, so the room is added rather than doubling one already there.

- The floor's echo arrives 3 ms after each note, then the walls'. The open lid takes most of the treble that would come straight down from the ceiling. It sends that sound to the door wall on the player's right, which returns it a moment later.
- The room rings for about 0.55 s in the bass and 0.45 s in the treble. That matches furnished living rooms, which ring for about half a second or less, a little shorter as the pitch rises.
- At the bench the room is about 4 dB louder than the piano's own sound, as the research finds for a player sitting beyond the critical distance. The piano and the room are lowered together, so After Hours is no louder than a dry Scene.
- The room shapes the piano itself, so it stays on when the ambience switch is off. It turns off in the other Scenes.

## What was tried

The first version rang for 0.70 s in the bass and 0.38 s in the treble, without the lid. The research showed that walnut panelling absorbs bass, not treble, and that the walnut and plaster reflect treble well. Fixing both made the room shorter in the bass and brighter. A temporary panel compared Dry, early echoes only, the room and the first version at matched loudness. The owner chose the realistic balance without picking by ear, and the panel was removed.

The records are an estimate: no measured absorption data turned up for LPs on shelves. The strength of the lid's effect is also an estimate. Below about 140 Hz a real room this size makes some bass notes ring more than others. The model leaves that out.

## Weather at the window

During awakening, the rain loop, drops, thunder and their feed into the room fade together as the pane clears. New rumbles wait until the rain is above 85% and individual drops until it is above 35%. The piano keeps the same room sound throughout.

The owner wants faint rain outside, occasional drops against the glass and soft distant thunder. The storm stays audio-only: the owner turned down lightning flashes in the sky or the room.

**Awaiting listening.** How hard it rains now swells and eases between half and full strength over several minutes, the longest swell about four and a half. The rain's level, how often drops knock and how often thunder rolls follow it together, matching the earlier mix on average. Each rumble comes from a strike 3 to 10 km away, most of them far: farther ones are quieter and lose their crack. Leaving the Scene cancels drops and thunder still waiting to start. Dense synthetic patter sounded like a tarp overhead. The bungalow recording included roof noise, so it no longer sets the sound of the drops.

The current audition uses [five CC0 recordings](../../../public/after-hours/CREDITS.txt). Mjeno recorded the steady rain close to an open window. We took the first 51.5 seconds, equalised it against the hotel and cabin references and overlapped three seconds with an equal-power crossfade. The player loops from 0.5 to 49 seconds inside the padded file. Twelve individual hits from an indoor pane recording and eight distant rumbles play independently. A note lowers the weather and defers new events until 2.5 seconds after the last note. Existing tails continue.

Each stereo channel plays from a different point on the pane. The camera sets listener position and yaw. The direct sound follows the glass and the reflected sound uses the piano room's fixed impulse response. Headphone localisation varies with the listener and browser.

### Offline measurements

The [hotel](https://www.youtube.com/watch?v=mPZkdNFkNps) and [cabin](https://www.youtube.com/watch?v=WUbpXWW1qN4) excerpts run 742 and 735 seconds. They set relative levels only. The recordings provide no calibrated sound pressure at the bench. The other three videos were comparisons. No video audio ships.

- At 48 kHz, the Web Audio render with room reflections gave the nearer ear a 35-sample lead with the window on either side. The right ear was 5.0 dB louder at 4–12 kHz with the window on the right and 4.3 dB quieter with it on the left.
- For rain, exclude thunder from the references and average the rendered power across eight headings without thunder. Using 8192-sample Hann windows with 50% overlap, compare third-octave levels relative to 500 Hz. The largest difference from 63 Hz to 12.5 kHz was +3.1 dB at 63 Hz.
- Count 10 ms peaks in the 1–5 kHz band above twice the median amplitude, separated by at least 50 ms. These are audible transients, not a count of literal drops. The loudest bench transient reached 3.5 times the median against 2.7 in the hotel and 3.3 in the cabin.
- In 594 seconds at the bench, 20 low swells exceeded the median 25–200 Hz power by 6 dB for at least a second, merging gaps under 1.5 seconds. Median rise at 63 Hz was 12.0 dB against 10.3 in the hotel and 12.2 in the cabin. At 1 kHz the change was under 0.2 dB in the render.
