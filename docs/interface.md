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
| Overlay piano | Transpose, Volume, Sustain, Soundfont, and whether the Sustain key is held or pressed on and off |
| Settings | Keyboard layout, control keys, background sound, and the rest of what is there now |

### Behaviour

- The top bar has no glass: its logo and icons sit straight on the Scene. Separate bordered buttons and one glass strip were tried and rejected.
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
