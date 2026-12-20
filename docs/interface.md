# Interface redesign

What the owner has settled about replacing the temporary interface. Colours, typefaces and the logo are in `DESIGN.md`. Anything missing here is undecided.

The concept image sets the style, and the result should follow it closely: thin borders, dark glass, restraint. It does not decide which components or functions exist. Its Sheet artwork, Sheet Transpose stepper and key labels are not requirements.

## How it runs

- The owner starts every phase and every build step. Finishing one does not start the next.
- The owner decides colours, placement and component design while iterating. Don't settle them beforehand.
- Once the design is done, its conventions are written down and one pass makes everything consistent.
- Desktop comes first. Other screen sizes are then compared side by side and adjusted.
- Use ui-sdk wherever it helps. The piano keys keep their own input code (ADR 0007).

## Phases

1. Foundations: a glass prototype round, then a separate typeface prototype round
2. Top bar
3. Overlay piano

The order after that is open: Sheet reader, Sheet list and editor, Settings, start screen, notices and dialogs.

## Foundations

The typefaces are settled and in `DESIGN.md`. The app loads them, but each component takes its exact sizes and weights when it is redesigned.

### Glass

These values are provisional. The owner will adjust them once more of the interface exists.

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
| Top bar, right | Icons for Sheets, camera (first or third person), Overlay piano, fullscreen and Settings. Probable, not final |
| Overlay piano | Transpose, Volume, Sustain and Soundfont |
| Settings | Keyboard layout, control keys, whether the Sustain key is held or pressed on and off, background sound, and the rest of what is there now |

### Behaviour

- The top bar has no glass: its logo and icons sit straight on the Scene. Separate bordered buttons and one glass strip were tried and rejected.
- On a narrow screen the top bar stacks: the buttons on top, spread evenly across the width, and the logo centred `0.75rem` under them. It stacks below `36rem`.
- Top bar controls aren't underlined while on, because what they toggle already shows on screen.
- The top bar, logo included, fades while the player plays, as it does now. The Overlay piano's controls stay visible.
- Hiding the Overlay piano hides its controls too. Their keyboard shortcuts still work, and changing Volume or Transpose that way briefly shows the new value.
- For now, Sustain lights up whenever it is active, whether clicked or held by key, and shows its key.
- Only the look of the piano keys changes, not how they work.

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
- The object depends on the Scene, and is always something that would float if dropped. In Infinite Horizon it is a petal, and in Winter Clearing a snowflake. Its place, size, motion and number stay the same in every Scene, and its colours come from the palette.
- Soundfont is its name alone, always showing at the right end of the glass's top edge. Pressing it opens a menu upwards with the four names and a line describing each.
- While a Soundfont loads, the background behind its name fills from left to right, then fades away. There is no percentage. If it fails, a message and "Try again" show beside the name of the one still in use.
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

Tried for Transpose and not chosen: a second wheel, pads, a lever, a stepper, a bracket or a strip over the keys in reach, the glass rising over them, a thread of silk, a note on a stave, and a ribbon, a tuning fork or a sheet of paper in place of the petal.

## Sheet reader

Settled:

- The reader is a glass panel the player can move and resize anywhere on the screen. It first opens in the middle.
- The reader picks the columns itself. In Auto, the default, it adds a column while the panel is wide enough to keep each one readable, then carries on to the right, turned one column at a time. A thin bar above the notes shows how much is in view, only while some is hidden. One column scrolls down instead. The choice is Columns, under Display options in the reader.
- Transpose sits above the notes, because it's set before playing.
- Transpose shows the Sheet's value, and pressing it sets the piano to it. There is no separate Apply button.
- Close is an icon button with an X.
- The size of the notes is set under Display options in the reader.

Tried for the reader's columns and not chosen: a Pages count from 1 to 4 on the reader, shrinking the notes to fit, a dimmed next column always in view, following the notes played, one column that glides as the player plays, rows of columns stacked downward, and balanced columns that scroll down together.
