# Sonata design

This file holds only what the owner has settled: the colours, the typeface roles, the sizing rules, the logo and the icons. Anything missing is undecided, so ask the owner instead of filling it in.

The interface is built, so `src/` shows how it looks today. `docs/interface.md` says how it's laid out and what was tried.

## Colours

There are five colours. Nothing else is in the palette.

| Name | Hex | Source |
| --- | --- | --- |
| Navy | `#17142D` | Concept sheet background, from the owner's crop |
| Indigo | `#2B2256` | Concept sheet's printed palette |
| Violet | `#6F5CA8` | Concept sheet's printed palette |
| Blossom pink | `#D8658A` | Concept sheet's flowers and sunset |
| Blush | `#F1D5D4` | Concept sheet's SONATA lettering |

Settled use: the logo, text and icons are blush.

Never use these rejected colours. They still appear on the original concept sheet:

| Rejected | Use instead |
| --- | --- |
| `#0B0A16` | Navy `#17142D` |
| `#EB9ACB`, `#D878AD` | Blossom pink `#D8658A` |
| `#FFD6B0` | Blush `#F1D5D4` |

Undecided: what the other four colours are for, tints and shades, and token names.

## Look

Sonata has one look in every Scene. The only exception is the small object that sets Transpose, which each Scene chooses for itself. See "Overlay piano" in `docs/interface.md`.

## Type

| Typeface | Use |
| --- | --- |
| Serif: Newsreader | The open Sheet's title |
| Sans: Figtree | Labels and regular text, dates included |
| Mono: Fira Code | Sheet notes, and interface numbers such as Transpose and Volume, with tabular numbers and a slashed zero |

Never use a font weight above 500.

Stray notes are underlined.

| Text | Typeface | Size | Weight | Letter spacing | Line height |
| --- | --- | --- | --- | --- | --- |
| Open Sheet's title | Newsreader | `1.375rem` | 300 | `0.014em` | 1.2 |
| Titles in the Sheet list | Figtree | `0.9375rem` | 400 | `0.009em` | 1.4 |
| Labels | Figtree | `0.875rem` | 300 | `0.009em` | 1.5 |
| Author and year | Figtree | `0.8125rem` | 300 | `0.009em` | 1.5 |
| Sheet notes | Fira Code | `1rem` | 400 | 0 | 1.5 |
| Numbers | Fira Code | `0.875rem` | 400 | 0 | |

Author and year are at 85% opacity. Text on glass has a 20% shadow.

## Sizing

These rules cover every explicit size: text, padding, margins, gaps, icons, widths, heights and the rest.

**Use `rem` or `em`, never `px`,** so the interface scales with the player's browser text size. The only exception is a line meant to be a few pixels thick, such as a border or separator: write those in `px`, because they should stay thin at any text size.

- `rem` is the default.
- `em` is for sizes that must follow the text they sit in, such as letter spacing or an icon inside a line of text.

**Aim for steps of 4px, as Tailwind's spacing does.** One step is `0.25rem`, with the root font size at the browser default of 16px.

| Equals | 4px | 8px | 12px | 16px | 20px | 24px | 32px |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Write | `0.25rem` | `0.5rem` | `0.75rem` | `1rem` | `1.25rem` | `1.5rem` | `2rem` |

Larger sizes continue in the same steps. Go off the steps only when the nearest one visibly doesn't work, as with letter spacing. Lines written in `px` don't follow the steps.

```css
/* Correct */
gap: 0.5rem;
border: 1px solid var(--ui-input);

/* Incorrect: 9.6px is off the steps, and padding is never in px */
gap: 0.6rem;
padding: 8px;
```

## Logo

Write the name as Sonata. Only the logo sets it as SONATA.

| File | Contents |
| --- | --- |
| `docs/logo.svg` | Logomark |
| `docs/logo-wordmark.svg` | Wordmark |
| `docs/logo-lockup.svg` | Logomark and wordmark, side by side |

Use these files as they are. Never redraw the mark or typeset the word: the curves are calculated and the letter gaps are set pair by pair, so live text in the same font will not match.

The logo is always one colour. The files are filled black; change the `fill` on the `<svg>` element.

```svg
<!-- Correct: one fill, on the svg element -->
<svg viewBox="0 0 1210.46 464.42" fill="#F1D5D4">

<!-- Incorrect: a rejected colour -->
<svg viewBox="0 0 1210.46 464.42" fill="#FFD6B0">
```

### Parameters

| Part | Settled value |
| --- | --- |
| Logomark | Three tapered lines on one curving sheet of music: upper edge, middle, lower edge |
| Typeface | Cormorant Garamond Medium (500), unmodified letters, outlined |
| Letter spacing | Equal light in every gap, matched to two straight stems 107% of the capital height apart |
| Lockup | Side by side, sharing a centre line |
| Lockup unit | One segment, a third of the capital height |
| Logomark height in the lockup | 5 segments |
| Gap between logomark and wordmark | 2 segments |
| Centring | Optical: centre the visible extent, not the box |

The formulas, pair gaps, optical offsets and rejected versions are in `docs/logo.md`.

The lockup goes at the top left of the screen, followed by a short horizontal line.

Undecided: a stacked lockup.

## Icons

Every icon is a **silhouette**: a solid shape with light cutting through it, like the player at the piano against the sun.

Use the files in `docs/icons/` as they are. Before drawing or changing one, load the `sonata-icons` skill.

| File | Shows |
| --- | --- |
| `sheets.svg` | An open score |
| `camera.svg` | An old film camera with two reels |
| `overlay-piano.svg` | Three white keys, with the sharps cut out |
| `fullscreen-enter.svg` | Two corners pulling apart |
| `fullscreen-leave.svg` | Two corners drawing together |
| `settings.svg` | Two switches, one on and one off |
| `close.svg` | An X, closing a panel |
| `sheet-display.svg` | Two sliding tabs for Sheet text size and columns |
| `export.svg` | An arrow into a tray, saving a Sheet as a file |
| `pop-out.svg` | An arrow leaving a frame, a Sheet in its own window |
| `youtube.svg` | A play button on a screen, the song on YouTube |

| Part | Settled value |
| --- | --- |
| Size | `1.5rem`, drawn on a 24 by 24 grid so one unit is one pixel |
| Shape | Solid. Details are cut out, never drawn as outlines |
| Gaps | 1 unit between parts of one object; the two switches in Settings are 2 apart |
| Colour | One, taken from the text colour around it |

## Words

- Leave out what the player can see or work out. Never explain how to play a piano.
- An error says what didn't work, in one short sentence, right where the player acted. Never guess at the cause. Give advice only when the fix is outside Sonata, such as allowing popups.
- Write curly apostrophes and quotes (’ “ ”), not straight ones.

## Start screen

Keep the Scene visible behind the centred mark, wordmark and Play action. The title enters over 720ms, Play over 480ms after 90ms, and the foot over 480ms after 160ms. Respect reduced motion.

Loading and error screens show only the logo and the message. How to play and Credits come with Play, on every device. How to play opens Settings, where the explanation is the first thing. What's in the middle sits at the exact middle of the screen, so nothing moves when Play appears. Only Play looks like Play: "Try again" is an underlined link, as on the piano.

Nothing here explains only part of how to play, because a player would take it for all there is. The shortcut strip went for that reason, and so did a row of shortcuts with two Sheet marks. Also set aside: a glass card, a dedication prompt, a prose guide, a side guide, and showing every mark here as a legend, a table, an annotated line of music, dots or a line that plays itself. They all competed with Play.
