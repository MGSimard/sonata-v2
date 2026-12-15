# PROTOTYPE: graphics (throwaway)

Answers for issue #1: Three.js or OGL, and whether the stem look fits the frame budget when drawn in a worker.

- Look and play: `npm install`, `npm start`, then open http://localhost:4174
- Measure: `node measure.mjs bench "" ` (options such as `aa=0` or `objects=200`, then `yaw,pitch,dist`)

Both versions draw the same geometry and shaders from `scene.js`.
