# Three.js draws the scenes

We draw with Three.js, because a prototype showed its size does not cost frame time. Three.js and OGL drew the same stress scene in a worker at 2560x1440 on the reference machine: both took about 0.62 ms of GPU time per frame, and their drawing code differed by about 0.02 ms. OGL would have had to save at least 0.25 ms to be chosen.

Three.js also brings model loading, skeletal animation and realistic materials, which later scenes need. It downloads about 157 KB compressed, small next to roughly 15 MB of piano samples.

## Considered Options

- **OGL**: 22 KB, but no measurable speed gain, no built-in materials and no release since January 2025.
- **Our own renderer**: could not beat a library whose overhead is already about 0.1 ms, and would mean writing everything above ourselves.
