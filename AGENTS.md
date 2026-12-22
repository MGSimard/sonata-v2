## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues on `MGSimard/sonata-v2`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Resources

Check `docs/resources/` before searching for an asset, a reference, a tool or documentation. Record each source you use or judge there.

## Bloat

Judge every byte, dependency and frame cost on its own merits. Small bloat compounds, so a cost needs its own justification, however large the necessary assets beside it are.

## Scenes

Load the `sonata-scene` skill when starting a Scene or continuing work on one.

## 3D models

Load the `sonata-blender` skill before building or changing one. The final model always has clean topology. Never voxels, under any circumstance. A voxel or other dense mesh is only ever a source to bake onto the clean model.

## Long builds

Compaction drops details. Write each decision, measurement, rejected attempt and next step into the work's brief in `docs/` as it happens, and reread that brief before continuing after a compaction. The Pianist's is `docs/scenes/pianist.md`.

## Design iteration

While the owner is still judging how something looks, feels or sounds, the only goal is a tight loop: make the change, check that it runs, show it, end the turn. The owner is waiting on every round.

Optimization, benchmarks, regression proofs, tests and builds wait until the owner says the design is approved, even when the brief or a skill's finishing checklist lists them as checks. Then run them all in one pass. If a change visibly stutters, say so in one line and keep iterating.

## Icons

Load the `sonata-icons` skill before creating, changing or choosing any icon.

## UI SDK

Before using ui-sdk, follow the ui-sdk skill if it's installed, and read `node_modules/@ui-sdk/solid/docs/llms.txt`. To build a new component, also search `node_modules/@ui-sdk/solid/docs/core.md` by heading, and read `rendering.md` next to it.
