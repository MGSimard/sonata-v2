# Engine notebook

What we know about Sonata's own engine, and what comes next. The `sonata-lab` skill describes how the work goes.

## What it is for

Most of a Sonata frame never changes. The camera is usually parked while someone plays, and only the keys, hands, Stems, particles and the light they give off move. Three.js redrew everything in every frame, because it is built for any app. An engine built for Sonata alone doesn't have to.

- **The intent is the spec.** What carries over is what Sonata is: why someone would want to play in each Scene, the piano and the Pianist, the build toward awakening, focus mode, Transpose and Stray notes. How any of it is built stays open.
- **Speed has no number to stop at.** Keep going after a number looks good. The amount of work doesn't matter.

It began as [issue #20](https://github.com/MGSimard/sonata-v2/issues/20), closed on 23 December 2026. The issue keeps the first brainstorm and a reading list of about 180 links. What was read of it is judged in the reading notes on [structure](architecture-reading.md) and [camera movement](moving-the-camera-reading.md).

## Where it stands

**The engine is whole and its push is closed.** The owner approved the result on 23 December 2026. It draws every Scene, and Three.js and the old renderer are gone from the project. It went live on 23 December 2026 as `5f9096a` on `master`, with the WebGL2 fallback. The code is `src/render/`. The last version of the old app is `bae9e80`.

**Next action:** clean up the other work that is still open, and get the engine stable. The WebGL2 fallback is done: the owner tried it on 23 December 2026, and it works, looks good and is faster than the old app. See [Browsers without WebGPU](#browsers-without-webgpu).

**After that:** accurate benchmarks and optimization on desktop, large and small, then weighing another language for the CPU side. Phones come once desktop is as fast as it gets.

## What the owner decided

23 December 2026:

- Models are not the engine's business: no thinning the files, no removing twigs or hidden triangles. The engine may draw a coarser version when nobody can see the difference.
- Speed work goes into the engine, not into one Scene.
- Phones wait until desktop is as fast as it gets, because what makes desktop faster reaches them too. Safari 18 is not a target. Don't bring up either one before the owner does.
- Nothing may add a frame of latency, and today's look is the floor.
- Drawing at 75% size while the camera moves is set aside.
- The engine is written in TypeScript. Another language, such as Rust or zerolang through WebAssembly, is a port to weigh at the end.
- When the owner's own use of the graphics card spoils a measurement, tell them and wait. Never skip the measurement.
- Browsers without WebGPU get the whole Scene in WebGL2. It loads only there, has to look good on its own rather than match pixel by pixel, and is built whole and rough first, then patched.

## Different from the old app

- Horizon and After Hours: the faint edge on the piano's metal and felt doesn't grow as the playing gets livelier.
- Winter: the aurora's bright rays and the moon's dark patches fall in other places, because `fract(sin(n) * 43758.5)` rounds differently in WebGPU.
- Winter: snowflakes are drawn over the glow instead of under it.
- Winter: with the camera parked, outlines are smoother and the dots in the trees are gone.
- After Hours: a few books and records get another colour, and the raindrops and dust sit elsewhere.
- After Hours: the grey-green tint under the keys stops at the slab they rest on.
- After Hours: the plaster in the lit corner beside the piano's lid is slightly grainier.

## Tools

Against `npx vite --port 5311`:

- `node tools/engine-shots.mjs <folder> [name] [port]` takes five pictures in about 15 seconds and prints any shader error.
- `node tools/engine-playing.mjs <folder> [name] [close] [port]` shows the Pianist at rest, in chords, with sustain, and while the camera turns.
- `SCENE=winter` or `SCENE=after-hours` in front of either takes that Scene.
- `node tools/engine-check.mjs <folder> wake|change|aurora|sunrise [name] [port]` wakes the tree, resizes and changes Scene and quality, or plays up to the aurora or through the sunrise.
- `node tools/engine-loading.mjs <port>` times loading and changing Scenes, on a production build only.
- The [push](push.md#measuring) lists the tools that time frames and compare pictures.

To see the app as it was before the engine, build `bae9e80`.

## Loading and changing Scenes

One worker, one graphics device and one piano stay for the whole visit, and only the Scene around them changes. `gpu.shelf()` gives a Scene its own place for textures and buffers, and clearing it frees them all. Memory stayed between 560 and 660 MB over a dozen changes.

Milliseconds to the first picture, one run each on 23 December 2026, production build, before the push:

| | Old app | Engine |
| --- | --- | --- |
| First visit: Horizon / Winter / After Hours | 4115 / 4381 / 8973 | 2776 / 3180 / 3943 |
| Browser restarted: Horizon / Winter / After Hours | 2378 / 1627 / 6008 | 1985 / 1784 / 1370 |
| Changing to Winter / After Hours / back to Horizon | 3697 / 8436 / 2033 | 1074 / 1855 / 1423 |

- **Prepare everything while the browser opens the card.** Only the uploads wait for it.
- **Build at most as many shaders at once as there are processor threads, less four.** Chrome compiles the page's own shaders in the same line, and the page stands still while they wait: 504 ms without the limit, 193 with it.
- **Hang each picture on the card the moment it is decoded, and wait for the card before the first frame.** Otherwise the page froze for 300 to 800 ms just after the Scene appeared.
- **Build every shader at load.** Built when first drawn, they stalled the first camera move for 245 ms.
- **Let at most 3 frames wait for the card.** Without that, 4 starts in 10 lost the graphics device with the frame limit off.
- **The standstill that is left at first load,** up to a second, is Chrome compiling shaders for the interface's gradients. `App.tsx` draws the interface unseen while the Scene loads, on purpose, so that Play answers at once.

If Horizon's tree changes, the engine needs its own way to retake the six pictures of it that the piano mirrors (`public/grove/`). The old script is readable at `8c778bd`.

## Browsers without WebGPU

Every Scene has a WebGL2 version. The owner tried the first three on 23 December 2026 and they work for them.

**How it works.** `src/render/webgl/` stands in for the part of WebGPU that the engine uses, under 40 calls, so the engine and its Scenes run on it unchanged. `openGpu` loads it only in Firefox and when the browser offers no WebGPU card. A new Scene only has to be listed in `tools/webgl/collect.ts`.

- **Shaders** are translated by every build and by the dev server, through a Vite plugin (`tools/webgl/shaders.ts`), so they can't go out of date. It collects every shader the Scenes ask for, rewrites what WebGL2 lacks (`tools/webgl/adapt.ts`) and has naga translate the rest. naga is a 1.3 MB WebAssembly file that never reaches visitors, and Rust is only needed to change it. A shader without a WebGL2 version stops the build and fails a test, and so do two shaders that differ only in a number. It adds about 3 s to a build.
- **Storage buffers** become pictures of whole numbers. **Multisampled pictures** arrive already averaged. **Sample masks** become an alpha that the card turns into samples. **Compute** draws into slices, except the blossom's sort, which runs on the CPU.

**How close it is.** At the same instants (`GPU=none node tools/fixed-shots.mjs`), pictures differ from WebGPU by this much of 255 on average:

| | Silent | Awake |
| --- | --- | --- |
| After Hours | 0.08 | 0.15 |
| Horizon | 0.39 | 5.8, but two runs of the same version already differ by 3.8 |
| Winter | 0.39 | 1.3, where the aurora's rays fall elsewhere |

**Speed**, frames a second without a limit at 2560×1440, production builds, mean over one whole 5 s swing of the camera:

| | Turning, old app / fallback | Turning and playing, old app / fallback |
| --- | --- | --- |
| Horizon | 237 / 303 | 161 / 225 |
| Winter | 110 / 128 and 138 | 96 / 104 and 106 |
| After Hours | 97 / 262 | 91 / 241 |

Rough: one or two runs each. Only After Hours was timed on a card known to be free. The owner closed this on 23 December 2026: the fallback is faster, so don't time it again. Runs that the owner's Chrome clearly spoiled, at 80% of the card, are left out. An earlier reading of Winter had the fallback at half the old app's speed: it had read random slices of the swing. In the dev server the fallback gave 45 to 90% of WebGPU's frames.

**Download:** 822 kB, 137 kB with gzip, only for Firefox and browsers without WebGPU. It was 402 kB before each piece of shader code was stored once. The normal app didn't grow.

**Loading**, milliseconds to the first picture on a first visit and on a return, Chrome without WebGPU, dev server at 1920×1080: Horizon 3409 / 2212, Winter 3398 / 1951, After Hours 6627 / 2739. Firefox 162 with WebGPU off takes about 7 to 8 s for Horizon and Winter and 21 s for After Hours, where the old app takes 35 s. Firefox compiles one shader at a time.

**Tried in real old browsers**, production build on this computer:

| | Frames a second | Loading, in seconds |
| --- | --- | --- |
| Chrome 109, 1600×900 | Horizon 52, Winter 60, After Hours 60 | 5.7, 3.6, 9.5 (old app's Horizon 8.4) |
| Firefox 115, 1366×683 | 57, 60, 76 | 11.7, 10.9, 28.8 |
| Safari 18.2's engine, Windows build | 23, 13, 20 (old app's Horizon 23) | 6.6 for Horizon (old app 9.2) |

The Safari build has no sound and no drawing off the main thread, so both were faked. It shows that Safari's engine takes the shaders, and nothing about Safari's own speed or worker.

**What is known to be left:**

- In Chrome 109 the Overlay piano has no keys, in the old app too: `piano.css` uses `round()`, which came with Chrome 125, and `color-mix()`, which came with 111. The build promises Chrome 120.

**Learned on the way:**

- **Compile time follows how much light a shader works out from scratch.** After Hours went from 12 s to 6.7 in Chrome and from 43 to 21 in Firefox, in the fallback only (`ALONE` in `adapt.ts`). Each surface held the cove's light and its shadows for a back that is seldom seen, and takes them from the map of its front now: 1138 to 335 ms. The table inside the brass's reflection takes them from the brass: 3952 to 1110. The Pianist reads the grid of light that the piano reads: 2014 to 790. Against WebGPU the pictures still differ by at most 0.34 of 255.
- Fewer reflections in the brass's loop changed nothing. Compile each variant alone in a fresh browser before believing a cause, and check that the variant's text really changed, because the browser answers a shader it knows in 17 ms.
- Run the project's tests before every commit. The first commit of the fallback broke 4 of them for a few hours.
- To time a Scene, swing the camera by the clock, average a whole swing, and count every program on the card, "high priority 3D" included. Other chats run browsers too.
- Never ask Firefox whether a shader is ready before a fence says so. Asking blocks the drawing worker, and then the tree's own worker never answered in 4 loads of 5.

**Who they are,** from caniuse's worldwide figures of 17 December 2026, counting only browsers that the old app can run in:

| | No WebGPU | Depends on the machine |
| --- | --- | --- |
| Computers | 7.6%: Chrome 109 and other old versions 3.7, Safari 18 and older 2.3, old Firefox 1.5 | 9.3%: Safari 26 and newer on macOS before 26, and Firefox on Linux or an Intel Mac |
| Phones and tablets | 6.1%: iOS 18 and older 4.4, UC Browser 0.9, Firefox for Android 0.6 | |

Most of the second column does have WebGPU. Chrome on Linux counts as having it, but only has it with some cards.

**For the phone phase:** asking for `featureLevel: "compatibility"` reaches older Android phones since Chrome 146, with fewer features. The same limits may stop some of our shaders. Not tried.

**To see it:** open `/?webgl` on the dev server. `GPU=none` does the same for `engine-shots`, `engine-check` and `fixed-shots`. Chrome's `--disable-features=WebGPU` doesn't switch WebGPU off.

## Firefox

Firefox has WebGPU, but gets the WebGL2 version above since 24 December 2026. The owner saw the Scene flash black while playing Winter Clearing, mostly when frames were dropped.

**Two causes, both in Firefox 162's WebGPU:**

- **A new size empties the canvas,** and every step of the automatic resolution gave it one. In recordings of the window's real pixels, 12 of 13 steps flashed black. See "Never resize the canvas for speed" in [architecture.md](architecture.md).
- **It shows a picture before the card has drawn it.** What is seen is whatever that texture held before: an older picture, a few frames back, or black when the texture is new. Black came about once in 40 long stalls, and older pictures in up to 28 of 100. Clearing the canvas to white still gave black, so it was never our own picture.

**WebGPU against WebGL2 in Firefox 162,** Winter at 2560×1440 while playing, recorded from the window, one run of 4 to 10 s each. Under load, a second program kept the card busy and the resolution changed twice a second:

| | WebGPU | WebGL2 |
| --- | --- | --- |
| Pictures a second, card free | 37 | 125 |
| Pictures a second, under load | 23 | 29 |
| Waits of over 80 ms, card free | 27 in 7 s | 0 |
| Older pictures shown again | 6 of 294 | 0 of 548 |
| Black | none in this run, seen in others | none, with 20 changes of resolution and 9 of the window's size |

Firefox 162 only looks every 100 ms whether the card is done, which is where the waits come from ([bug 1870699](https://bugzilla.mozilla.org/show_bug.cgi?id=1870699)).

**What it costs is loading.** Seconds to the first picture, production build, Firefox 162 without a window, first visit and return: Winter 5.8 / 5.8, Horizon 5.8 / 6.0, After Hours 18.5 / 19.3. Firefox keeps nothing it compiled for the next visit. In the dev server, Winter took 9.2 with WebGL2 and 8.3 with WebGPU. After Hours was never timed there with WebGPU.

**Tried and rejected, all with WebGPU:**

- Copying the finished picture to the canvas, or not clearing it first: older pictures still came back.
- Only handing over pictures that the card has finished: no older pictures, but 17 frames a second fell to 4.
- `queue.submit([])` when three frames wait, which makes Firefox look at once: 33 to 43 frames a second in one test, 37 to 39 in another, and the flashes stay.

**When to try WebGPU again:** bug 1870699 was fixed on 21 December 2026, for a version after 162. With it, handing over only finished pictures may be fast enough. Take the Firefox line out of `openWebGpu`, and record the window's own pixels (`ffmpeg`'s `gfxcapture`), because the page can't see the flashes itself.

## Where the work lives

- **The engine** is on `master` and live. Every push to `master` goes live.
- **The prototype** is on the local branch `engine-prototype`, in the worktree that `git worktree list` shows. It is full of lab switches.
- **The full notebook,** from before it was cut down, is on `engine-prototype` in `prototypes/notebook/`, with every measurement and rejected attempt.

## Pages

| Page | What it holds |
| --- | --- |
| [How the engine is structured](architecture.md) | What a Scene hands over, the rules the engine draws by, and what was left out |
| [The push](push.md) | Final numbers, what won, what lost, what could still save time, and how to measure |
| [Moving the camera](moving-the-camera.md) | Horizon's recipe for a moving frame, and what lost |
| [Structure sources](architecture-reading.md), [camera sources](moving-the-camera-reading.md) | What each source claims |
