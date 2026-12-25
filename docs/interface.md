# Interface

How the interface is laid out, and what was tried along the way. It's built and in the app. Colours, typefaces and the logo are in `DESIGN.md`.

The concept image set the style: thin borders, dark glass, restraint. It does not decide which components or functions exist. Its Sheet artwork, Sheet Transpose stepper and key labels are not requirements.

## Foundations

### Glass

The starting values. Some panels have their own, such as the darker, more blurred glass of the Sheet reader and Settings, which keeps small text readable over a bright Scene.

| Setting | Value |
| --- | --- |
| Blur | 6px, no added saturation |
| Tint | Indigo at 35% |
| Frame | Hairline in blush at 20% |
| Edge | Rose haze at 20%, fading over 72px towards the middle |
| Corners | 12px |

Tried and not in use: refraction, grain, more blur on larger panels, and a brighter top edge.

## Where controls go

Controls that affect the piano go on the Overlay piano. The others go in the top bar or in Settings. A control that moves leaves its old place.

| Place | Contents |
| --- | --- |
| Top bar, left | Logo lockup with the short horizontal line after it |
| Top bar, right | Icons for Sheets, camera (first or third person), Overlay piano, fullscreen and Settings |
| Overlay piano | Transpose, Volume, Sustain and Soundfont |
| Settings | How to play, keyboard layout, control keys, whether the Sustain key is held or pressed on and off, background sound, and the rest of what is there now |

### Behaviour

- The top bar has no glass: its logo and icons sit straight on the Scene. Separate bordered buttons and one glass strip were tried and rejected.
- On a narrow screen the top bar stacks: the buttons on top, spread evenly across the width, and the logo centred `0.75rem` under them. It stacks below `36rem`.
- Top bar controls aren't underlined while on, because what they toggle already shows on screen.
- The top bar, logo included, fades while the player plays, as it does now. The Overlay piano's controls stay visible.
- Hiding the Overlay piano hides its controls too. Their keyboard shortcuts still work, and changing Volume or Transpose that way briefly shows the new value.
- For now, Sustain lights up whenever it is active, whether clicked or held by key, and shows its key.
- Only the look of the piano keys changes, not how they work.

### How to play

A callout at the top of Settings, always open, that says what a Sheet's marks mean: `a s d` Steady, `asd` Quicker, `[asd]` Together, `{asd}` Roll and `a - s` Pause. Each meaning sits under its notes, in five equal columns: side by side on one line, they read as a sentence. Under `22.5rem` it's three columns.

- It shows the player's own keyboard layout.
- Sustain and Stray notes are left out because Control keys, further down, already lists them. Sharps are left out because a Sheet shows the character to type.
- On phones, View and sound comes before Control keys, because few have a keyboard.
- Which key to use for Stray notes in a window is under Stray notes in Control keys.
- One or two words each. "Nearly together, in order" and "Wait a step" were too much.
- Built and set aside for the columns: a list read downwards, words written the way they play (`s t e a d y`, `[together]`), a small piano roll in place of each word, and one `a s d` with a slider that closes it up from Pause to Together.

### Top bar

| Part | Value |
| --- | --- |
| Bar height | `3.5rem` |
| Space at the sides | `1rem` |
| Logo height | `1.5rem` |
| Gap between the logo and the line | `1.5rem` |
| Line length | `10rem` |
| Buttons | `2.5rem` square, `0.75rem` apart |
| Corners of the fill on hover and press | `0.5rem` |
| Navy shade behind the bar, fading downwards | 60% |
| Shadow of the logo and icons | 20% |

## Overlay piano

Approved and in the app, in `src/ui/piano/`. Its values are on `:root` at the top of `piano.css`.

Settled:

- The glass is the whole bottom of the screen, edge to edge, with one thin line along its top. It has no frame and no rounded corners.
- The keys are seen from almost straight above, with a little of their fronts showing. A pressed key sinks over its front, and shows more of the sharps beside it.
- Pressed keys are blush.
- Sharps taper, end in a rounded nose that catches the light, and have a dark sloping front.
- Volume is a thumbwheel to the left of the keys. The percentage is printed on the wheel and moves with it. It turns only as far as it is dragged and never jumps to the pointer. Only screen readers get the word "Volume".
- Sustain is a pad under the wheel, made like the keys. It shows its key.
- There is no row of controls above the keys.
- Transpose is one small object resting on the top edge of the glass, over the middle of the keys in reach. Sliding it along the piano lifts it, and it settles on another key. Notes played close by stir it. It takes no height of its own.
- The number shows above the object while Transpose isn't 0. The word "Transpose" shows only while the object is pointed at, held or focused.
- The object depends on the Scene, and is always something that would float if dropped. In Infinite Horizon it is a petal, in Winter Clearing a snowflake, in After Hours a music note, and in Answering Hills a scrap of cloud. Its place, size, motion and number stay the same in every Scene, and its colours come from the palette. The music note is the exception: it takes the colour of After Hours' Stems, silver blue at night and gold at sunrise.
- Soundfont is its name alone, always showing at the right end of the glass's top edge. Pressing it opens a menu upwards with the four names and a line describing each.
- While a Soundfont loads, the background behind its name fills from left to right, then fades away. There is no percentage. If it fails, a message and "Try again" show beside the name of the one still in use. While the piano is hidden, both show on a line near the bottom of the screen instead, where the failure can also be dismissed.
- A navy shade rises from the glass's top edge, so the object shows on a bright Scene.
- While the piano is hidden, a new Volume or Transpose brings the glass's top line back near the bottom of the screen. For Transpose, the Scene's object slides along it to its new place. For Volume, the line lights up to the new level, with a small mark at 100%. The word and the number sit above. When the Sustain key switches on and off instead of being held, pressing it shows there too, as "Sustain on" or "Sustain off". It appears at once, stays 1.5 seconds and fades.
- When only part of the piano fits, a miniature of the whole piano sits above the keys. The part in sight is lit and framed, and the rest is shaded. Dragging the frame or pressing the miniature moves along the piano. Transpose's object rests on the miniature, over the same keys, so it always lines up. Arrow keys move one key at a time, and screen readers hear the keys in sight, such as "G3 to D5". Played keys light up on it too. Beside it, the column with Volume and Sustain reaches up to the top of the strip, and Volume takes the extra height.
- Transpose's object shows on touch screens too, even when no keyboard is in use.
- Sustain always sits under Volume, also on short screens where Volume is at its smallest.

