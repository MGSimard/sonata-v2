# Tools

See the [README](README.md) for how to use and extend this list.

## Blender

- [Blender Lab MCP](https://www.blender.org/lab/mcp-server/) · official MCP server for Blender 5.1 and later. Used for live sessions. Sonata's setup is in `tools/blender/README.md`.
- [blender-skills](https://github.com/arjun988/blender-skills) · MIT · 94 specialist Blender skills for agents. The `sonata-blender` skill's layered review adapts it.
- Comparisons of the community Blender MCP servers, and the skills-hub vegetation-artist page, are reviewed in `docs/research/blender-workflow.md`.

## Generators

- [Built-in image generator](../scenes/pianist.md) · OpenAI service · used for the pianist sheet. A focused edit made all five fingers visible. Judge key spacing against Sonata's instrument.
- [Comfy Tatami](https://comfy.org/comfy-tatami/) · open weights · image or text to PBR material, run in [ComfyUI](https://github.com/Comfy-Org/ComfyUI). This machine's GPU is too small to run it locally, so expect Comfy Cloud (details in `docs/research/blender-workflow.md`).
- [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) · MIT · 4B image-to-3D model with PBR and GLB export.
- [Material Maker](https://www.materialmaker.org/) · MIT · node-based PBR materials and 3D painting.

## Modellers and editors

- [Blockbench](https://blockbench.net/) · GPL · low-poly modeller and animator with glTF export.
- [TrenchBroom](https://trenchbroom.github.io/) · GPLv3 · fast 3D level editor for greyboxing.
- [Tiled](https://www.mapeditor.org/) · GPL, exported maps are yours · 2D tile maps.
- [LDtk](https://ldtk.io/) · MIT · 2D level editor with auto-tiling.

## glTF and GPU

- [gltfpack](https://github.com/zeux/meshoptimizer/tree/master/gltf) · MIT · meshopt compression and quantization for GLB files. Sonata depends on its Node build, which cannot write WebP, so the Blender generators export WebP textures themselves.
- [meshoptimizer's simplifier](https://github.com/zeux/meshoptimizer/tree/master/js) · MIT · makes coarser versions of a mesh on the same corners, in the browser. The engine uses it for the piano, the Pianist and Winter's rocks. Give normals a high weight, or reflections in lacquer break.
- [glTF-Transform](https://gltf-transform.dev/) · MIT · CLI and JS toolkit to compress and optimise GLB files. Sonata already depends on `meshoptimizer`.
- [RenderDoc](https://renderdoc.org/) · MIT · GPU frame, draw-call and shader debugger.

## WebGPU and WebAssembly

- [WebGPU best practices](https://toji.dev/webgpu-best-practices/) · free, by Brandon Jones · uploads, render bundles, error handling and lost devices.
- [WebGPU Inspector](https://github.com/brendan-duncan/webgpu_inspector) · MIT · browser extension that records a WebGPU frame: passes, buffers, textures and shaders. RenderDoc sees only what the browser made of them.
- [webgpu-memory](https://github.com/greggman/webgpu-memory) · MIT · counts what textures and buffers take on the card.
- [WebGPU implementation status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) and [Web3D Survey](https://web3dsurvey.com/webgpu) · which browsers have WebGPU, and which limits and features real visitors' cards offer.
- [Firefox's WebGPU canvas](https://github.com/mozilla-firefox/firefox/blob/main/dom/webgpu/CanvasContext.cpp) and [offscreen canvas](https://github.com/mozilla-firefox/firefox/blob/main/dom/canvas/OffscreenCanvasDisplayHelper.cpp) · MPL 2.0 · what Firefox does when a canvas is resized or shown. Explained [Sonata's black flashes](../engine/README.md#firefox), with [when it looks for finished work](https://github.com/mozilla-firefox/firefox/blob/main/dom/webgpu/ipc/WebGPUParent.cpp) (`MaintainDevices`, [bug 1870699](https://bugzilla.mozilla.org/show_bug.cgi?id=1870699)) and [how WebGL hands pictures over](https://github.com/mozilla-firefox/firefox/blob/main/gfx/gl/SharedSurfaceANGLE.cpp). Related and open: [1958753](https://bugzilla.mozilla.org/show_bug.cgi?id=1958753) and [2091844](https://bugzilla.mozilla.org/show_bug.cgi?id=2091844), old frames from a canvas drawn in a worker on macOS.
- Lower resolution without resizing the canvas: three.js's [PassNode](https://github.com/mrdoob/three.js/blob/dev/src/nodes/display/PassNode.js) (`setResolutionScale`, MIT) and [Filament](https://github.com/google/filament/blob/main/filament/include/filament/Options.h) (`DynamicResolutionOptions`, Apache 2.0) · both draw a smaller picture and stretch it. The engine does the same, with a bilinear stretch like Filament's `LOW`. Filament's better ones, SGSR and FSR1, are not tried. three.js's `setPixelRatio` resizes the canvas, so it doesn't avoid the flash.
- [WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) and [ANGLE](https://chromium.googlesource.com/angle/angle) · for the WebGL2 fallback. ANGLE is how browsers turn WebGL into Direct3D, Metal or Vulkan.
- [Advances in Real-Time Rendering](https://advances.realtimerendering.com/), [Graphics Programming Weekly](https://www.jendrikillner.com/tags/weekly/) and [GPUOpen](https://gpuopen.com/learn/) · free · where new rendering techniques turn up first. GPUOpen is AMD's, and the owner's card is AMD.
- [zerolang](https://github.com/vercel-labs/zerolang) · Apache 2.0 · toolchain for machine code that agents write as bytes, with a verifier, fuzzing and profiling. Checked in December 2026, never run: it has [WebAssembly targets for the browser](https://zerolang.ai/docs/wasm), with SIMD and threads, but its project commands don't take them yet. [The Ocean](https://ocean-wasm.vercel.dev) is a wave simulation made with agent-written WebAssembly.
- [Rust's WebAssembly target](https://doc.rust-lang.org/rustc/platform-support/wasm32-unknown-unknown.html) · builds `tools/webgl/translate.wasm`. [Binaryen](https://github.com/WebAssembly/binaryen) (Apache 2.0) makes the result smaller, not used so far.
- [SIMD](https://v8.dev/features/simd) and [threads](https://web.dev/articles/webassembly-threads) in WebAssembly · free guides from the Chrome team.

## Agent pipelines and skills

- [GameDev Craft](https://github.com/ndragun92/gamedev-craft) · MIT · game development skills for Codex and Claude Code: game feel, visuals, performance and quality audits.
- [Claude Game Pipeline](https://github.com/msveshnikov/claude-game-pipeline) · MIT · Claude Code plugin from concept art to Blender Python to Godot 4.
- [Awesome 3D Skills](https://github.com/zhuyansen/awesome-3d-skills) · no licence stated · directory of 240+ MCP servers and agent skills for 3D tools and engines.

## Engineering

- [Game Programming Patterns](https://gameprogrammingpatterns.com/) · free book · game loop, update method, state and other architecture patterns.
- [Blood](https://github.com/anomalyco/blood) · MIT · pre-alpha systems language that compiles to WebAssembly with SIMD. A possible late port of the engine's CPU side, beside Rust, not tried. v0.0.22 runs on the owner's computer (24 December 2026), with an experimental Windows build and Clang 23 from Scoop. Its WebAssembly output needs Clang 19 or newer. It has no way to run trained audio models, and its own matrix maths took 593 ms where PyTorch took 11.5 ms on one thread.
- [caniuse data](https://github.com/Fyrd/caniuse) · CC BY 4.0 · which browser versions support what, with worldwide usage for each version. `data.json` lets you count two features together, which the site doesn't.
- [naga](https://github.com/gfx-rs/wgpu/tree/trunk/naga) · MIT or Apache 2.0 · Rust library that translates shaders between WGSL, GLSL and others. The WebGL2 fallback uses 31.0.1, compiled to WebAssembly, in every build. It has no answer for storage buffers, sample masks or multisampled pictures in GLSL ES 3.00, so those are rewritten first.
- [Mozilla's release archive](https://archive.mozilla.org/pub/firefox/releases/) · every Firefox ever released, for trying Sonata in an old one. [Playwright](https://github.com/microsoft/playwright)'s builds do the same for Chromium 109 and Safari 18.2's engine. Its Safari build for Windows has no sound and no OffscreenCanvas, so it only shows whether shaders compile and draw.
