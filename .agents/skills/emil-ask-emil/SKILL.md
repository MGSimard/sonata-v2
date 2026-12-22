---
name: emil-ask-emil
description: "A router over the design engineering skills. Ask which one fits the situation in front of you, and which order to run them in. Use when you don't know which skill covers a problem, when two of them seem to overlap, when you want the sequence for building or fixing a whole screen, or when you're not sure a skill applies at all. Triggers on: which skill, what skill should I use, ask emil, which one covers, do you have a skill for, what's the right skill, skill for this, list the skills, what skills do I have, where does this belong, which order."
disable-model-invocation: true
---

# Ask Emil

You don't remember which skill covers what, so ask.

Answer with **one or two skills, not five**. Name them, say in one line why, then run them. Loading four skills at once spreads the agent's attention across four craft bars and it applies none of them properly — the same reason a skill covers one aspect of the interface instead of everything.

## Route in two questions

**1. What phase are you in?** This picks the group. Every skill belongs to exactly one moment in the work, and reaching for the wrong moment is the most common mis-route — polishing something whose layout is still wrong wastes the pass, because the polish gets thrown away with the layout.

| Phase | You're saying | Go to |
| --- | --- | --- |
| Undecided | "try a few", "not sure which", "show me options" | [Decide](#decide) |
| Foundation | "build this screen", "lay this out" | [Start here](#start-here) |
| Pieces | "build this card / component" | [Build](#build) |
| It works, it feels off | "make it feel finished", "this is janky", "on mobile it's broken" | [Refine](#refine) |
| It's done | "does this look right", "review before I ship" | [Check](#check) |

**2. What is the thing?** Inside the group, the skill is named after the material — type, color, surfaces, motion, components. If two of them both look right, the answer is in [Overlaps](#overlaps), not in reading both.

## Decide

- **`/emil-prototype`** — build 3–5 genuinely different versions behind a live picker, with every uncertain number on a control, then write down what got picked and what got rejected. Reach for it the moment a decision hasn't been made yet. **Never run it after the decision is made** — a picker holding three answers to a settled question wastes the run. If the user already knows what they want, skip straight to the building skill.

## Start here

The foundation. Most screens need these three before anything else, and running them after the pieces are built means redoing the pieces.

- **`/emil-design-foundations`** — hierarchy, spacing, alignment, restraint. The default answer to "this screen looks off and I can't say why". Also owns the supporting elements nobody assigns to a skill: button hierarchy, empty states, error messages, microcopy.
- **`/emil-typography`** — font files, variable axes, type scales, line length, wrapping, truncation. Anything where the *text itself* is the problem.
- **`/emil-color`** — OKLCH palettes, tonal scales, dark mode derivation, contrast that actually passes APCA/WCAG. Any time a color value gets invented rather than chosen.

## Build

The pieces that sit on the foundation.

- **`/emil-surfaces`** — shadows, borders, gradients, elevation, and the dark-mode versions of all four. Cards, modals, dropdowns, images.
- **`/emil-component-design`** — the *props API* of a component other people will reuse: composition over configuration, compound components, controlled/uncontrolled. Not how it looks.
- **`/emil-design-system-docs`** — write down the system that already exists, from the code: which component, which variant, which tokens. Reach for it once the design has settled, or when an agent keeps inventing variants and hardcoding colors.

## Refine

The screen works. Now it has to feel built.

- **`/emil-animations`** — whether to animate at all, then easing, duration, springs, enter/exit. Motion that looks *wrong*.
- **`/emil-find-animation-opportunities`** — sweep the interface for places that don't move but should, with exact values for each. It **proposes, it doesn't build**: hand the picks to `/emil-animations`.
- **`/emil-ui-polish`** — the invisible pass: font rendering, tabular numbers, layout shift, hover/focus/pressed states, hit areas, truncation, stacking. Motion that looks *unfinished*.
- **`/emil-performance`** — virtualization, preloading, GPU compositing, layout stability. Anything measured in frames, milliseconds, or scroll jank.
- **`/emil-touch-and-accessibility`** — tap targets, hover vs touch, focus management, aria, reduced motion, iOS Safari quirks. This is a floor, not a refinement — if it fails here it ships broken for someone, so run it even when the screen already looks finished.
- **`/emil-mobile-native`** — the platform layer on a phone: sticky hover, the tap flash, `100vh`, inputs that zoom, safe areas, the software keyboard, overscroll, `theme-color`. Reach for it when the complaint is "it works in Chrome but feels like a website on my phone". Most of those reports aren't animation problems, so try this before `/emil-animations`.

## Check

- **`/emil-ui-review`** — point it at a diff, a generated component, or a PR and get findings ranked by how much they hurt. It **reports, it doesn't fix**. Reach for it after an agent builds UI, which is the case it exists for: models produce interfaces that look right in a screenshot and fall apart under a real cursor.
- **`/emil-review-animations`** — the same idea for motion code only, against a stricter bar. It **reports, it doesn't fix**.
- **`/emil-break-ui`** — feed a component its worst realistic data (long names, zero items, huge counts, emoji) behind a toggle, then report what broke and the fix for each.

## Overlaps

The routes that get confused. Each pair is one question, not two skills to read.

| If you're torn between | Ask | Then |
| --- | --- | --- |
| `emil-design-foundations` / `emil-ui-polish` | Is the layout itself wrong, or right but unfinished? | Wrong → foundations. Unfinished → polish. |
| `emil-ui-polish` / `emil-ui-review` | Do you want it fixed, or told what's wrong? | Fixed → polish. Told → review. |
| `emil-animations` / `emil-performance` | Does it look wrong, or does it drop frames? | Looks wrong → animations. Drops frames → performance. |
| `emil-animations` / `emil-find-animation-opportunities` | Do you know what should move? | Yes → animations. No → find-animation-opportunities. |
| `emil-ui-review` / `emil-review-animations` | The whole interface, or only its motion? | Whole → ui-review. Motion → review-animations. |
| `emil-ui-review` / `emil-break-ui` | Is the design in question, or what real data does to it? | Design → ui-review. Data → break-ui. |
| `emil-color` / `emil-surfaces` | Is it the value, or what's built from it? | Palette, contrast, dark-mode values → color. Shadow, border, gradient, elevation → surfaces. |
| `emil-typography` / `emil-design-foundations` | Is the text the subject, or one element in a layout? | Subject → typography. Element → foundations. |
| `emil-component-design` / everything visual | Is the problem the props, or the pixels? | Props → component-design. Pixels → the matching visual skill. |
| `emil-touch-and-accessibility` / `emil-ui-polish` | Is it broken for someone, or merely unpolished? | Broken → touch-and-accessibility, and it's blocking. |
| `emil-touch-and-accessibility` / `emil-mobile-native` | Is someone locked out, or does it just feel like a website? | Keyboard, screen reader, tap targets, focus → touch-and-accessibility. Viewport, browser chrome, scroll, keyboard, tap feel on a phone → mobile-native. |
| `emil-mobile-native` / `emil-animations` | Does it feel wrong only on the phone? | Yes → mobile-native first. A tap delay or a stuck hover reads as bad motion and isn't. |
| `emil-prototype` / any building skill | Has the decision been made? | No → prototype. Yes → build the one thing. |

## Stacking

Real work runs two or three in sequence, never in parallel.

- **New screen** → `/emil-design-foundations`, then the material skill for whatever it's made of, then `/emil-ui-review` before it ships.
- **New component** → `/emil-prototype` if undecided → build → `/emil-animations` if it moves → `/emil-touch-and-accessibility`.
- **Motion across the app** → `/emil-find-animation-opportunities` → `/emil-animations` for the picks → `/emil-review-animations`.
- **"Feels cheap"** → `/emil-ui-polish` first. It's the highest hit rate on that complaint. Only escalate to `/emil-design-foundations` if the polish pass finds the structure is the problem.
- **"Feels slow"** → `/emil-performance`, not `/emil-animations`. Slowness is measured; motion taste is judged.
- **"Feels off on my phone"** → `/emil-mobile-native`. Only move on to `/emil-animations` or `/emil-performance` once the platform tells are gone and it still feels wrong.

## When nothing fits

Say so. These skills cover the interface — layout, type, color, surfaces, motion, components, forms, accessibility, performance. They do not cover backend logic, data fetching, state management, build tooling, or testing. Stretching `/emil-design-foundations` over a database question produces confident nonsense, and the user can't tell it apart from a real answer. Answer normally instead, and say no skill applies.
