# PROTOTYPE: audio (throwaway)

Answers for issue #1: real key-to-sound delay, big-chord distortion, and which recording sounds best.

- Play and compare: `node serve.mjs`, then open http://localhost:4173
- Rebuild `samples/` (not committed): see the top of `prepare-samples.py`
- Measure delay (Windows only): build `Loopback.cs` as its first line says, then `node measure.mjs chrome --headless`
- `measure.mjs chrome --headless --distortion --flags=--mute-audio` checks chords for clipping

Samples: Salamander Grand Piano by Alexander Holm (CC-BY 3.0); Accurate-Salamander 6.3 (CC-BY 4.0).
