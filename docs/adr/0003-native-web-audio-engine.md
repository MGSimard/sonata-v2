# Notes play through native Web Audio, not a custom engine

Notes play from pre-decoded buffers through the browser's built-in Web Audio nodes. These already run as optimised native code on a separate audio thread, and a Rust/WASM engine would not shorten the output delay. The measured gain is elsewhere: Salamander recordings carry about 13 ms of near-silence before the note, and up to 25 ms on the lowest A, so samples are trimmed to the attack.

The one custom piece is a small AudioWorklet limiter on the master output, with no lookahead. The built-in compressor is avoided because it adds about 6 ms of delay.

## Considered Options

- **Own sampler in AudioWorklet, with or without WASM**: full control, but more code and no latency benefit. Reopen only if the latency prototype shows native nodes falling short.
- **Tone.js**: used by Sonata V1 and rejected. Most of it goes unused, and what is used is of lower quality.
