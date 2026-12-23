## Project

- Issues are on GitHub at `MGSimard/sonata-v2`. Use the `gh` CLI.
- `GLOSSARY.md` defines the project's terms.

## Never

No autoplay, backend, analytics or trackers, and no assets or services loaded from other sites. A Sheet may link to its song on YouTube.

Never request `virtualpianosheets.com` with any tool or script, or include it in a list of sites to fetch. It's a parked domain that Windows Defender flags as a trojan redirector.

## Resources

Check `docs/resources/` before searching for an asset, a reference, a tool or documentation. Record each source you use or judge there.

## Bloat

Judge every byte, dependency and frame cost on its own merits. Small bloat compounds, so a cost needs its own justification, however large the necessary assets beside it are.

## Comments

Keep code comments sparse. Write one when it explains something the names and the code can't show at a glance, such as a browser quirk, a measured cost or the reason behind an odd-looking choice.

## Scenes

Load the `sonata-scene` skill when starting a Scene or continuing work on one.

## Sheets

Read `collection/_template.md` before checking or discussing how a Sheet is written. The owner edits the Sheets and decides every rhythm, line break and note. Report what looks like a slip and leave the file as it is.

## 3D models

Load the `sonata-blender` skill before building or changing one. The final model always has clean topology. Never voxels, under any circumstance. A voxel or other dense mesh is only ever a source to bake onto the clean model.

## Long builds

Compaction drops details. Write each decision, measurement, rejected attempt and next step into the work's brief in `docs/` as it happens, and reread that brief before continuing after a compaction.

## Design iteration

While the owner is still judging how something looks, feels or sounds, the only goal is a tight loop: make the change, check that it runs, show it, end the turn. The owner is waiting on every round.

Optimization, benchmarks, regression proofs, tests and builds wait until the owner says the design is approved, even when the brief or a skill's finishing checklist lists them as checks. Then run them all in one pass. If a change visibly stutters, say so in one line and keep iterating.

## Icons

Load the `sonata-icons` skill before creating, changing or choosing any icon.

## UI SDK

Before using ui-sdk, follow the ui-sdk skill if it's installed, and read `node_modules/@ui-sdk/solid/docs/llms.txt`. To build a new component, also search `node_modules/@ui-sdk/solid/docs/core.md` by heading, and read `rendering.md` next to it.

Skip its agent-ready parts. Sonata's interface is for people, so it needs no `createAgent`, agent tools or agent tests.
