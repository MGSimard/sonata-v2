# Sonata V2 roadmap

**[The open grand](https://github.com/MGSimard/sonata-v2/issues/4) has been accepted locally.** The seated pose is approved. Further hand animation polish is deferred. Development stays local until the owner requests deployment.

| Work | Status | Where to resume |
| --- | --- | --- |
| Audio and graphics prototypes, playable test Scene | Accepted locally, merged into master | [Closed spec #1](https://github.com/MGSimard/sonata-v2/issues/1) and its measurement comments |
| Wooden mannequin | Implemented, hand polish deferred | [Spec #2](https://github.com/MGSimard/sonata-v2/issues/2) |
| Sheet reader and collections | Accepted locally, merged into master | [Closed spec #3](https://github.com/MGSimard/sonata-v2/issues/3) |
| Open grand piano | Accepted locally | [Spec #4](https://github.com/MGSimard/sonata-v2/issues/4) |
| Bright, Mellow and Felt Soundfonts | Accepted locally, merged into master | [Spec #5](https://github.com/MGSimard/sonata-v2/issues/5) |
| Infinite Horizon Scene | Accepted locally, the default and only Scene | [Infinite Horizon](#infinite-horizon) |
| Interface redesign | Typefaces settled, glass provisional, top bar next | [Interface](docs/interface.md) |
| More Scenes, a Scene choice and room sound | Direction agreed, details open | [Remaining work](#remaining-work) |
| Metadata, link previews, icons and manifest | Done locally; check the previews again once the site is live | [Issue #8](https://github.com/MGSimard/sonata-v2/issues/8) |
| Cloudflare Workers | Configured with `cf`; Workers Builds not connected yet | [Deployment](#deployment) |

Issue numbers do not set the order of later work.

## How to resume

Read the relevant GitHub spec, the [glossary](GLOSSARY.md) and the [architecture decisions](docs/adr/). The [brainstorm](BRAINSTORM.md) preserves the original requirements, ideas and alternatives. Its checkboxes do not track completion. Use the current roadmap for scope changes since the original discussion.

For a local session, run `pnpm dev`. To inspect a production build locally, run `pnpm build` followed by `pnpm preview`. Use `pnpm test` for the behavior suite. Keep the roadmap and linked specs current as milestones land.

## Accepted baseline

The owner accepted the local playing experience and will flag issues during development. The following work is on master through `048d503`. Closing #1 left deployment and some hardware checks outstanding.

- **Startup.** Loading progress, retry, fullscreen and windowed play. Ignore input until ready. Warn about browser shortcuts and provide a windowed alternative.
- **Playing.** All 88 keys by physical position. At zero Transpose, 1 through M cover C2 to C7. Shift plays the sharp above a key, or the key's own note where there is none. CTRL or the rebindable backquote reaches Stray notes. Transpose spans −15 to +12. Held notes retain their pitch. Layout detection has a manual fallback.
- **Pedal and volume.** Hold and toggle modes. Losing focus releases physical inputs and preserves toggled or on-screen sustain. The numeric volume control spans 0–200%, defaults to 80% and uses squared gain. The limiter can compress dense chords at high settings.
- **Audio.** The owner chose Accurate-Salamander 6.3, layer 10, with per-key tuning and gain. Trimmed FLAC samples decode before play, with a smaller phone set. Native Web Audio schedules notes, fades releases and steals the least audible voice. A zero-lookahead AudioWorklet limiter protects the output.
- **Scene.** Live orbit and zoom, and a first-person view that hides the character. Both keyboards react to physical holds. The optional Overlay piano supports mouse, multitouch, sliding and navigation across the keyboard. Low, Medium and High settings and adaptive resolution control rendering cost.
- **Stems.** Press and release timestamps determine length. Pedal sustain never extends a Stem. Each Scene can change the appearance and motion.
- **Interface.** Browser-local settings, rebindable controls, credits and an optional performance readout.

## Engineering constraints and evidence

- Vite and TypeScript. Keep input and audio scheduling on the main thread. The playing engine emits timestamped events to audio, graphics and the Overlay piano. Keep Solid 2 and ui-sdk in the HTML/CSS interface. Draw with Three.js and WebGL2 in an OffscreenCanvas worker. See ADRs 0003–0007 and 0009.
- Prioritize note responsiveness. [ADR 0001](docs/adr/0001-performance-targets-are-a-north-star.md) defines the simultaneous p99 check with 20 held keys and 200 visible Stems at 2560×1440 on a Ryzen 5 3600 and RX 6600 XT with wired audio. Aim for 1 ms each on CPU and GPU and near-zero delay. Investigate frame costs above 3.33 ms or note delay at or above 20 ms. Display refresh limits visible FPS. The owner decides by feel.
- [Audio prototype](https://github.com/MGSimard/sonata-v2/issues/1#issuecomment-7731000727) measured roughly 48–51 ms typical in Chrome and 39–40 ms in Firefox to the Windows mixer on the wireless headset setup. These measurements do not establish wired p99. Track decoded memory separately from download size.
- [Graphics prototype](https://github.com/MGSimard/sonata-v2/issues/1#issuecomment-7732101640) measured Three.js GPU time around 0.62 ms median and 2.6 ms p99. OGL saved about 0.02 ms of drawing code time. Repeat the passage as real assets replace placeholders. The local archive tags are `archive/prototype-audio` and `archive/prototype-graphics`.
- At acceptance, 66 tests passed and the production build succeeded. Chrome, Edge, Firefox and emulated touch were exercised. Still check wired latency, real phones and tablets, Safari 17+, and actual fullscreen CTRL+T and CTRL+W capture in the integrated app. Maintain coverage of all core playing rules.

## Remaining work

### Mannequin

The supplied [Manniquin by Lluc Guardiolaa](https://sketchfab.com/3d-models/manniquin-babe04dee6364b3a919abe60ead0724b) uses rigid parts attached to joints. Neither source GLB binds meshes to its declared skin. The runtime files and CC BY-NC 4.0 credit live in `public/mannequin/`. To regenerate them, put the original 1K GLB in `assets/character/glb/1k.glb` and run `node tools/prepare-mannequin.mjs`. The ignored source is only needed for regeneration.

The graphics worker blends a six-second sway with a 4.5-second lean and a delayed head movement. The elbows follow the shoulders as the hands lift and flex independently over the middle register. Individual pitches do not steer the hands. The first press builds motion over 1.5 seconds. After the last release the motion continues for 2.5 seconds, then fades to idle over three seconds. First person hides the whole figure.

The 1K wood texture looked similar to 4K at close orbit. The complete 1K runtime model downloads about 891 KB before HTTP compression. Allow roughly 5.33 MiB for an RGBA8 texture with mipmaps (4K would take 85.33 MiB), plus 244 KiB of geometry buffers. These estimates exclude driver and browser overhead.

Before the independent hand movement was added, in a local headless Chrome run on the RX 6600 XT at fixed 2560×1440 High, 20 held keys and 60 replacements per second kept about 200 Stems visible. Capsule and animated 1K p99 drawing times were respectively 0.44 and 0.94 ms CPU, 2.19 and 2.23 ms GPU. Both browser delay estimates were about 51.85 ms p99 with scripted note events and silent gain. This comparison does not establish physical keyboard or wired output latency.

### Sheets

One floating panel holds the collection, the reader and the editor, between the controls and the Overlay piano. It docks on phones. On computers a Sheet can pop out into its own window. The piano stays playable except while a text field has focus. Spec #3 has the settled behavior.

To add a Preset, copy `collection/_template.md` and name the copy after the song. The details go between the `---` lines and everything below is the notes, kept as written. Sheets exported from Sonata (`.json`) can go in the same folder. The build leaves out files starting with `_` and stops at an invalid one, naming it. The repository is public, so check that a transcription may be shared before committing it.

Sheets write a Stray note as `_s` and show it as an underlined s. The Overlay piano labels are underlined too. A `^` is Shift+6.

Still open: the owner's Presets, adjusting the notation if it proves ambiguous, and showing Sheets in other keyboard layouts.

### Soundfonts

Grand is the default. The owner chose Bright (VCSL's close-miked Steinway B), Mellow (Noct-Salamander 6.3, layer 7) and Felt (Tom Guder's Fuchs & Möhr upright) by ear from eight candidates. All are dry. Room sound comes later from its own switch.

Settings holds the picker and the choice is remembered. Only the chosen Soundfont is downloaded. The current one stays until the new one is complete, while presses are ignored and progress is shown. If a switch fails it stays, with a retry. If the saved one fails at startup, Sonata offers Grand.

Run `python -I tools/prepare-soundfonts.py` to rebuild the three. It downloads pinned recordings into `assets/soundfonts/source/`, checks them, matches each key's loudness to Grand and corrects clear tuning errors. `tools/prepare-grand.py` still builds Grand.

| | Download, full / phone | Decoded, full / phone |
| --- | --- | --- |
| Grand | 15.0 / 4.3 MB | 163 / 45 MB |
| Bright | 18.3 / 6.5 MB | 173 / 62 MB |
| Mellow | 15.7 / 4.5 MB | 151 / 45 MB |
| Felt | 15.5 / 5.6 MB | 134 / 52 MB |

Note delay is the same for all four, about 52 ms p95 in Chrome and 42 ms in Firefox in a local headless run. Twenty notes at once at the default 80% volume peak at -7.3 dB or lower, clear of the limiter. At 200% the limiter acts on all four.

Still open: trimming Bright and Felt for phones, and checking real phones and tablets.

### Final piano

Sonata uses [tevy's Grand Piano v1](https://tevy.dev/models/grand-piano) under CC0 1.0. The piano and padded bench fit the approved pose. The lid stays open and opaque throughout orbit. First person hides the figure and widens the view on narrow screens. The GPU moves all 88 keys independently and the right pedal follows sustain.

The prepared files and credit live in `public/piano/`. To regenerate, save the [original LOD0 GLB](https://tevy.dev/models/grand-piano/v1/lod0.glb) as `assets/piano/tevy.glb`, install the project dependencies and run `node tools/prepare-piano.mjs` with ffmpeg on PATH. The script verifies the source SHA-256, removes the stand, pairs the key pieces and combines the geometry into one draw. Decoding the original Meshopt and Basis data happens offline.

Low, Medium and High load about 1.17, 1.21 and 1.34 MB respectively before HTTP compression, including a shared 1.15 MB geometry buffer. The 512, 1024 and 2048 px colour maps use roughly 1.33, 5.33 and 21.33 MiB respectively as RGBA8 with mipmaps, excluding driver and browser overhead. Low draws fewer strings. Higher settings add detail to the static reflections.

On the RX 6600 XT in headless Chrome 158 at fixed 2560x1440 High, the box and open grand measured 0.465 and 0.440 ms CPU p99, 2.374 and 2.488 ms GPU p99. Both used the animated mannequin, default orbit, 20 held keys and 60 replacements per second for about 200 visible Stems. The browser delay estimate was about 51.73 ms p99 in both runs with silent gain and scripted input. This exceeds the ADR 0001 target. Wired output latency remains unverified.

### Scenes and room sound

The owner had the original test Scene deleted, so Infinite Horizon opens for everyone. Once a second Scene exists, let players choose in Settings and remember it locally. Each has its own lighting, atmosphere, Stem treatment and [Transpose object](docs/interface.md#overlay-piano). Bake static lighting where possible. Background sound has its own switch in Settings. A light room reverb switch is still to come. Mix reverb alongside the direct piano signal so the attack stays immediate. Tune the room effect without overwhelming the chosen Soundfont.

A winter or snow Scene is required. The brainstorm also explores sakura hills, underground spaces, a moon vista, a pavilion, forest, brutalism and a jazz lounge. Choose and prototype each Scene separately. The other Scenes and their visual designs remain open.

#### Infinite Horizon

A painted twilight sky over still water, with a low sun, a cherry tree and the piano. Dragging up tilts the view past the horizon to the sky overhead.

- **Sky.** Six painted cube faces in `public/horizon/`, made from generated images, with faint wisps drifting over them. To regenerate, put the five source paintings in `assets/infinite-horizon/cube/` as `0.png` to `4.png` and run `node tools/prepare-horizon.mjs` with ffmpeg on PATH. The faces download about 1.14 MB.
- **Reflected tree.** Six photographs of the sakura in `public/grove/`, about 0.25 MB, which the piano and the player mirror. Make them again whenever the tree changes: start the dev server and run `node tools/prepare-grove.mjs`.
- **Water.** A second camera draws the reflected piano, figure, tree and Stems. Each note sends a faint ring through the reflection, and the water is still otherwise.
- **Light.** The sun is far brighter than white. `glare.ts` draws the Scene in high dynamic range and spills that light over the edges of whatever stands in front of it, with a ceiling that keeps silhouettes readable. `atmosphere.ts` holds the sun's direction and the haze shared by every object.
- **Tree.** Built in code as one mesh, about 9 m from the piano. It fades when it would hide the piano.
- **Ambience.** Wind, leaves, water and the awakening, all generated in `src/audio/ambience.ts`. It follows the player's position and shares the piano's volume. It uses about 12% of one processor core on the owner's machine, almost all of it reverb. Phones are untested.

In headless Chrome on the owner's machine at 2560x1440 with 20 held keys and constant replacements, the slowest 1% of frames in one second took 5.9 ms GPU on High, 5.4 on Medium and 4.2 on Low, with 1.1 to 1.5 ms CPU. The display still reached 165 frames per second and note delay was unchanged. This is above the 3.33 ms that calls for investigation in ADR 0001. The owner deferred optimization.

The notes and the ambience are approved. Still open: shading across the whole Scene, described in the [creative direction](docs/scenes/infinite-horizon.md). Optimization comes after the design is approved.

### Deployment

Sonata is a static Worker named `sonata`, configured in `cloudflare.config.ts` for the Cloudflare CLI (`cf`), as mgs-nexus is. There is no Worker script: Vite builds `dist/`, and `public/_headers` sets the headers. The configuration attaches `sonata.mgsimard.dev` on deploy and turns off `workers.dev` and preview URLs. `pnpm exec cf deploy ./dist --dry-run` checks a build without uploading it.

When the owner is ready, connect `MGSimard/sonata-v2` to the `sonata` Worker in [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/), which builds and deploys each push to master:

| Workers Builds setting | Value |
| --- | --- |
| Production branch | `master` |
| Preview builds | Disabled |
| Root directory | Repository root |
| Build variable | `NODE_VERSION=26` |
| Build command | `pnpm build` |
| Deploy command | `pnpm exec cf deploy ./dist` |

Then verify loading, caching, performance and the link previews on the live site. Keep raw assets outside Git and commit optimized runtime files with credits. Reconsider R2 only if needed.

## Boundaries

- Non-commercial project. [ADR 0002](docs/adr/0002-non-commercial-assets-are-allowed.md) permits non-commercial assets and requires in-app credit where applicable.
- No autoplay, backend, analytics, trackers or third-party asset requests. [ADR 0008](docs/adr/0008-no-third-party-contact-except-youtube-links.md) permits a plain user-activated YouTube link in a new tab with no embed or thumbnail.
- MIDI, velocity input, organs, strings, percussion and other instruments are deferred. WebGPU remains a possible later reconsideration.
