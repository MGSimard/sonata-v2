# Sonata logomark

`logo.svg` is the approved mark: three filled shapes, one colour. There is one drawing for every size. It represents Sonata itself, not any one Scene.

**Concept:** a sheet of music curving in the wind. Three lines are drawn on it (upper edge, middle, lower edge), and each gets a stylized taper.

Wordmark, colours and placement are not decided.

## Construction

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

## Rejected

The owner kept the ribbon over these without giving reasons.

- **Gust:** the sheet twists wide open at the bottom.
- **Upright:** a tall, steep ∫ with hooked ends and heavier lines.
- **Staff:** even lines with square ends, like a bent staff.
- **Three separate curves:** replaced because the mark should be one sheet. It also matched the reference less closely.

Lines that cross were dropped earlier, because they are unreadable when small.
