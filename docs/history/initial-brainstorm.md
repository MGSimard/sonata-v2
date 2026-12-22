# SONATA V2

> The first notes for Sonata, written before this repo existed. Kept as history. Some of it was never built or has changed since.

Sonata V2 is an improved & modernized version of [Sonata](https://sonata.pages.dev/), which is a simple Virtual Piano web app. For this new version, which will be deployed as its own web application on my core site's subdomain, aims to offer a 3D experience with more features, more & higher quality piano samples, support a wide array of devices and browsers, and do so with priority as its absolute focus.

## SUCCESS GOALS:
- [ ] 300+ FPS
- [ ] Completely free HQ multi-sampled piano soundfonts
- [ ] No distortion at high volume
- [ ] 100% coverage on core features
- [ ] Scare the AI by suggesting RUST/WASM for audio engine

## CORE FEATURES
- [ ] Supported by major browsers (Firefox, Chromium, WebKit) without requiring toggling feature flags
- [ ] Playable 88-key Piano
  - [ ] Flats played with 0-9a-z (lowercase)
  - [ ] Sharps played with 0-9A-Z (uppercase)
  - [ ] Transposition setting (hotkeyable)
    - [ ] User can transpose as far as it takes either extremity (1, m) to the a piano's furthermost edge keys, or we could just not care
    - [ ] On the digital piano, the key markings should also adjust to show what note they're actually going to play
    - [ ] 0 Transpose; "1" plays C2 and "m" plays C7 (base state)
  - [ ] Break through Transpose limit with CTRL
    - [ ] For instance, at 0 transpose since "1" plays C2 then technically C2 is the deepest note I can play, however CTRL allows me to break through that, and I can play one note down if I hit "CTRL + t" (note that when we play CTRL notes, we can't do shift anymore, so keyboard notes now move one note at a time instead of some having both flat and sharp depending on if shift is held down) - "CTRL+y" would allow me to play the note beyond C7 (m), so on so forth; I'll get into details for this later if it's confusing but basically at 0 transpose CTRL+1 allows us to play a piano's deepest note, whereas CTRL+j allows us to play a piano's highest note
    - [ ] CONFLICT: in a normal browser tab, CTRL+T (B1) opens a new tab and CTRL+W (G#1) closes the current one
      - [ ] Solution: CTRL stays the main key, with a prominent "Play fullscreen" button that captures both shortcuts (tested working in fullscreen Chrome and Firefox on Windows; Safari untested)
      - [ ] Use both requestFullscreen({ keyboardLock: "browser" }) and navigator.keyboard?.lock?.(), since Firefox doesn't have the latter, then preventDefault() on keydown
      - [ ] Proposed windowed fallback: backquote does the same as CTRL, rebindable, plus a beforeunload prompt for accidental CTRL+W
      - [ ] Ignore e.repeat for note triggering so held keys don't retrigger, but still preventDefault() on repeats
      - [ ] Tell players about this in the UI (e.g. controls/help panel, next to the fullscreen button). Draft: "Extended notes (CTRL) work best in fullscreen. In a window, your browser may use CTRL+T and CTRL+W for its own tabs. Play fullscreen, or disable those shortcuts if your browser allows it."
  - [ ] Support most keyboard language & platform configurations
  - [ ] Volume Setting
  - [ ] Sustain Pedal (Toggle, Hold)
  - [ ] Multiple VSTs/Sound fonts
    - [ ] Grand (Default) Current candidate is Yamaha C5 grand by Salamander
    - [ ] Bright (Dry)
    - [ ] Mellow (Wet)
- [ ] 3D environment
  - [ ] Multiple scenes to choose from with their own ambiance, background sounds (toggle-able), lighting, soundstage
  - [ ] First person, consider 3rd person
  - [ ] 3D dynamic piano model
  - [ ] Piano keyboard overlay (Toggleable)
    - [ ] Notes can be clicked/tapped here, not on 3D piano
- [ ] Piano Sheets
  - [ ] Directory of my favorite piano sheets
  - [ ] Users can paste their own sheets locally instead of needing to keep an external notepad open
  - [ ] Import Export (import local, export local && export preset sheets)
- [ ] Holographic stems (Similar to stylized synthesia videos, but instead of coming out of the piano keys themselves they show up around the piano's space around the piano/player, and stylization depends on the scene choice)
  - [ ] Their length MUST be accurate to a note being manually sustained
  - [ ] Minimum length on quick taps so we can still see them
  - [ ] Don't reflect how long they play, so if piano has sustain enabled and I tap, the stem must be how long I held the key, not how long the audio plays

## DEFFERED FEATURES
- [ ] MIDI support
  - [ ] Velocity support
- [ ] Organs, strings, percussion, etc

## ABSOLUTELY NOT
- [ ] Autoplay
- [ ] Backend, Analytics, Trackers, linking to 3rd party assets & services

---

## GAME CONSIDERATIONS
- Holographic stems MUST
- Holographic stems, spawn objects or use VFX? Particle buffers? What about randomization, lifetime, instance attributes? 
- Regarding holographic stems, while we don't spawn them from piano keys it's still worth considering if we want to glow/shine/light up keys themselves in some capacity when played (3d and 2d pianos)
- Potential FPS drops must never affect responsiveness regarding piano controls & audio playback
- The character cannot leave the Piano
- While we don't have to deal with physics or collisions, do we animate the character?
- I'm on the side of if we animate the character, it's a generic loop rather than fully accurate locomotion, especially when playing quickly and on large key jumps, I remember games with virtual pianos looking very jank when you watched other people's 3d models as they played
- Regardless, both the 3D piano and the overlay piano react to keypresses
- If we do animate the character, either create preset animations or use procedural hand positioning using inverse kinematics on a per-key basis, again though the problem with accurate hand animations is that characters don't have fingers, usually move the whole arm, will clip, have no way to know which note should be played by which hand/finger, etc
- If we introduce third person, then a purely HDR environment is no longer possible, so a 300+ FPS target becomes more difficult, but users would most definitely prefer having the option to position their camera how they like
- If third person, we must allow rotating around the character, and zoom in/out, enough zoom in locks to first person, enough zoom out exits first person into third
- The character is a wood dummy similar to Death Parade
- Lightning can be baked since character doesn't leave the piano, whereas we also get dynamic lighting from piano key hits & holo stems where we want them
- No character controller needed, not even head turns, since 3rd person is for cinematic positioning with cam orbit, and 1st person they can't see their character (hide hands in 1st too?)

## STACK CONSIDERATIONS

These are purely considerations, not rules, restrictions, or constraints

- Vite + TypeScript SPA; NO REACT.
- Three.js (Bloated, seek alternative even if self-built in WASM I give no fucks)
- WebGL? WebGPU? Multi support? Fallbacks? Need to establish highest perf highest support options for everything engine-wise
- Native web audio API? Do we benefit from AudioWorklet?
- 3D assets; Generate? Free marketplaces? Make ourselves in Blender? Easy if closed top Piano, very hard to make look good ourselves if player can see inside, open top piano is much more beautiful, pianos are a generic concept so there must be extremely high quality grands similar to steinway for free somewhere that have no usage restrictions (at least non-commercial)
- HTML + CSS interface? Canvas? In three.js? Ideally the game is full-viewport, this forces us to make everything immersive including sheet music displaying, controls, etc
- Are we persisting anything? What about storing people's custom sheet music container? What about storing their last used transpose, volume, scene preference, etc, settings?
- GUARANTEED: This goes on Cloudflare Workers (Pages is washed up, even for SPAs and static sites)
- Do we need to store any assets outside the repo? If so, R2; and protect it
- We need to constantly be measuring performance impact, and most importantly, runtime memory (filesize =/= runtime audio memory)

## Audio Engineering Dumps

These are suggestions by GPT-6.2 regarding audio engineering techniques, again these are not rules, laws, or constraints. If there's better, we do better.

Problem	Solution
Digital clipping -> Master limiter and gain staging
Too many overlapping notes ->	Intelligent voice stealing
Excessive reverb buildup ->	Separate reverb bus
Abrupt sample termination ->	Short release envelopes
Low-quality recordings ->	High-quality source samples
Audio buffer underruns ->	Efficient native audio processing
Poor pitch shifting ->	More recorded pitches
Physical speaker distortion ->	Outside application control

## Keypress-to-note latency
const audioContext = new AudioContext({
  latencyHint: "interactive",
});

Then use predecoded AudioBuffer objects and AudioBufferSourceNode.start() for immediate playback.

I would not start by writing a complete audio engine in Rust or WebAssembly. Native Web Audio nodes are already implemented in optimized browser code.

NOTE: ABSOLUTELY AVOID TONE.JS -- SONATA V1 USES IT, PROBLEM BEING MOST OF WHAT IT OFFERS WE DON'T USE, AND WHAT WE DO USE IS OF LESSER QUALITY

IF OUR INPUT-TO-AUDIO LATENCY IS ANYWHERE NEAR OR GREATER TO 20MS THEN WE ARE FAILING.

## PERF DUMPS
- Bake env lighting, shadows, ambient occlusion
- Static geo batching
- Tie holo notes to GPU
- If we animate wood dummy (worth doing loose loop anim) don't bother with physics, controllers, collisions etc
- IF WE DECIDE ON FIRST PERSON ONLY, WHICH I DO NOT WANT TO IMO, THEN WE CAN JUST PRE-RENDER ENVIRONMENT, BUT NOT A FAN

## ENVIRONMENTS

We will start with a test environment so we can get functionality down first, then each environment below will be their own project

- [ ] Infinite Horizon (Your Lie In April), flat reflective endless ground surface like untextured ice or a mirror (no glint), deep blue sky base with faint stars, distant clouds, blue & reddish-pink light accents in the cloud and reflections, debate if we want fogged up distant mountains or not
- [ ] Japanese Sakura scene is an obvious one (probably on those grassy hill things that ghost of tsushima showed off a bunch), maybe even more than one Japanese scene like the Toori stuff that Lushfoil featured in his photography game
- [ ] Maybe some underground scene, reminiscent of the first-ish levels in Expedition 33
- [ ] Moon scene is a common vista, but personally not a fan because of a lack of atmosphere (literally) so everything is very dry and sharp
- [ ] Pavillion?
- [ ] One winter/snowy scene is a must
- [ ] Forest/clearing/elvish scene?
- [ ] Brutalist?
- [ ] Jazz/Executive-ish ambiance?