To revisit later: the owner wants another look at Volume, Sustain and Soundfont. What is above stands until then. Transpose is final and not part of this.

Tried for Volume and Sustain and not chosen: words on the glass's top edge, at the left end. Volume was dragged sideways, and at the edge of the screen there is no room to drag left.

Still open: the objects for later Scenes.

Tried for narrow screens and not chosen: a plain strip with a sliding thumb, and pulling a ledge above the keys so the piano and the object move together. On touch screens, hiding Transpose's object until a key is typed was also tried, and on short screens, Sustain beside Volume as tall as the keys.

Tried for a new value while the piano is hidden and not chosen: words alone, and the wheel or the object on its own without the line.

Tried for Soundfont and not chosen: a string along the edge, a lid that opens, a drum between Volume and Sustain, and the name in the top bar.

Tried for Transpose and not chosen: a second wheel, pads, a lever, a stepper, a bracket or a strip over the keys in reach, the glass rising over them, a thread of silk, a note on a stave, and a ribbon, a tuning fork or a sheet of paper in place of the petal. For After Hours, a moth, a flexi disc, a down feather and a loop of tape were drawn before the owner asked for a music note.

## Sheet reader

Settled:

- The reader is a glass panel the player can move and resize anywhere on the screen. It first opens in the middle.
- The reader picks the columns itself. In Auto, the default, it adds a column while the panel is wide enough to keep each one readable, then carries on to the right, turned one column at a time. A thin bar under the notes shows how much is in view, only while some is hidden. One column scrolls down instead. The choice is Columns, under Display options in the reader.
- The title is a button with a small arrow. Pressing it opens the list of Sheets in place of the notes, and pressing it again goes back to where the player was. The search field takes the focus when the list opens this way, except on touch screens, where the on-screen keyboard would cover the list. Once something is typed, Enter opens the first Sheet found. Dragging it moves the panel. There is no All Sheets button.
- What a song is from goes in the line under the title, not in it: "Clint Mansell · Mass Effect 3 · 2012".
- Controls are grouped by when the player needs them. Transpose and Display options are set before playing, so they sit above the notes. Export, Pop out and YouTube are rarely needed, so they sit in the footer. Close is an X in the corner.
- The piano's keys work in the pop-out too. If the browser blocks it, "Popups are blocked" shows beside the button.
- Transpose shows the Sheet's value, and pressing it sets the piano to it. There is no separate Apply button. A lamp beside it is hollow, then lit once the piano matches. It never hides or changes size, and no box goes around the number, which would look like a field to type in.
- The notes run right up to the lines above and below them. The room at their start and end scrolls away with them.
- Lines break exactly where the Sheet's file breaks them, and only wrap when the panel is too narrow. The panel and the pop-out open wide enough for 86 characters, about two long measures, because a new line every measure made the eyes dart.
- The size of the notes is set under Display options in the reader.
- Brackets, braces and pauses are at 38% of the notes' strength, so the keys stand out. High contrast mode shows them in full.
- Notes show in the player's own keyboard layout, following Layout in Settings. Sharps on the number keys are `! @ $ % ^ * (` for everyone, because players know them that way: `docs/research/keyboard-symbols.md`.
- Export saves the Sheet as it was written, in QWERTY. Notes can't be copied.

Tried for sharps and not chosen: an arrow with the key, such as ⇧6, and guessing the symbol each keyboard types.

Tried for the reader's columns and not chosen: a Pages count from 1 to 4 on the reader, shrinking the notes to fit, a dimmed next column always in view, following the notes played, one column that glides as the player plays, rows of columns stacked downward, and balanced columns that scroll down together.

Tried for how the notes are drawn and not chosen: see `docs/research/sheet-notation.md`.

Tried for the panel's layout and not chosen: see `docs/research/sheet-reader-header.md`.

## High contrast mode

Some players replace every site's colours with their own, through what Windows 11 calls contrast themes. The styles are in `src/high-contrast.css`.

- Only the player's colours are used, and every panel is solid.
- Naturals take the background colour and sharps the text colour, so in dark themes the sharps are white. Pressed keys then stand out most: 14.4:1 in Windows 10's Black theme, against 1.5:1 with white naturals.
- The highlight colour never marks anything alone, because in some themes it is close to the background and in others to the text. A ring goes with it.
- The start screen is a solid column with the Scene on both sides. Straight on the Scene, the logo is too faint in light themes.
- The petal, the snowflake, the music note and the cloud are plain shapes with an edge.

To see it, open Chrome's DevTools, go to Rendering and set "Emulate CSS media feature forced-colors" to active.
