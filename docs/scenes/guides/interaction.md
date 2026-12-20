# Decide how the music changes the place

**How does music behave here?** Imagine the interaction before choosing a technique. Let the music do something impossible if it belongs in this place. A held chord might keep rain suspended over a courtyard. On release, the drops could strike the roof together. The piano itself could stay perfectly still.

Follow the idea across a phrase. Where does a change originate, what does it touch and what remains when the playing stops? Choose the events that matter. Horizon connects silk to blossom, runs to ribbons and a ribbon to the roots. Winter lets many notes share one slow wave of light. A quiet Scene can stay steady.

## Optional keypress reactions

In Horizon, a thread of silk flies from the strings. Another Scene might let light travel through nearby grass or leave the view still. Describe where the response starts, what changes while the key is held and how it fades. If you use a [Stem](../../../GLOSSARY.md#visuals), its length follows the physical hold even with the pedal down. Decide how overlapping notes share space so a fast passage leaves the keys readable.

## Sustained playing

If the Scene changes after sustained playing, decide where the player's attention should go. An awakening and a focus mode serve different purposes at this point in a performance.

| Direction | What the player experiences | Example |
| --- | --- | --- |
| Awakening | A brief cue lets me anticipate a rare burst. I can see what set it off and where it travels. | In [Infinite Horizon](../../../src/graphics/conductor.ts), a ribbon dives to the roots, the tree ignites and night spreads across the water. |
| Focus mode | Distractions fall away. The place follows my phrasing while I keep my attention on the piano. | In [Winter Clearing](../../../src/graphics/winter-music.ts), moonlight dims, snow hangs still and nearby notes swell the same wave of aurora. |

Describe the timing in musical terms before choosing durations.

- How much active playing counts as a passage? How long can the player pause between phrases? Waiting on the opening screen should never trigger the change.
- What cues the transition once enough music has passed? If it waits for a chord or run, how does a quiet melody get there too?
- What tells the player something is about to happen? Keep the accumulated time invisible. Let the place give the cue.
- What happens if the player stops during the cue, keeps playing through the peak or starts another phrase as it fades? Define the return and the rest before it can happen again.

Horizon and Winter both use a 30-second passage threshold and a 45-second cooldown. Other Scenes can use different timings. Playing during the cooldown can still count toward the next passage. A player should be able to finish a phrase without feeling rushed to keep an effect alive.

For a rare transition, a temporary replay control can put the owner a few seconds before the cue. Use the same musical response path as normal play. Show enough of the lead-in to judge anticipation, then let the passage end so the return is audible and visible.
