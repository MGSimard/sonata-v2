# Sonata design

This file holds only what the owner has settled: the colours and the logo. Anything missing is undecided, so ask the owner instead of filling it in.

The colours and styles in `src/` and `index.html` are placeholders. Never copy them into this file or treat them as design decisions.

## Colours

There are five colours. Nothing else is in the palette.

| Name | Hex | Source |
| --- | --- | --- |
| Navy | `#17142D` | Concept sheet background, from the owner's crop |
| Indigo | `#2B2256` | Concept sheet's printed palette |
| Violet | `#6F5CA8` | Concept sheet's printed palette |
| Blossom pink | `#D8658A` | Concept sheet's flowers and sunset |
| Blush | `#F1D5D4` | Concept sheet's SONATA lettering |

Settled use: the logo and text are blush.

Never use these rejected colours. They still appear on the original concept sheet:

| Rejected | Use instead |
| --- | --- |
| `#0B0A16` | Navy `#17142D` |
| `#EB9ACB`, `#D878AD` | Blossom pink `#D8658A` |
| `#FFD6B0` | Blush `#F1D5D4` |

Undecided: what the other four colours are for, tints and shades, and token names.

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

The formulas, pair gaps and rejected versions are in `docs/logo.md`.

Undecided: a stacked lockup and where the logo goes.
