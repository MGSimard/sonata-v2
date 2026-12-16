# Sonata logo

- `logo.svg`: the logomark on its own
- `logo-wordmark.svg`: the word on its own
- `logo-lockup.svg`: both, side by side

The name is written Sonata. In the logo it is set as SONATA. All three files are filled shapes in one colour and need no font.

The colours are in `DESIGN.md`. So is the placement. A stacked lockup is not decided.

## Logomark

`logo.svg` is the approved mark: three filled shapes, one colour. There is one drawing for every size. It represents Sonata itself, not any one Scene.

**Concept:** a sheet of music curving in the wind. Three lines are drawn on it (upper edge, middle, lower edge), and each gets a stylized taper.

### Construction

Lengths are in the SVG's units and y points down. `s` is the distance along the sheet from its steepest point, negative towards the lower left.

1. **Direction:** `a = end + (49.1° - end) * cos(π/2 * u^0.693)`, where `u = |s| / length`. Lower side: end -8.5°, length 533. Upper side: end -3.7°, length 534.
2. **Middle of the sheet:** `C(s)` is the integral of `(cos a, -sin a) ds`.
3. **Across the sheet:** `D(s) = cos r * (153.8, 36.9) - sin r * 189.8 * (sin a, cos a)`, where `r = 4.8° - 6.6° * s / 1067`.
4. **Lines:** `C(s) + v * D(s)`, with `v` = -1 for the upper edge, 0 for the middle and 1 for the lower edge.
5. **Thickness:** `W * sin(π * t^k)^1.7`, where `t` runs from 0 to 1 along the line and `k = ln(0.5) / ln(0.44)`, so it is thickest 44% of the way up. Half goes to each side of the line.
6. **Outline:** cubic Béziers fitted to within 0.15 units, then moved so the mark starts at 0, 0.

| Line | Lower end, % of length | Upper end, % of length | W |
| --- | --- | --- | --- |
| Upper edge | 100 | 95 | 42 |
| Middle | 79 | 100 | 39.9 |
| Lower edge | 77 | 94 | 34.86 |

The tips are points, so they fade at about 32 px wide and below.

### Rejected

The owner kept the ribbon over these without giving reasons.

- **Gust:** the sheet twists wide open at the bottom.
- **Upright:** a tall, steep ∫ with hooked ends and heavier lines.
- **Staff:** even lines with square ends, like a bent staff.
- **Three separate curves:** replaced because the mark should be one sheet. It also matched the reference less closely.

Lines that cross were dropped earlier, because they are unreadable when small.

## Wordmark

SONATA in Cormorant Garamond Medium (500), an openly licensed typeface (OFL 1.1), converted to outlines. The letters are unmodified.

The spacing is by shape, not the font's own. Each gap is treated as a soft light centred between the two letters, and the letters move until every gap holds the same amount of light. The reference is two straight stems 107% of the capital height apart. The light is a Gaussian with a standard deviation of 0.35 of that distance across and 0.6 of a capital high.

| Pair | Gap, % of capital height |
| --- | --- |
| S O | 90.6 |
| O N | 86.8 |
| N A | 67.9 |
| A T | 55.4 |
| T A | 54.9 |

### Rejected

- **Other directions:** a light sans (Outfit), a flared sans (Belleza) and a wide bold sans (Encode Sans Expanded).
- **Custom A's:** no crossbar, a crossbar drawn as a ribbon line, and the same line reaching past the left leg.

## Lockup

Divide the capital height into three segments. The logomark is five segments tall, one above and one below the word, so both share a centre line. The gap between them is two segments.
