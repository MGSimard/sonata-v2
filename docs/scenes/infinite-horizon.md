# Infinite Horizon: creative direction

The owner's direction for this Scene, and what was chosen along the way.

- **Approved:** the tree, the notes and the ambient audio. Change how they look or sound only when the owner asks. Speed work must render the same picture.

## Verdict on the crystal Stems

- **Keep the disintegration.** The owner called it extremely good. It is the way a released Stem burns away in a ragged, glowing edge and breaks into curling sparks and petals. See `dissolved` and the `burn` edge in the body shader, and the third group of sparks ("Set free as the crystal comes apart"), in `src/graphics/crystals.ts`. That file is gone from the project. Read it with `git show 1d46c57:src/graphics/crystals.ts`.
- **Drop the crystals.** The surface is still water, not glass, diamond or crystal, so a hard mineral does not belong here.

## 1. The sakura tree

The tree becomes far more important, almost the origin of this world. Reference: `assets/infinite-horizon/08-sakura.png`.

What the reference shows:

- A huge, wide crown that dominates the picture, on a thick, old trunk that flares into spreading roots.
- Dense blossom: white-gold where the sun hits, hot pink behind that, deep mauve in the shade, with dark branches showing through.
- Small lights glowing inside the crown, like embers among the flowers.
- Light pouring from the roots into the water and reflecting there.
- Petals at every depth: a fine drift in the distance, and a few large, blurred ones close to the eye.

Falling petals become part of the ambience, alongside the glowing motes that already rise. Petals fall while light climbs.

**The owner chose the Arc tree.** It is traced from the reference: one sweeping arc, peaked right of the trunk and low on the left, never a flat top. Its outlines are in `src/graphics/sakura-shape.ts`, its materials in `src/render/shaders/tree.wgsl` and the petals in `src/render/shaders/petals.wgsl`.

**The shading is approved.** The reference's light and shadow is the direction. For the crown, the owner chose Dusk, the gentlest of three strengths: coral with flecks of gold at the sun, crimson behind it, and a rosy mauve shade, still clearly a pink tree. Two darker versions, closer to the reference, were turned down, so don't darken it to match. The trunk and roots are approved too: darker bark, a warm edge on the sun's side, and a coral glow that stays near the water. The owner kept the water, the petals and the crown's reflection as they were. On the piano and player: no haze or plastic sheen, and the lacquer reflects the sky and the tree from ready-made images. Live mirrors behind the keys and under the lid were tried and dropped because they cost too many frames. The owner will polish this later. The tree's shape stays as approved.

`node assets/infinite-horizon/overlay.mjs <name>` draws the tree flat-on over the reference, with the dev server running.

## 2. The notes

The text below is a recommendation the owner brought in. Read it for its intent: wonder, creativity, a little delusion. Protect that ahead of technical tidiness, and let the imagery lead before choosing a technique.

> Not every note needs to produce a dramatic effect. Some should be subtle, while others can be more visually prominent.
>
> **Environmental interaction**
>
> The music should feel as though it belongs to the environment and can influence it.
>
> Consider how the manifestations might:
>
> - Drift between the branches of nearby trees.
> - Illuminate flowers as they pass.
> - Create luminous ripples when reaching water.
> - Become tiny stars as they ascend into the sky.
> - Gently disturb floating dust, mist, leaves, or other environmental elements.
> - Leave behind temporary traces of light that gradually disappear.
>
> These interactions should feel magical, delicate, and natural.
>
> **Larger visual phenomena**
>
> Occasionally, music should produce something more spectacular than individual floating manifestations.
>
> A sequence of notes might create a beautiful flowing ribbon of light. A chord might produce several expanding translucent waves. A sustained musical passage might cause an entire portion of the environment to glow.
>
> These larger effects should be relatively rare, making them feel special rather than constant.
>
> **Overall aesthetic**
>
> The visual language should be ethereal, dreamlike, elegant, and fantastical.
>
> Favor:
>
> - Soft, luminous colors.
> - Translucent forms.
> - Delicate particle effects.
> - Organic, flowing movement.
> - Subtle glowing edges.
> - Beautiful depth and atmospheric integration.
> - A balance between intricate details and visual simplicity.
>
> Avoid repetitive crystal formations, generic particle explosions, rigid geometric arrangements, and continuous streams of identical objects.
>
> The central artistic principle: Music should feel as though it is bringing the environment to life. Individual notes should be visible as small, beautiful events, while the collective performance occasionally transforms the surrounding world into something extraordinary.

