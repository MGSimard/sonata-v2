# Writing Sheets

The brief for [issue #28](https://github.com/MGSimard/sonata-v2/issues/28). The rules are in [`collection/_template.md`](../../collection/_template.md), agreed with the owner on 23 December 2026. This page keeps the reasons and the findings.

**Now:** the Presets were cut to one measure per line on 23 December 2026, except the lines [scores.md](scores.md) calls open. The owner is [making the lines longer](#how-many-measures-to-a-line), Sheet by Sheet. Every key and tied group is the owner's own, except in *Again* and *Mice on Venus*, which were rewritten from their recordings on 24 and 25 December. Changed: the line breaks, the order inside chords, four brackets, and the pauses a score proves wrong (see [Pauses](#pauses)).

The owner had the lines, the pauses and the `-` pushed to `master` on 23 December 2026. Every push to `master` goes live.

## Checking for slips

Report only these, never rhythm: a bracket without its partner, a chord out of order (see [Chords end on their highest note](#behind-the-rules)), the same note twice in a chord, a chord of one note, a space inside `[]`, a character that isn't a key, and a leftover `|`. The last note of a roll may be lower than the first, because rolls are in playing order. `[s_s]` is not a double: one of them is a Stray note.

## Behind the rules

- **Line breaks come from the music**, never from a number of characters or a line width. The owner was firm about this.
- **An even run stays one string.** In *Time To Love*, `tx[zo]l[zs]lkv` is played in equal timing, so it isn't split into steps.
- **Chords end on their highest note** ([issue #35](https://github.com/MGSimard/sonata-v2/issues/35)). Where low to high would alternate between naturals and sharps, they are grouped, each low to high, and the group with the highest note goes last: `[30HkxV]` is `[30kxHV]`, `[WuOjb]` is `[WOujb]`. The melody then sits at the end of every bracket, as in `[uWOHV] [fx] [HV] [WOujb] [kn] [lm]`. The rule was read from the owner's own transcriptions, *Alicia* and *If I Am With You*, where all 21 mixed chords follow it, and the owner chose it over always putting naturals first. A roll stays in playing order.
- **`-` is a silent step.** The owner chose it over `|` on 23 December 2026. `|` is taller and looks like `l`, `1` and `i`, so it competed with the keys, more so once the pauses were corrected and there were more of them. It also means a measure line in printed music, while numbered notation already writes a held beat as `-`. Every `|` in the Sheets, the template and How to play became `-`, one for one.
- **Measures inside a line aren't marked**, because the player knows the song and the line breaks already show the phrases. A wider gap could read as a pause, and a symbol is one more thing to read past.
- **How to play in Settings shows these marks to players** ([issue #29](https://github.com/MGSimard/sonata-v2/issues/29)). A changed mark has to change there too, in `src/ui/HowToPlay.tsx`.

## Findings

- **Chord order.** 1355 chords in 17 Sheets weren't low to high, mostly because the right hand was written before the left, as in `[spji]`. All were sorted by pitch then. On 25 December 2026 the 41 that alternated between naturals and sharps were grouped too, and every Sheet follows the rule.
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

## How many measures to a line

**The owner sets this in the files, by feel.** Leave the lines alone. A Sheet the owner hasn't reached yet still has one measure per line.

*Alicia* and *If I Am With You* are the owner's own transcriptions. On 24 December 2026 they asked for both back as they were before the cut into measures (`ccef671`), so their lines and chord order stay as the owner wrote them.

They asked on 24 December 2026, because a new line every measure made the eyes dart. What was measured for it:

- **A line ends every 2.8 seconds**, the median over 25 Sheets, from the length of their videos. Two measures to a line would make that 5.9.
- **86 characters fit** the panel and the pop-out as they open. Two measures fit that nearly everywhere. *Time* has measures of up to 99.
- **Measures are very short** in *Tomorrow*, *La Valse d'Amélie*, *Watashi no Uso* and *Collapse*, and long or dense in *The Swan* and *Un Sospiro*.
- **Joining measures in the reader was tried and dropped**, because a line break typed in a file then didn't show.

## Checking Sheets against their sources

- **The owner makes every decision.** Report what a source shows, and leave the Sheet as it is.
- Most Sheets came from virtualpiano.net. The owner transcribed *Alicia* and *If I Am With You*.
- **Transpose** was corrected in five Sheets on 24 December 2026: *Un Sospiro* 0 to 1, *Lit* −4 to 4, *Again* 5 to 6, *Melody of the Night 5* 2 to 3, *One Summer's Day* 2 to 0. virtualpiano.net has the old values for *Un Sospiro*, *Lit* and *Melody of the Night 5*. All three were measured against recordings on 25 December 2026, and only the new values fit.

## Working safely

Windows Defender blocked a page from `virtualpianosheets.com` on 23 December 2026 (`Trojan:HTML/Redirector.A!MTB`). Stay off sites that collect virtual piano sheets and off free-PDF sites. Use publishers, IMSLP, archive.org and transcribers' own pages.

These sites refuse automated access, so leave them to the owner: musescore.com, virtualpiano.net, sheet.host, note-store.com, onlinesequencer.net, midishow.com and kokomu.jp.
