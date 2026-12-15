# Sonata V2 roadmap

**Next up — [#2, the seated mannequin](https://github.com/MGSimard/sonata-v2/issues/2).** Inspect the local rig and pose it at the existing test piano. Check the pose from several camera angles before animating it. Development stays local until the owner requests deployment.

| Work | Status | Where to resume |
| --- | --- | --- |
| Audio and graphics prototypes, playable test Scene | Accepted locally, merged into master | [Closed spec #1](https://github.com/MGSimard/sonata-v2/issues/1) and its measurement comments |
| Wooden mannequin | Next, spec ready | [Spec #2](https://github.com/MGSimard/sonata-v2/issues/2) |
| Sheet reader and collections | Spec ready, unscheduled | [Spec #3](https://github.com/MGSimard/sonata-v2/issues/3) |
| Bright and Mellow, final grand, selectable Scenes and room sound | Direction agreed, details open | [Remaining work](#remaining-work) |
| Cloudflare Workers | Deferred by the owner | [Deployment](#deployment) |

Only the mannequin has a fixed priority. Issue numbers do not set the order of later work.

## How to resume

Read the relevant GitHub spec, the [glossary](GLOSSARY.md) and the [architecture decisions](docs/adr/). The [brainstorm](BRAINSTORM.md) preserves the original requirements, ideas and alternatives. Its checkboxes do not track completion. Use the current roadmap for scope changes since the original discussion.

For a local session, run `pnpm dev`. To inspect a production build locally, run `pnpm build` followed by `pnpm preview`. Use `pnpm test` for the behavior suite. Keep the roadmap and linked specs current as milestones land.

## Accepted baseline

The owner accepted the local playing experience and will flag issues during development. The following work is on master through `048d503`. Closing #1 left deployment and some hardware checks outstanding.

- **Startup.** Loading progress, retry, fullscreen and windowed play. Ignore input until ready. Warn about browser shortcuts and provide a windowed alternative.
- **Playing.** All 88 keys by physical position. At zero Transpose, 1 through M cover C2 to C7. Shift plays available sharps. CTRL or the rebindable backquote reaches Stray notes. Transpose spans −15 to +12. Held notes retain their pitch. Layout detection has a manual fallback.
- **Pedal and volume.** Hold and toggle modes. Losing focus releases physical inputs and preserves toggled or on-screen sustain. The numeric volume control spans 0–200%, defaults to 80% and uses squared gain. The limiter can compress dense chords at high settings.
- **Audio.** The owner chose Accurate-Salamander 6.3, layer 10, with per-key tuning and gain. Trimmed FLAC samples decode before play, with a smaller phone set. Native Web Audio schedules notes, fades releases and steals the least audible voice. A zero-lookahead AudioWorklet limiter protects the output.
- **Scene.** A box piano and capsule, live orbit and zoom, and a first-person view that hides the character. Both keyboards react to physical holds. The optional Overlay piano supports mouse, multitouch, sliding and navigation across the keyboard. Low, Medium and High settings and adaptive resolution control rendering cost.
- **Stems.** One GPU batch draws the test Scene's arc, low pitches left and high right, with ripples, mist and motes. Press and release timestamps determine length, with a 100 ms minimum. Pedal sustain never extends a Stem. Each Scene can change the appearance and motion.
- **Interface.** Browser-local settings, rebindable controls, credits and an optional performance readout. Personal Sheets are still future work.

## Engineering constraints and evidence

- Vite and TypeScript. Keep input and audio scheduling on the main thread. The playing engine emits timestamped events to audio, graphics and the Overlay piano. Keep Solid 2 and ui-sdk in the HTML/CSS interface. Draw with Three.js and WebGL2 in an OffscreenCanvas worker. See ADRs 0003–0007 and 0009.
- Prioritize note responsiveness. [ADR 0001](docs/adr/0001-performance-targets-are-a-north-star.md) defines the simultaneous p99 check with 20 held keys and 200 visible Stems at 2560×1440 on a Ryzen 5 3600 and RX 6600 XT with wired audio. Aim for 1 ms each on CPU and GPU and near-zero delay. Investigate frame costs above 3.33 ms or note delay at or above 20 ms. Display refresh limits visible FPS. The owner decides by feel.
- [Audio prototype](https://github.com/MGSimard/sonata-v2/issues/1#issuecomment-7731000727) measured roughly 48–51 ms typical in Chrome and 39–40 ms in Firefox to the Windows mixer on the wireless headset setup. These measurements do not establish wired p99. Track decoded memory separately from download size.
- [Graphics prototype](https://github.com/MGSimard/sonata-v2/issues/1#issuecomment-7732101640) measured Three.js GPU time around 0.62 ms median and 2.6 ms p99. OGL saved about 0.02 ms of drawing code time. Repeat the passage as real assets replace placeholders. The local archive tags are `archive/prototype-audio` and `archive/prototype-graphics`.
- At acceptance, 66 tests passed and the production build succeeded. Chrome, Edge, Firefox and emulated touch were exercised. Still check wired latency, real phones and tablets, Safari 17+, and actual fullscreen CTRL+T and CTRL+W capture in the integrated app. Maintain coverage of all core playing rules.

## Remaining work

### Mannequin

The ignored local directory `assets/character/` contains source formats and 1K and 4K GLBs. Both GLBs contain a skin and no animation clips. A clean clone needs [Manniquin by Lluc Guardiolaa](https://sketchfab.com/3d-models/manniquin-babe04dee6364b3a919abe60ead0724b). Credit the source, CC BY-NC 4.0 and changes. Keep the figure seated, with gentle looping sway and no per-note fingering. Hide it entirely in first person. Tune posture, hands, idle behavior, texture cost and animation method against the live Scene.

### Sheets

The owner chooses the preset collection. Players can paste, save, import and export Sheets and export presets. A draggable, resizable reader stays visible while playing. Preserve QWERTY notation and support local layout display. A Sheet contains a title, original song release date supplied by the editor, Transpose and notes, with optional author and YouTube link. Sonata never plays a Sheet. See #3 for proposed defaults on Transpose, layout conversion and exchange format.

### Soundfonts

Keep Grand as default. Add free, high-quality multisampled Bright (dry) and Mellow (wet). Audition candidates including other Accurate-Salamander tones before choosing sources. Load one Soundfont at a time, show progress and ignore presses during switching. Measure decoded memory, latency and distortion on each device class. Decide how a failed switch recovers and how Mellow interacts with room reverb.

### Final piano

Select a freely usable open-lid grand with a convincing interior. Inspect whether all 88 keys can move independently. Preserve key response and check the mannequin, camera clearance and performance against its actual dimensions. Model choice and optimization remain open.

### Scenes and room sound

Offer selectable Scenes and remember the selection locally. Each has its own lighting, atmosphere and Stem treatment. Bake static lighting where possible. Provide independent background sound and light room reverb switches. Mix reverb alongside the direct piano signal so the attack stays immediate. Tune the room effect without overwhelming the chosen Soundfont.

A winter or snow Scene is required. The brainstorm also explores Infinite Horizon, sakura hills, underground spaces, a moon vista, a pavilion, forest, brutalism and a jazz lounge. Choose and prototype each Scene separately. The initial selection and visual designs remain open.

### Deployment

When the owner is satisfied, configure static hosting on Cloudflare Workers at `sonata.mgsimard.dev` from master. Verify loading, caching and performance on the live site. Keep raw assets outside Git and commit optimized runtime files with credits. Reconsider R2 only if needed.

## Boundaries

- Non-commercial project. [ADR 0002](docs/adr/0002-non-commercial-assets-are-allowed.md) permits non-commercial assets and requires in-app credit where applicable.
- No autoplay, backend, analytics, trackers or third-party asset requests. [ADR 0008](docs/adr/0008-no-third-party-contact-except-youtube-links.md) permits a plain user-activated YouTube link in a new tab with no embed or thumbnail.
- MIDI, velocity input, organs, strings, percussion and other instruments are deferred. WebGPU remains a possible later reconsideration.
