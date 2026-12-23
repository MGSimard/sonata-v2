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

## Agent pipelines and skills

- [GameDev Craft](https://github.com/ndragun92/gamedev-craft) · MIT · game development skills for Codex and Claude Code: game feel, visuals, performance and quality audits.
- [Claude Game Pipeline](https://github.com/msveshnikov/claude-game-pipeline) · MIT · Claude Code plugin from concept art to Blender Python to Godot 4.
- [Awesome 3D Skills](https://github.com/zhuyansen/awesome-3d-skills) · no licence stated · directory of 240+ MCP servers and agent skills for 3D tools and engines.

## Engineering

- [Game Programming Patterns](https://gameprogrammingpatterns.com/) · free book · game loop, update method, state and other architecture patterns.
- [Blood](https://github.com/anomalyco/blood) · MIT · pre-alpha systems language that compiles to WebAssembly with SIMD. Judged from its docs in December 2026, never run: a possible late port of the engine's CPU side, beside Rust. v0.0.19 has no Windows build, and its WebAssembly output needs Clang 19 or newer.
- [caniuse data](https://github.com/Fyrd/caniuse) · CC BY 4.0 · which browser versions support what, with worldwide usage for each version. `data.json` lets you count two features together, which the site doesn't.
- [naga](https://github.com/gfx-rs/wgpu/tree/trunk/naga) · MIT or Apache 2.0 · Rust library that translates shaders between WGSL, GLSL and others. The WebGL2 fallback uses 31.0.1, compiled to WebAssembly, in every build. It has no answer for storage buffers, sample masks or multisampled pictures in GLSL ES 3.00, so those are rewritten first.
- [Mozilla's release archive](https://archive.mozilla.org/pub/firefox/releases/) · every Firefox ever released, for trying Sonata in an old one. [Playwright](https://github.com/microsoft/playwright)'s builds do the same for Chromium 109 and Safari 18.2's engine. Its Safari build for Windows has no sound and no OffscreenCanvas, so it only shows whether shaders compile and draw.