The owner has also said that a Stem need not be a stem at all: it can be an entirely different idea, start anywhere, and act on the environment itself. General references for Stems and their particles are in `assets/infinite-horizon/stem-refs/`. `01.png` is about the particles only.

### What the owner chose

Three still concepts were compared: Silk, Sap and Spirits. The owner picked parts of each. All three are backed up in `assets/infinite-horizon/old/note-concepts/`.

- **A note is a thread of silk.** It is tied to the strings while its key is held, so its length still shows the hold. Then it drifts through the branches, lights the blossom it brushes, burns from its tail the way the crystals did, and rises as stars. Low notes tend left and high notes right.
- **Nothing may look trapped on the ground, or like a progress bar** that fills the tree. The build-up to a large moment stays invisible.
- **A run weaves a ribbon** that circles the crown and leaves for the sky.
- **A long passage wakes the tree.** A ribbon dives into the roots and the tree ignites. Night then bursts outward across the water, fast, as one unbroken front with a ragged, glowing edge and stars behind it. The owner rejected a slow version that broke the water into shards.
- **Once the front has passed the piano, the spirits are freed:** koi first, then the whale. The night lasts while the music does, and the sunset mends it from the roots outward.

`src/graphics/conductor.ts` decides when each of these happens.

## 3. The view

- **Sharpness comes before a high frame rate.** The Scene keeps full resolution for as long as it holds about 60 frames a second, even on a faster display.
- **First person starts at the keys, and dragging turns the head** within what a seated player could do. Looking down stops before the empty bench shows. The limits are in `src/graphics/camera.ts`.

## 4. Ambient audio

The owner's guiding principle: "Make the player feel like they've entered a memory they don't want to leave." Not a beautiful location or a fantasy world, but a memory, and the piano is the only thing reminding them why they are there. References: the restraint of Your Lie in April, the intimacy of Journey, the spatial atmosphere of ABZÛ.

- **Silence is part of it.** Arriving is wind and subtle water, and almost nothing else.
- **Water matters most:** barely audible movement, tiny ripples under the player's feet, an occasional droplet, and ripples when the tree awakens and when spirits leave the water. Playing a note makes no ripple sound.
- **When idle, the water remembers.** It may softly give back a note or two right after a phrase, then stays quiet. The owner rejected resonance that went on long after the last note and sounded like a singing bowl.
- **Wind and leaves stay gentle:** a wide, almost imperceptible breeze, an airy tone of enormous open space, and leaves that swell with the breeze. The owner rejected gusts about 14 dB above the calm: after near silence they sounded like a gale. A gust may rise only a few dB above it.
- **Never** shore sounds, crashing waves, aggressive wind or a busy forest.
- **It responds to where the player is.**

**Approved by the owner**, after the gusts and the resonance were calmed. Every sound is generated in `src/audio/ambience.ts`, with its levels.

Two limits come from the piano itself:

- The player can play in any key, so a fixed pitch or chord in the background will clash with some of them. Use unpitched sound, or take the pitches from what is being played.
- The piano stays in front. The ambience may never mask a soft note.

## What the crystal round taught us

- The sky is bright, so translucent light added over it turns white however it is tinted. Cover part of the sky with the colour first, and keep white for small hot points. The glare pass was not the cause.
- Tiny sharp dots that share a curling path look like the references. Soft round ones look like generic blobs.

## Rebuild the pictures

- **Sky.** Put the five source paintings in `assets/infinite-horizon/cube/` as `0.png` to `4.png` and run `node tools/prepare-horizon.mjs` with ffmpeg on PATH.
- **Reflected tree.** The piano and the player mirror six photographs of the sakura in `public/grove/`. The old renderer took them, and nothing retakes them yet. If the tree changes, write that tool for the engine first. The old one is readable with `git show 8c778bd:tools/photograph-grove.ts`.

The `assets/` folder is ignored by Git and exists only on the owner's machine.
