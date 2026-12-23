# The push

Closed on 23 December 2026 with the owner's approval.

**The goal** was no frame above 6.06 ms, the screen's 165 Hz, on this RX 6600 XT at 2560x1440 and high quality, with today's look and no added latency.

## Result

GPU ms with the camera turning at the opening view, averages with the slowest 1% behind them. "First" is `817282d`, before any speed work. "Hand-tuned" is `7c10712`, where each Scene had its own speed work. "Now" is `4d85c61`, where the engine does it.

| | First | Hand-tuned | Now |
| --- | --- | --- | --- |
| Winter, silent | 12.5 | 4.99 (5.76) | **4.66** (5.26) |
| Winter, awake | 14.4 | 6.03 (6.9) | **5.67** (6.4) |
| After Hours, silent | 9.0 | 3.78 (4.24) | **3.40** (3.81) |
| After Hours, awake | 11.8 | 5.66 (6.50) | **4.53** (5.07) |
| Horizon, silent | 2.26 | 2.29 (2.65) | **2.19** (2.53) |
| Horizon, awake | 2.77 | 2.77 (3.07) | **2.61** (2.98) |

| | Hand-tuned | Now |
| --- | --- | --- |
| Dearest moment while waking: Winter / After Hours / Horizon | 6.21 / 5.73 / 3.18 | 5.92 / 4.92 / 3.14 |
| Awake, camera still | 6.22 / 5.43 / 1.62 | **3.71 / 2.33 / 1.48** |
| From the seat, silent, turning | 3.09 / 3.06 / 4.49 | 2.99 / **2.38 / 3.73** |

Conditions: finished builds timed in turns, frame limit off, one whole swing of the camera. "First" was timed for shorter, and its awake figures are too low because the app was drawing fewer pixels. The CPU takes 0.02 to 0.2 ms a frame more than hand-tuned, at most about 0.9.

**Where it misses the goal:** Winter awake, in its slowest 1% while turning (6.4), and in the first frame after the camera stops (6.3 to 6.9). The owner accepted that. What is left there is mostly Winter's own aurora, snowfield and needles, about 1 ms each.

## What won

The structure's own gains are in [How the engine is structured](architecture.md). These came first, one Scene at a time:

- **Depth first, then shading with an equal test:** Winter 12.9 to 7.1 ms. Alpha to coverage moved into the depth pass as a sample mask. This card steps up the number of samples at 16 levels of alpha, with a different offset for each of four neighbouring pixels.
- **A light map for the room** (`unfold.ts`): After Hours 10.1 to 3.8 ms. The cove's light is a second map at half size that keeps a direction, so bumps still show. Both take 56 MB.
- **The sharpest picture filter only on the ice:** 6.4 to 5.3 ms.
- **Snow with small triangles only where it bends** (`snow.ts`): 6.95 to 6.4 ms. Tiny triangles make the card shade the same pixel several times.
- **A compute pass that works out each column of the aurora once,** and a third as many columns.
- **Work out snow, ice, crumbs and the sunbeam only where they show.**

**A light map has to join corners at the same place, and fill empty texels from their neighbours.** The first one drew thin dark streaks while its average difference was only 0.1 of 255. Enlarge the pictures, because an average hides thin lines.

## What lost

| Idea | Why |
| --- | --- |
| The depth pass earlier in the frame, so it overlaps the aurora and the mirror | Within 0.05 ms |
| Rocks in the depth pass | No gain |
| A colour format of 4 bytes instead of 8 | 3% |
| Working out the texels that the light map missed exactly, for each pixel | Right picture, but 1 ms |
| Fewer triangles for the spruces and the sakura | At 4 mm the spruces' snow keeps 98% of its triangles. The sakura keeps 79% at 2 mm |

[Moving the camera](moving-the-camera.md#what-lost) has Horizon's list.

## What could still save time

None of these was measured to reach 5% of a frame, or each serves one Scene only:

- After Hours at rest draws all its glass and rain for every picture, 1.6 ms. The rain could run at about 20 pictures a second.
- Winter and After Hours repaint the whole screen for what moves, where Horizon draws a small picture. Not measured.
- Redraw only the part of the ice where the reflection moves.
- Creatures and sparks mirrored in Horizon's water: 0.14 to 0.34 ms.
- Winter's needles sorted front to back for eight directions, made while loading.
- A small position buffer of its own for After Hours' depth pass.
- The smaller copies of the reflection made in a compute pass.
- The aurora drawn into something smaller than a multisampled picture.
- Loading: laying the snow, reading the spruces and sorting the piano's triangles take 70 to 180 ms each on the drawing worker.
- WebAssembly for the CPU side. In the prototype the piano's action and the music's logic took 0.08 of 0.22 ms a frame. Rust with SIMD did the matrix work 6 times faster. The rest was mostly calls to WebGPU, which WebAssembly can't make faster.
- After Hours, loading: the backs of surfaces, the brass's table and the Pianist could read stored light as the WebGL2 fallback does. It cut compiling there to a third. Not measured in WebGPU.

**What would reopen the push:** a new Scene that misses the goal, a slower graphics card that matters, or a profile where a shared pass is the dearest thing.

## Measuring

In the `engine` worktree, against `npx vite --port 5311`:

- `node tools/profile-scenes.mjs [scene...]` times each pass, silent, playing and awake, parked and turning. `ONLY="silent, turning"` keeps one situation. `WITHOUT="needles;bark,settled"` times it again without those fragment shaders and counts triangles.
- `AGAINST=<url> URL=<url>` in front of it compares two finished builds in the order other, this, this, other.
- `AGAINST=<url> URL=<url> node tools/load-scenes.mjs <scene...>` times the first load with an empty shader cache. Single runs differ by up to a second.
- `node tools/fixed-shots.mjs <folder> [scene...]` photographs 20 fixed instants with a frozen clock. Winter needs `WITHOUT=drifting,mirrored`, which leaves out its snowflakes. Horizon matches only while silent, because its creatures swim elsewhere in every run.

`prototypes/notebook/compare/compare.sh` on `engine-prototype` serves two builds, runs a command against them and logs what else used the card.

**How far to trust a number:** over a whole swing of the camera, clean runs of one build usually agree within 0.1 ms. Awake or waking they can differ by up to 0.5, so repeat those. Before 23 December 2026 the tool timed a quarter of the swing, and they differed by up to 13%. The owner's Chrome playing a video can turn 5.7 ms into 7.1, and the live site in a tab turned 7 into 18.
