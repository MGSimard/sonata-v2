---
name: sonata-lab
description: Builds Sonata's custom engine whole, one piece at a time in the real app, then pushes its speed on the finished whole. Load before building, researching, prototyping or measuring any part of the engine, or when resuming it.
---

# Lab

Sonata's custom engine is **built whole first and pushed second**. A part measured alone isn't reality: the pieces still to come share its frame, its passes and its memory, and they move the cost somewhere else.

The [notebook](../../../docs/engine/README.md) holds the plan, what is already known and the next action. Update it while you work, because the next chat starts from it. [Issue #20](https://github.com/MGSimard/sonata-v2/issues/20) says what the engine is for.

## Scope

- **The engine draws what it is given.** Models, textures and sounds are finished inputs, and drawing them exactly as they are is the job.
- **The owner's computer is the test.** Phones and slower computers get their own phase after the push.
- **Today's look is the floor.**
- **A key's light shows at once.** Nothing may add a frame of latency.

## Build

Take the next piece of the plan.

1. **Pick up.** Read the notebook, then what the piece has to achieve in today's app and in its docs. For the engine's purpose, read the issue without its long reading list:

   ```
   gh issue view 20 --json body --jq '.body | split("## Learning material")[0]'
   ```

2. **Build it in the running app.** Start from the techniques the notebook says work. Where it has none, take the most promising one you know and carry on.
   - An idea for more speed goes on the notebook's push list in one line, unbuilt. Work on speed now only if the piece visibly stutters.
   - A choice that everything after it stands on, such as how a frame is put together or where data lives, is worth a small experiment first. Compare the two strongest options, choose, and write down why.
3. **Show it** beside today's app and end the turn. The Design iteration rule in `AGENTS.md` applies until the owner approves the look.
4. **Record it.** Tick the piece off, name the next one, and commit on the engine's branch.

Done when the piece does everything in the app that today's version does, and the owner has approved it. That is a good place for a new chat: give the owner the line to open it with, such as `/sonata-lab build Winter Clearing`.

## Push

The push starts when every piece of the plan is ticked off.

1. **Profile the whole app**: every Scene, silent, playing and awake, with the camera parked and moving. Include CPU, memory and loading.
2. **Take the dearest cost**, wherever it is. Write the candidates down with the most each could save. They come from the push list, the learning material in issue #20, the [catalogues](../../../docs/resources/README.md), the source code of engines that solved it, and other fields with the same problem.
3. **Race the strongest**, with one long shot among them. Tune each to its best before you judge it, because a rough version of a good idea loses to a polished version of a weaker one.
4. **Build the winner into the engine**, as a rule that every Scene is drawn by. The first push tuned one Scene at a time: nine commits each helped one Scene, and none would have helped the next.
5. **Profile the whole app again.** The dearest cost is now somewhere else. Go there.

Build a candidate only when its best case is at least 5% of the frame it helps. The profile gives that ceiling before anything is built. Smaller ones stay on the list.

Done when nothing left on the list can reach 5%. Show the owner the whole result beside today's app.

## Measuring

Measure when the answer decides what you do next.

- **Check the picture, then time it.** A saving that threw part of the picture away looks like a win.
- **Give each measurement the graphics card to itself**, and log what else uses the card while it runs. When the owner's own use spoils one, tell them and wait.
- **Change one thing**, and write what each version leaves out beside its number. The app lowers its own resolution when frames are slow, and its readout shows the slowest 1% where an experiment may show the average.
- **Compare only within one mode.** With the frame limit off, work done a few times a second almost vanishes from the average. At the screen's own rate, a card with little to do slows its clock, so the same work reads slower.
- **Time each pass**, because a total hides which one moved.
- **Time one whole cycle of what repeats**, such as a swing of the camera. A quarter of a swing made runs of one build differ by 13%.
- **Repeat CPU figures and give the range.** They have moved by half between identical runs.

Write each finding as what happened under which conditions, so a better idea can overturn it.

## Skill notes

When this skill gets in the way, add a line to `docs/engine/skill-notes.md`: what happened and what it cost. When a piece is finished, read the notes for what kept happening, correct or remove the line here that caused it, and delete the notes.

This skill has two copies, in `.agents/skills/` and `.claude/skills/`. Keep them identical.
