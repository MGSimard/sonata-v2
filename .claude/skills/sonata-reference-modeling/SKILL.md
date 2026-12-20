---
name: sonata-reference-modeling
description: Build a 3D or generated visual to match a reference image, using flat-on overlays, variants and before/after pairs.
disable-model-invocation: true
---

# Reference Modeling

Make what we render match a reference image by **tracing** it: measure the picture, build from the measurements, then lay the result back over the picture. Open the reference again at every step; memory of it drifts towards a generic version of the subject.

Work through four layers in order: **outline**, **masses**, **structure**, **surface**. Each layer hides mistakes in the one before it, so get the owner's eyes on a layer before refining the next.

## 1. Read the reference

Look at the whole image, then at enlarged crops. Write down what it shows for each layer, plus its light: direction, colours and where each falls. Ask the owner only for what the picture cannot answer, such as which part matters most.

Done when every later choice can point at something in the picture, and you have said which traits carry its character.

## 2. Set up the flat view

Draw only the subject with an **orthographic** camera, on a transparent background, at the reference's exact pixel size. Perspective would make every mismatch ambiguous.

- Choose one anchor pixel in the reference, such as where the subject meets the ground, and one scale in metres per pixel. Keep both as named constants.
- With anchor `(ax, ay)`, scale `m` and image size `w` by `h`, aim the camera at the anchor's place in the scene with bounds left `-ax*m`, right `(w-ax)*m`, top `ay*m`, bottom `(ay-h)*m`.
- Render with the real materials and geometry code, at a fixed time and random seed.
- Make a black and white mask of the subject in the reference and check it by eye over the picture. It only has to be good at the edge.

Done when one command renders the flat view and compares it:

```
python .agents/skills/sonata-reference-modeling/scripts/compare.py overlay <reference> <ours.png> <out-prefix> [--mask mask.png] [--box x,y,w,h]
```

It writes `-side.jpg` (reference, then ours), `-over.jpg` (our outline in green on the reference, then a half-transparent blend), and prints the overlap with the mask.

Keep tools and renders out of the shipped source. In this repo they go in the ignored `assets/<scene>/`. If `assets/infinite-horizon/` exists, `overlay.mjs`, `overlay-page.ts`, `refmask.py` (mask) and `grove.mjs` (fixed cameras) are a worked example to copy.

## 3. Build from traced numbers

Read outlines and main lines off the reference as pixel coordinates, and keep them in the code as pixels, converted by the anchor and scale. Anyone can then check a number against the picture.

Overlay after each change and look at the images. The overlap number only judges the outline: use it to catch a regression, and your eyes for everything else.

One picture fixes one side. Invent the depth to suit, then check the real cameras and a turn around the subject: a perfect flat match can still be a cardboard cutout.

Done when the green outline follows the reference and the subject holds up from every angle the app allows.

## 4. Offer variants when taste decides

When the reference allows several readings, build two to four that differ in kind, not degree, and put a switch for them in a temporary dev panel in the running app. Name each one so the owner can say "keep Arc".

Once the owner picks, back up the others beside the tools, then remove them and the panel from the source.

## 5. Refine in before/after rounds

1. **Before touching anything, capture "before"** from fixed cameras: the opening view, a close view and one from another side.
2. Change one layer. When a technique looks wrong for a reason you cannot name, research how others solve it and keep the links.
3. Capture "after" with the same cameras, time and seed. Give unrelated parts their own fixed seed so they stay put, otherwise the pair compares two different subjects.
4. Pair them, and look at the result yourself before showing it:

```
python .agents/skills/sonata-reference-modeling/scripts/compare.py pair <before> <after> <out.jpg> [--box x,y,w,h]
```

Show the full view and a crop of what changed. In the reply, say what changed, list what still looks wrong with the worst first, and say what you have not checked. Then end the turn: the verdict is the owner's.

Repeat until the owner approves.

## 6. Close out after approval

- Run everything the design loop put off in one pass: tests, build, load time, and frame cost against the last committed version on the same machine. Adaptive resolution skews frame rates, so compare settled readings at equal resolution.
- Simplify the code the rounds left behind, and prove the result is unchanged by comparing the generated data or a render.
- Remove panels, losing variants and debug switches from the source.
- Record the choice, what was deferred and the overlay command in the project's direction document.
- Commit when the owner asks for it.

Done when the checks are reported and only the chosen version remains in the source.
