# Resources

Where to look before searching from scratch: local docs first, then external sources the project has already found. The directory is a **baseline**. It saves the search, and the best answer may still come from outside it.

## How to use it

1. Find the task below and read only the one to three entries it points at.
2. For external sources, open the catalogue's section. An entry with a verdict has been tried in Sonata. An entry without one has not.
3. When an entry is stale or weak, or you know a better source or approach, pitch the upgrade to the owner before building on it.
4. When you use or judge a source, record it in its catalogue on one line: name and link, licence, what it is, and the verdict once there is one. Record a changed verdict on the existing line.

Confirm a licence at its source before anything ships, because listings drift. Sonata bundles every asset and contacts no other site at runtime. Non-commercial licences are allowed, because Sonata will never make money. Credit attribution in `src/ui/Credits.tsx` and in a `CREDITS.txt` beside the files in `public/`. Those are for sounds, models and code that ship. A whole method taken from a paper is credited in its resource entry and in a comment where it is used, not in the app. Small tweaks and common knowledge need no credit anywhere.

## Catalogues

- [Graphics](graphics.md): scans, textures, HDRIs, models, characters, shaders, lighting, VFX, Three.js projects to learn from, art and technique references.
- [Audio](audio.md): piano samples, effects and ambience, acoustics.
- [Interface](interface.md): game UI references, sheet readers, web platform specs, icons, fonts.
- [Tools](tools.md): Blender, generators, modellers and editors, glTF and GPU tooling, agent skills, engineering books.

## Local, by task

`assets/` is git-ignored: it holds source files on this machine only.

### Scenes and graphics

| Task | Look in |
| --- | --- |
| A Scene's brief, decisions and rejected ideas | `docs/scenes/winter-clearing.md`, `docs/scenes/infinite-horizon.md`, `docs/scenes/after-hours/README.md` (After Hours, with one page per object beside it) |
| Reference sheets, image generation, clay layouts | `docs/scenes/guides/references.md` |
| Concept sheets and downloaded source assets | `assets/<scene>/` |
| Blender generators, capture commands, the live Blender Lab session | `tools/blender/README.md` |
| Blender Python API and manual | Blender Lab MCP `search_api_docs` and `search_manual_docs` while the bridge runs |
| Baking maps | `.agents/skills/sonata-blender/BAKING.md` |
| Blender skills, ComfyUI, Comfy Tatami, what this machine's GPU can run | `docs/research/blender-workflow.md` |
| Vegetation: species searched, candidates judged, techniques learned | `docs/research/foliage-entries.md` |
| Snow-laden spruce: crown, density, snow load, colour targets | `docs/research/winter-clearing-spruce.md` |
| Rebuilding the grand piano and its plate maps | `tools/open-grand/README.md`. Bench: "Piano bench" in `tools/blender/README.md` |

### Audio

| Task | Look in |
| --- | --- |
| Ambience, acoustic character, auditions | `docs/scenes/guides/audio.md` |
| Room acoustics: real ring times, absorption coefficients, what the samples already contain | `docs/research/after-hours-acoustics.md` |
| Winter Clearing recordings and their processing | `docs/scenes/winter-audio.md` |
| After Hours room sound | `docs/scenes/after-hours/sound.md` |
| Piano sample candidates, raw downloads, original READMEs | `assets/soundfonts/` (`candidates.json`, `raw/<set>/`). Processing: `tools/prepare-soundfonts.py` |

### Interface

| Task | Look in |
| --- | --- |
| Layout, glass, controls, overlay piano, sheet reader | `docs/interface.md` |
| Colours, type, sizing, icons, start screen | `DESIGN.md` |
| How hands-busy readers avoid scrolling | `docs/research/sheet-reader-layout.md` |
| How Sheets are written | `collection/_template.md`. Reasons and progress: `docs/sheets/README.md` |
| How Sheets could be drawn instead of printed as written | `docs/research/sheet-notation.md` |
| Piano scores found for the Presets: metre, measures, links | `docs/sheets/scores.md` |
| ui-sdk components | `node_modules/@ui-sdk/solid/docs/` |
| Icon files; logo construction | `docs/icons/`; `docs/logo.md` |

### Project

| Task | Look in |
| --- | --- |
| Terms | `GLOSSARY.md` |
| Custom engine: problems studied, techniques raced, what won and lost | `docs/engine/README.md` |
| First notes, from before the repo | `docs/history/` |
| Who made each shipped asset, under what licence | `src/ui/Credits.tsx`, `public/*/CREDITS.txt` |
