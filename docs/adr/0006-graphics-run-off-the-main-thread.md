# Graphics run in their own worker, starting with WebGL2

All 3D drawing happens in a worker through an OffscreenCanvas, while input and audio scheduling stay on the main thread. A slow frame then cannot delay a note. Safari only supports this from version 17, so that is the oldest Safari we support, with no main-thread fallback.

We start with WebGL2 alone because it reaches about 97% of users, against about 87% for WebGPU, and it can draw everything planned. WebGPU would still need a WebGL2 fallback, so adding it means maintaining two paths. It can be reconsidered later.

## Consequences

- The renderer receives playing events and never owns playing state.
- All drawing code sits behind one boundary, so the rendering library can be swapped. That library is chosen by a prototype, on frame cost and looks.
