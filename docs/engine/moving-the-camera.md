# Moving the camera

Closed on 23 December 2026, when the owner chose to build the whole engine before optimizing any part. This page is the recipe for a moving frame and a list of dead ends. The full notes, with every measurement, are in `prototypes/camera/full-notes.md` on the `engine-prototype` branch.

All figures: Infinite Horizon, 2560x1440, RX 6600 XT, Chrome 159, 22 and 23 December 2026. The prototype's Pianist doesn't play yet, so his hands are missing from them.

## Result

GPU ms per moving frame, frame limit off:

| | Today | Prototype |
| --- | --- | --- |
| No music, opening view | 3.91 | 2.11 |
| No music, under the crown | 2.93 | 1.43 |
| No music, from above | 4.72 | 2.26 |
| No music, close to the piano | 4.47 | 2.76 |
| Playing, opening view | 6.44 | 2.40 |
| Awake, opening view | 7.71 | 2.61 |
| Awake, under the crown | 6.19 | 1.97 |
| Awake, from above | 9.00 | 3.17 |
| Awake, close to the piano | 9.37 | 3.53 |

CPU: 0.25 to 0.57 ms, against 0.53 to 1.01 today. At the screen's own 165 Hz the prototype holds 165 everywhere, and today's app falls to between 97 and 138 while playing. It already held 165 before most of this work, so the later gains only matter once more shares the frame.

To see it: `pnpm dev --port 5299` in the prototype's worktree, then `/prototypes/engine/?best`.

## The recipe

Roughly in the order of what each saved. The code is in `prototypes/push/` unless named.

1. **Sort the blossom nearest first by the real eye**, with a counting sort on the card into 1,024 distance buckets, for the straight and the mirrored view: 0.03 ms, and the blossom under the crown went from 1.82 to 0.58 (`sort.js`).
2. **One multisampled picture for everything near**, piano, player and tree, with the sway in the vertex shader. It saves the clears, copies and mixing between layers, 0.3 ms with the next one (`near.js`).
3. **Finish straight onto the canvas**, and read multisampled depth where it is, without copies.
4. **Small colour, averaged by the sky and water pass itself** instead of the card's own resolve: up to 0.4 ms. `rgb10a2unorm` with the curve `sqrt(c / (1 + c))` in silence, its two spare bits saying empty, solid or tree. `rg11b10ufloat` plus the light facts while music lights the tree (`compose.js`).
5. **Depth first for blossom and wood**, then shade with an equal test and no discard. Mark positions `@invariant`.
6. **Trim each blossom tile to a box** round its cut-out. An octagon loses to the extra corners.
7. **Sky and water work out only what a 2x2 block shows.** Stop where the near picture covers the whole block. Letting single pixels stop breaks their neighbours' choice of mip level.
8. **Models in groups in space**, skipped on the CPU when off screen (`groups.js`).
9. **Stems, creatures and sparks in the same pass as the sky**, trimmed to where they add something (`loose.js`). Keep that pass's depth, or petals show through the tree.
10. **The mirror image with its own depth pass**, samples averaged by the water, drawn only under the horizon and not at all when no water shows.
11. **The light grid finds the lamps near each block first** and skips blocks without tree (`grid.js`).
12. **Glow with four look-ups** instead of sixteen, with 0.7% more flicker.
13. **Wood that dissolves near the eye drops samples, not whole pixels**, both moving and parked. Otherwise dots show over the trunk, and stopping the camera flashes for a frame.

## What lost

| Idea | Why |
| --- | --- |
| Temporal AA instead of 4x samples | 0.65 ms faster under the crown, but fades twigs and softens petals |
| Carrying the last picture over by its depth | Costs 0.38 to save at most 0.42, and tears branches |
| Keeping the sky as a layer | Saves 0.04 |
| Culling hidden blossom | Saves at most 0.06 before its own cost: cut-out blossom hides little |
| Flat pictures of the tree from many directions | 340 MB or more, and no help under the crown |
| Sifting triangles in compute | The sift costs what it saves, 0.24 to 0.29 |
| Splitting models by the way they face | Breaks up shared corners: 0.06 to 0.3 dearer |
| Solid blossom middles first | 0.1 to 0.2 dearer |
| Averaging samples after the tone curve | Darker, and farther from the parked picture |
| Haze at corners, smaller vertices, 16-bit arithmetic, one indexed blossom mesh, sending the wood once a view | No gain on this card |

## What limits this card

- Corners: about 4 triangles a nanosecond, whatever they carry.
- Memory: reading one sample of a multisampled picture costs about as much as reading four.
- The gaps between passes. The card's own resolve hides there, so timing passes alone misses it.

## Measuring tools

In the prototype's worktree, with its dev server running:

| Command | What it does |
| --- | --- |
| `node prototypes/push/time.mjs "best" above,crown [every] [gaps] [awake\|playing]` | Times sets of switches from `sets.json`, about 1.6 s each. `every` prints each pass |
| `node prototypes/push/same.mjs <folder> "a,b" <view> [awake]` | Draws the same instant under each set and prints how far apart they are, with a control |
| `node prototypes/camera/baseline.mjs free` | Today's app and the prototype in nine situations. `capped` for the screen's own rate, `QUERY=best NAME=best` for the best set |
| `node prototypes/camera/film.mjs <folder> crown turn keep=24` | Exact frames drawn mid-move, in both versions |
| `OUT=<folder> node prototypes/push/halt.mjs best` | How a stop settles, frame by frame |
| `node prototypes/push/first.mjs`, `load.mjs` | Stalls from shaders built late; where loading spends its time |

They time the prototype and Horizon only. For the app itself, see [Measuring](push.md#measuring) on the push's page.

## What would reopen this

A profile of the whole app in which a moving frame is the dearest thing.
