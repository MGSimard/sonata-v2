---
name: sonata-icons
description: Draws Sonata's icons as silhouettes. Load before creating, changing or choosing any icon, pictogram or symbol in the interface, including one placeholder icon in a prototype.
---

# Sonata icons

Every Sonata icon is a **silhouette**: a solid shape with light cutting through it, like the player at the piano against the sun. The settled values and files are under "Icons" in `DESIGN.md`. Read that section first; this skill is how to reach a new icon that belongs beside them.

If `docs/icons/` already has an icon for the same meaning, use it and stop. One meaning keeps one icon, and one icon keeps one meaning.

## 1. Find the idea

Start from what the thing is in Sonata, never from the symbol other apps use. The owner rejected three whole sets because they were stock icons in a new style.

1. Look up the thing in `GLOSSARY.md` and write down what the player gets from it.
2. Write three ideas for it, each a physical object or an action. Sonata's world is the piano, printed music, film and memory, wind and petals, and light over water.
3. For each idea, write the worst wrong reading a player could have. The camera is a film camera because an eye reads as hide and show, and a photo camera as taking a screenshot.
4. Drop every idea whose wrong reading is another feature of Sonata or a common control.

A familiar object is fine when it is the right one: Settings is two switches. What makes it Sonata's is the silhouette.

Done when at least two ideas are left, each with its worst wrong reading. If fewer are left, think of more.

## 2. Draw it

Draw each idea as an SVG shaped like the files in `docs/icons/`: `viewBox="0 0 24 24"`, `fill="currentColor"` on the `<svg>`, and one `<path fill-rule="evenodd">`.

- **Build from solid masses.** Fill first, then cut. An outline makes the icon look like it comes from another set.
- **Cut details as holes in the path.** A shape painted in the background colour would show, because the Scene moves behind the icon.
- **Put every straight edge on a whole unit.** The icon is shown at 24px, so an edge between units blurs.
- **Separate the parts of one object by exactly 1 unit, and two separate objects by 2.** To keep it on whole units, move the parts, even if the icon ends up half a unit off centre.
- **Keep every cut at least 1 unit wide, and round holes at least 2 across.** Smaller ones fill in at real size.
- **Match the size of the others.** Most are 16 to 20 units wide and 16 to 17 tall, centred in the grid. A naturally wide shape is shorter: the check is about 13 tall and the YouTube screen 14.
- **Round the outer corners by 1 to 2 units.** Leave corners next to a gap sharp.

When a control swaps its icon between two states, draw both from the same parts, as the two fullscreen icons are.

## 3. Judge it small

Render the new icon in a row with every file in `docs/icons/`, in blush on navy, and open the picture. Render it twice: at 24px with the pixels enlarged, and large.

Check each one:

- You can name the object at 24px without reading its label.
- Its gaps are clean lines of pixels, not grey ones.
- Squint: it is as heavy as its neighbours, neither the darkest nor the faintest in the row.

Fix what fails and render again. Done when every check passes in the picture, not in the code.

## 4. Let the owner choose

Show the candidates where the icon will be used, over the live Scene, with the idea and the worst wrong reading of each. The owner picks; a new icon is undecided until then.

After the choice, save the file in `docs/icons/` and add it to the table in `DESIGN.md`. Record a rejected idea only if an agent is likely to try it again and the owner gave a reason: add both to step 1 of this skill, beside the camera example, in both `.agents/skills/sonata-icons/SKILL.md` and `.claude/skills/sonata-icons/SKILL.md`.

An icon-only button always needs an `aria-label` that names the control.
