# Writing Sheets

The brief for [issue #28](https://github.com/MGSimard/sonata-v2/issues/28). The rules are in [`collection/_template.md`](../../collection/_template.md), agreed with the owner on 23 December 2026. This page keeps the reasons, the findings and what is left to do.

**Next action:** the owner goes through all 36 Presets by hand and makes every call on rhythm, breaks and notes. Agents check finished Sheets for slips when asked, and report them without editing.

Work happens on the branch `sheets`, in the worktree `~/.t3/worktrees/sonata-v2/sheets`. Every push to `master` goes live, so changed Sheets stay on `sheets` until the owner has played them.

## Checking for slips

Report only these, never rhythm: a bracket without its partner, a chord that isn't low to high, the same note twice in a chord, a chord of one note, a space inside `[]`, a character that isn't a key, and a leftover `-` or `--`. The last note of a roll may be lower than the first, because rolls are in playing order. `[s_s]` is not a double: one of them is a Stray note.

## Behind the rules

- **Line breaks come from the music**, never from a number of characters or a line width. The owner was firm about this.
- **An even run stays one string.** In *Time To Love*, `tx[zo]l[zs]lkv` is played in equal timing, so it isn't split into steps.
- **`|` as a silent step is on trial.** It also replaces `-`, which the owner had used as a silent note in *If I Am With You*.
- **Measures inside a line aren't marked**, because the player knows the song and the line breaks already show the phrases. A wider gap could read as a pause, and a symbol is one more thing to read past.
- **The app doesn't explain `|`, `[]` or `{}` anywhere.** That is [issue #29](https://github.com/MGSimard/sonata-v2/issues/29).

## Findings

- **Chord order.** 1355 chords in 17 Sheets aren't low to high. In 1214 of them (90%) the higher notes come first and the lower ones after, most likely the right hand and then the left, as in `[spji]`. Only one Sheet writes the same chord in two ways (`[wkh]` and `[whk]` in *Mice on Venus*).
- **`|` means different things.** In *To Love's End* it counts beats. In *Wet Hands* it mostly ends a line. In *Tomorrow* and *Dango Daikazoku* a `|` between two notes is a normal step and a space is half of one.
- **How printed scores break lines.** They always break at a bar line. Bars per line ran from 2 to 11 in the scores seen. Where lines also ended with the phrase, there were nearly always 4 bars to a line. Where the count was something else, lines mostly cut across phrases. Dense music gets fewer: *Un Sospiro* and *The Swan* are printed 2 bars to a line.
- *If I Am With You* already has the score's layout: its first five lines are the score's first five, 4 bars and one chord each.

The scores, and what each says about our Sheet, are in [scores.md](scores.md).

## For the owner to check

- *Time To Love*: title and author are swapped. The artist is OCTOBER.
- *Saigo no Uso*: `[ywwo]` has `w` twice.
- *Moonlit Night*, last line: `7Qey]` has no opening bracket.
- *Watashi no Uso*, line 1: `[f d S d]` is a run of four notes in the score, not a chord.
- *La Valse d'Amélie*: lines 17, 18 and 22 of the notes have 23 steps where the lines around them have 24. The first half is one short.
- *Tennessee*: line 27 of the notes has 6 steps where its neighbours have 8.
- Transpose differs from the score in *Un Sospiro*, *Lit*, *Again* and *Melody of the Night 5*. It may be on purpose.

## Working safely

Windows Defender blocked a page from `virtualpianosheets.com` on 23 December 2026 (`Trojan:HTML/Redirector.A!MTB`). Stay off sites that collect virtual piano sheets and off free-PDF sites. Use publishers, IMSLP, archive.org and transcribers' own pages.
