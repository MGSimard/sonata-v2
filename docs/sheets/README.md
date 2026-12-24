# Writing Sheets

The brief for [issue #28](https://github.com/MGSimard/sonata-v2/issues/28). The rules are in [`collection/_template.md`](../../collection/_template.md), agreed with the owner on 23 December 2026. This page keeps the reasons, the findings and what is left to do.

**Now:** every Preset has one measure per line, except the lines under [Not backed up](#not-backed-up). Every key and tied group is the owner's own. Changed: the line breaks, the order inside chords, four brackets, and the pauses a score proves wrong (see [Pauses](#pauses)).

**Next action:** the owner goes through each Sheet, joins short measures into lines of two or four, and settles the open lines below. Agents check finished Sheets for slips when asked, and report them without editing.

The owner had the lines, the pauses and the `-` pushed to `master` on 23 December 2026. Every push to `master` goes live.

## Checking for slips

Report only these, never rhythm: a bracket without its partner, a chord that isn't low to high, the same note twice in a chord, a chord of one note, a space inside `[]`, a character that isn't a key, and a leftover `|`. The last note of a roll may be lower than the first, because rolls are in playing order. `[s_s]` is not a double: one of them is a Stray note.

## Behind the rules

- **Line breaks come from the music**, never from a number of characters or a line width. The owner was firm about this.
- **An even run stays one string.** In *Time To Love*, `tx[zo]l[zs]lkv` is played in equal timing, so it isn't split into steps.
- **`-` is a silent step.** The owner chose it over `|` on 23 December 2026. `|` is taller and looks like `l`, `1` and `i`, so it competed with the keys, more so once the pauses were corrected and there were more of them. It also means a measure line in printed music, while numbered notation already writes a held beat as `-`. Every `|` in the Sheets, the template and How to play became `-`, one for one.
- **Measures inside a line aren't marked**, because the player knows the song and the line breaks already show the phrases. A wider gap could read as a pause, and a symbol is one more thing to read past.
- **How to play in Settings shows these marks to players** ([issue #29](https://github.com/MGSimard/sonata-v2/issues/29)). A changed mark has to change there too, in `src/ui/HowToPlay.tsx`.

## Findings

- **Chord order.** 1355 chords in 17 Sheets weren't low to high, mostly because the right hand was written before the left, as in `[spji]`. All are sorted now.
- **Tied groups are part of the notes.** Agents never split or tie one. The owner said so on 23 December 2026, after an agent had rewritten them to match the scores.
- **The scores show no swing behind the spaces around a pause.** `a-b` and `a- b` are the same wait. In *Dango Daikazoku*, `a- -b` was a half note (three silent steps) and `a--b` a dotted quarter (two). In other Sheets either one stood for a half note.
- **How printed scores break lines.** They always break at a bar line. Bars per line ran from 2 to 11 in the scores seen. Where lines also ended with the phrase, there were nearly always 4 bars to a line. Where the count was something else, lines mostly cut across phrases. Dense music gets fewer: *Un Sospiro* and *The Swan* are printed 2 bars to a line.

The scores, and what each says about our Sheet, are in [scores.md](scores.md).

## Pauses

The owner asked for the pauses to be checked against the scores and adjusted where it matters. Done on 23 December 2026 in 14 Sheets.

- A pause changed only where a score shows a different wait. Between two notes it counts the passage's steps.
- **A long hold at the end of a measure counts beats, as the owner writes it.** A whole note in 4/4 is `[60etp] - - -`, never seven pauses. The owner rejected seven. This covers whole measures, *An End Once and For All* L1–8 and *One Summer's Day* L7. *Saigo no Uso* L19 and L25 hold a half note and keep the owner's three pauses; counted in steps it would be seven.
- Pauses with a score behind them are written `a - s`. Doubled pauses with no score behind them keep the owner's spacing, because `- -` and `--` may differ there: *An End* L33–44 and L57–61, *Lost My Pieces* L20, L35 and L36, *Lit* L17 and L50, *Jane Maryam* L42, *Saigo no Uso* L15, and all of *Lacrimosa*.
- *La Valse d'Amélie* and *An End* needed no new count. *Time* has no score of our arrangement, so its counts stayed.

## How the Sheets were cut into measures

- A line break needs a score, a MIDI file or a repeat of a passage that has one. Where a line only adds up by counting, [scores.md](scores.md) says "counted".
- A pickup gets its own line, and so does a last chord.
- Where a tied group crosses a bar line, the line break cuts it, as in *Collapse*, *One Summer's Day* and *La Valse d'Amélie*.
- Brackets changed in four places: *One Summer's Day* `[4 q e r u]` to `{4 q e r u}`, the owner's own example of a slow roll, two chords of one note in *Watashi no Uso*, and the missing `[` in the last line of *Moonlit Night*. In *If I Am With You*, `--` became a blank line, as agreed.

## Not backed up

L is a line of notes in today's file, and blank lines count.

| Sheet | Lines | Why |
| --- | --- | --- |
| *Lacrimosa* | all | No score found that can be opened. Metre unknown. Left exactly as it was. |
| *If I Am With You* | L36–55 | No score of this part found. Left as it was. |
| *Interstellar Main Theme* | L29–34, L68–72 | No version found has these bars. Left as they were. |
| *Collapse* | L50–52 | They don't add up to measures of three. |
| *Jane Maryam* | L41–42 | Free ending. |
| *Song of Lament* | all | The bars match the score's bars one to one, but the score is in 4/4 and ours counts six steps. |

## For the owner to check

By our reading of the pauses, these lines are shorter than their neighbours. A note or a `-` may be missing. None were changed.

- *An End Once and For All*: L33–44 and L57–61. Every free score stops at L16. L33 and L37 have the same notes with different pauses, and L44 and L59 look short.
- *Tennessee*: L27 has 6 steps of 8.
- *La Valse d'Amélie*: L76, L80 and L96 have 5 notes of 6.
- *Time*: L9, L11 and L12 come to 10 steps where the others have 8 or 16.
- *One Summer's Day*: L15 has no hold at the end. The score holds its last note for two beats.
- *Interstellar Main Theme*: L12 has 5 steps of 6.
- *Day One*: L44 has 2 beats of 3.
- *Lost My Pieces*: L20 and L35.
- *Saigo no Uso*: L15. `[wwyo]` in L24 has `w` twice.
- *O Holy Night*: `waq` in L52 has to fill three steps.
- *Watashi no Uso*: `[f d S d]` in L2 is a run of four notes in the score, not a chord.
- *Alicia*: three of the four scores start a measure at `[kz]` at the end of L18 and L51. One has it as ours.
- *Time To Love*: title and author are swapped. The artist is OCTOBER.
- Transpose differs from the score in *Un Sospiro*, *Lit*, *Again* and *Melody of the Night 5*. It may be on purpose.

## Working safely

Windows Defender blocked a page from `virtualpianosheets.com` on 23 December 2026 (`Trojan:HTML/Redirector.A!MTB`). Stay off sites that collect virtual piano sheets and off free-PDF sites. Use publishers, IMSLP, archive.org and transcribers' own pages.

These sites refuse automated access, so leave them to the owner: musescore.com, virtualpiano.net, sheet.host, note-store.com and onlinesequencer.net.
