# Sheet notation: showing time without counting it

Studied on 24 December 2026, after every Sheet got one measure per line and `-` for pauses. The measurements cover all 36 Presets.

**Decided:** the owner chose Dimmed with a gap after every four measures, for now. It's in the reader: see "Sheet reader" in `docs/interface.md`. The owner called the second round awful.

## What is wrong with the marks

| Pattern | Measured | What it costs |
| --- | --- | --- |
| Width doesn't match time | A six-note chord is 8 characters and a pause is 2, though each takes one step | The eye can't use distance to judge a wait, so the player has to count dashes |
| Brackets | 32% of all printed characters. Pauses are 5% | The largest share of marks that aren't keys |
| Pauses at the end of a line | 782 of 1,948 | They say "wait for the next line", which the line break already says |
| Pauses that only fill out a step | Counting each line in its own step leaves 682 of the 1,948 | *To Love's End* moves in quarters but is counted in eighths, so every second mark is a dash |
| Keys and marks look equally important | Same size, weight and colour | Every mark has to be read before it can be ignored |
| A chord runs sideways, as time does | 5,598 chords, 64% of them two notes | Only the brackets tell `[asd]` from `asd` |
| No landmark between lines | 2,093 lines, up from 1,601 | It's easy to come back to the wrong line, most of all where lines repeat |

Normalizing added few pauses: 1,836 became 1,948. They stand out more because `a|b` became `a - b`. Eight Sheets hold 74% of them.

## What the reading studies say

- Players see 2 to 4 beats to the right of where they look, whatever their skill. In one study they looked one beat ahead of their hands 56% of the time, and at the note being played 30% of the time ([Perra et al. 2021](https://bop.unibe.ch/JEMR/article/download/7845/11197/34672), a review; the passages on span were read). So a player sees about one measure ahead at most, and the next line has to be close.
- White gaps between short fragments made sight-reading more fluent ([Stenberg and Cross 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6439220), abstract only).
- The longer the line, the more often the eye misses the start of the next one and corrects itself. This comes from a search summary of studies by Parker, Slattery and colleagues. None of them could be opened.
- Engravers give longer notes more room, but not in proportion: each doubling adds the same amount ([LilyPond](https://lilypond.org/doc/v2.26/Documentation/notation/horizontal-spacing-overview)).
- Until about the 17th century, a small sign at the end of a staff showed the first note of the next one, the [custos](https://lilypond.org/doc/v2.25/Documentation/notation/custodes).

## First round: the same letters, spaced better

Keep the files as they are and change only how the reader draws them. One measure per line, with the pauses written, tells the reader where each note falls. The reader can then show a wait as distance.

| Way to draw it | How | Room for all Sheets | Cost |
| --- | --- | --- | --- |
| Today | As written | 73.5 panels | See above |
| Dimmed | Brackets and dashes at 38% | 73.5 | Still counted, no shorter |
| Quiet | Chords on a tint, waits as wider gaps, no final wait | 54.9 | Two notes that fill a measure look like two quick ones |
| Ruler | Every line equally wide, each note placed where it falls in the measure | 57.0 | Only as true as the counts in the Sheet |
| Stacked | Chords stand upright, up to four measures to a row | 75.2, in one column | Longer way back to the next row, and a letter's place in the stack has to be read too |

Room was measured in a panel of 680 by 536 pixels at the default text size.

Two additions were shown with these: a gap after every four measures, which was chosen, and the next line's first chord, faint, at the end of each line.

## What Ruler needs

It needs lines whose counts agree. In 20 of the 36 Sheets at least 90% of lines do, counting halves and doubles of the same step. Over all Sheets it is 82% of lines. The lowest are *Never Meant to Belong*, *Lacrimosa*, *Alicia* and *Jane Maryam*. Where the rhythm isn't written, Ruler would show an even spread that isn't in the music, so those Sheets need Quiet instead.

## Second round: other assumptions dropped

The owner found the first round too close to what we have. These four can be combined.

- **Play the timing in.** Timing doesn't have to be written. Someone plays the Sheet once, and each note takes its place from when its key was pressed, swing and rubato included. It also covers the Sheets with no written rhythm. The file would need a place to store the times.
- **Tune.** The melody is large and the accompaniment small underneath, lined up in time. The player knows the tune, so the tune carries the timing. It takes about 8% more room than today. The melody is guessed from the notes and is wrong in places, so a Sheet would need a way to correct it.
- **Four rows.** A stave with one line for each row of the keyboard. 61% of chords have at most one key on each row, and 88% at most two, so nearly every bracket goes. `1` and `l`, or `0` and `o`, can no longer be confused. It takes about 37% more room.
- **Only new keys bright.** 48% of keys are the same as in a measure of the same shape within the last eight lines, and 27% of lines are exact repeats. Dimming those shows where the music changes.

## Not worth building

- **A measure as one shape drawn on a small keyboard**: it can't show the order once a key is played twice.
- **Notes that come to a still eye as the player plays**: following the notes played was already turned down for the reader's columns.

- **Time running downwards**, one step per row: *Melody of the Night 5* would take about 700 rows.
- **A mark for each length of wait**: more to learn, and still counted.
- **Swing marks on notes**: nothing in the Sheets records swing. A word at the start of a section, as scores do, would be enough.
