# A Blender workflow for modelling and texturing

Research for a second way to make Sonata's 3D assets: model and texture in Blender, export a GLB, and load it into the three.js Scenes. It will compete with the code-built spruce in `src/graphics/pines.ts` and `src/graphics/bough.ts` (see `docs/research/foliage-entries.md`). If it wins, it becomes the path for most modelling and texturing.

The owner sent seven links. Sections 1 to 5 cover each one, with a link per fact. Section 6 is what this machine can run, and section 7 is my own reading of how the parts fit. Where a source failed to load or only a secondhand copy exists, the text says so.

## 1. blender-skills (arjun988)

[github.com/arjun988/blender-skills](https://github.com/arjun988/blender-skills): read in full from a clone, not run.

**What it is.** 95 Claude Code skills plus about 175 reference files, MIT, version 1.3.0 (`version.json` dated 2026-07-10). It has about 8,400 stars and was last pushed on 2026-12-10. Every skill assumes Blender is driven through the community **BlenderMCP** add-on (`ahujasid/blender-mcp`). The repo's `.mcp.json` runs `cmd /c uvx --python 3.11 blender-mcp` against `localhost:9876`, with `DISABLE_TELEMETRY=true`. Its install path is to copy `.claude/skills` into the project, or `/plugin marketplace add arjun988/blender-skills`.

**How it is organised.** `blender-director` routes every request. It writes a "production brief" (type, target, style, triangle and texture budget, export format, pivot, animation, active skills, MCP plan), then hands off to specialist skills in pipeline order. Shared references in `.claude/skills/references/` set the pipeline, naming, budgets and checklists.

**What is substantive** (worth carrying over, adapted):

- **Reference image match** (`references/reference-image-match.md`). Write a reference analysis before touching Blender (subject, silhouette, proportions, camera, lighting, materials, 5–8 hex palette, hero features, mood). Then match the camera, then build in three geometry tiers: silhouette, then "panel breaks", then greebles. Then materials from the palette, lighting, grading (AgX), and a screenshot compare loop: list at most 5 gaps, fix, re-shoot, up to 3 passes. Gap priority runs: camera, silhouette, too flat, value range, lighting, missing features, micro-detail.
- **Visual match checklist** (`references/visual-match-checklist.md`). Rate each category Match / Close / Miss; it passes at 8 of 10 Match or Close. Every Miss gets one fix. It asks for an honest gap report.
- **Lookdev iteration rule** (`lookdev`): "change one major variable (material OR light OR camera), then screenshot." Grey clay pass before textures.
- **QA verdict** (`qa-review`): screenshot-backed SHIP / SHIP WITH NOTES / NO-SHIP, with defects graded Blocker, Major, Minor or Note.
- **Budgets** (`references/polycount-budgets.md`): a realistic tree is 5k–15k triangles, "use cards/impostors at distance"; a stylized tree 200–2k. LODs run 100 / 50 / 25 / 10% at 0–10, 10–25, 25–50 and 50 m+. For trees specifically, `lod-pipeline/references/lod-budgets.md` gives 100 / 45 / 20% then an impostor. `asset-optimization/references/lod-strategies.md` gives foliage Collapse decimation at 0.4 then 0.15, and an "octahedral impostor for distant trees/rocks… at 50m+".
- **Baking** (`texture-workflow` and its references): a low-poly mesh with UVs as the target, high-poly as the source, a cage pushed out 0.01–0.05 m, ray distance matched to the cage, margin 16 px minimum (32 px at 4K), anti-aliasing on. Bake one tile before the whole atlas. AO goes into its own map, never into base colour. ORM packing is R = AO, G = roughness, B = metallic, all linear. The troubleshooting table covers seams (cage), black spots (intersecting high-poly), stripes (seams) and blur (resolution).
- **Export** (`export-pipeline`): GLB for the web, +Y up, Draco "if supported by engine", apply transforms, and verify scale and pivot on import.
- **Scatter** (`geometry-nodes/references/scatter-systems.md`): Distribute Points on Faces, Instance on Points, random Z rotation and scale 0.8–1.2, with a seed exposed. Rocks: 0.3–1.0 per m², cull slopes over 45°. Cap instances: 500 background, 2,000 hero zone.
- **Naming** (`references/naming-conventions.md`): `COL_`, `SM_`, `MAT_`, `T_` with `_BC` `_N` `_ORM` and so on, `GN_`, `CAM_`, `LGT_`, and `SM_Asset_LOD0..3`.

**What is thin.** The skill named in the owner's links, `vegetation-artist`, is about 2 KB. It gives a path decision (hero tree: branch hierarchy plus leaf cards; background forest: billboards or geometry-nodes instances plus heavy LOD), the order (trunk and branches, leaf cards, atlas material, wind vertex colours, LODs, scatter), and rules. Pack leaf variants in one atlas, pivot each card at its base, alpha test or dither, `VC_Wind` from 0 at the trunk to 1 at the tips, and "Skip impostor for dense forests" listed under MUST NOT. Its three references are one to three lines each. `painterly-style` is four tenets ("Soft terminators", pigment or paper overlays, limited harsh specular, "Composition like a canvas"). `hand-painted-style` and `biome-worlds` are a few lines. There is no snow technique anywhere: `biome-cheatsheet.md` says only "Arctic: long blues, snow cover, breath fog."

**What does not fit Sonata.**
- Its compare loop judges Blender viewport screenshots. Sonata's truth is the three.js render in the app, compared with `sonata-reference-modeling`'s flat overlay and fixed app cameras.
- Most skills are about Unity, Unreal or Godot export, hard-surface spaceships, characters and genre packs.
- Installing all 95 puts 95 skill descriptions into every session's context.
- Its writing leans on MUST and MUST NOT lists, which `writing-for-agents` steers away from.
- `meshy-3d` sends prompts and images to Meshy's paid API (`MESHY_API_KEY`, credits) and imports the GLB it returns.

## 2. The vegetation-artist page on skills-hub

[skills-hub.ai/skills/blender-skills-vegetation-artist](https://skills-hub.ai/skills/blender-skills-vegetation-artist): loaded in full.

The page is a signed copy of the same `vegetation-artist` SKILL.md: v1.0.0, created 2 November 2026, "Verified copy" with "SLSA L1", signed 4 December 2026. It is marked "Not reviewed yet", "Not scanned yet", with 0 reviews, and works with Claude Code. Install with `npx @skills-hub-ai/cli install blender-skills-vegetation-artist`, or place the file at `~/.claude/skills/blender-skills-vegetation-artist/SKILL.md`. The CLI also writes a `.skills.json` lockfile. Its three reference files are listed but not included on the page. It adds nothing beyond section 1.

## 3. Blender Lab MCP server (official)

[blender.org/lab/mcp-server](https://www.blender.org/lab/mcp-server/): **not read.** The page answers automated requests with a Cloudflare challenge ("Just a moment… Enable JavaScript and cookies"), and the source repository at projects.blender.org also returned 403. Everything below is secondhand, from [Griptape's docs](https://docs.griptapenodes.com/en/stable/guides/mcp/servers/blender/), [omidsaffari.com](https://omidsaffari.com/blog/blender-mcp), [voyager.so](https://voyager.so/blog/blender-mcp) and [mcp.film](https://mcp.film/apps/blender/). Check it in a browser before relying on it.

- **Requires Blender 5.1 or newer,** per all four. One notes that Anthropic's connector tutorial says 4.2, but the Lab installer requires 5.1.
- **Version:** 1.0.3, released 11 September 2026 as `blender-1.0.3.mcpb`. v1.0.0 came out on 27 April 2026. GPL-3.0-or-later, source at `projects.blender.org/lab/blender_mcp`.
- **Install:** drag the page's button into Blender twice (the first drop adds the Blender Lab extension repository, the second installs the add-on), or download it and use Get Extensions, then Install from Disk. Start it in Preferences > Add-ons > MCP: host and port (localhost:9876 by default), optional Auto Start, then "Start MCP Server".
- **Client:** clone the repo and run the `blender-mcp` package from its `mcp/` folder over stdio. Griptape's config is `uv --directory <repo>/mcp run blender-mcp`. Voyager gives `pip install -e mcp`, then `claude mcp add blender -- <venv>/bin/blender-mcp`, adding `--scope project` to write `.mcp.json`. There is no published uvx or npx package.
- **Tools:** 26, per Voyager. Confirmed names:
  - `execute_blender_code`, and `execute_blender_code_for_cli`, which runs in a background Blender.
  - Five `get_blendfile_summary_*` tools, each with a `_for_cli` twin that opens a .blend with no interface.
  - Object summaries.
  - Three screenshot tools and a thumbnail render.
  - **`search_api_docs` and `search_manual_docs`,** full-text search over a bundled Python API reference and the manual.
  - Several `jump_to_*` tools for the interface.
- **Security:** none. The Lab page reportedly warns it can "execute LLM generated code in Blender without any guards in place" and suggests a virtual machine or a system "without access to sensitive information". Save before every code call.
- **Community alternative,** `ahujasid/blender-mcp` (now `mcp-for-blender`): Blender 3.0 or newer, so it runs on this machine's 4.0. It has nine tools, installs with `uvx mcp-for-blender setup`, and is MIT. It adds Poly Haven, Sketchfab and Poly Pizza downloads, and Hyper3D Rodin, Hunyuan3D, Tripo and Meshy generation (some paid). It offers an optional `BLENDER_MCP_SAFE_MODE=1`. This is the one blender-skills targets.

## 4. ComfyUI

[comfy.org/download](https://comfy.org/download): loaded in full.

ComfyUI comes as **Desktop** ("one-click installer with auto-updates"), **Portable** ("self-contained build you can run from any folder"), **CLI** (clone from [GitHub](https://github.com/Comfy-Org/ComfyUI)) and **Comfy Cloud**. It is GPL-3.0, "No feature gates", and runs "entirely offline" after setup. The page gives no OS, GPU or VRAM figures: "A dedicated GPU is strongly recommended", and "models are the heavy part". Custom nodes come through ComfyUI Manager. The navigation lists Comfy MCP (`/mcp/`), Comfy CLI (`/cli/`) and a Developer Platform; those pages were not read.

## 5. Comfy Tatami

[comfy.org/comfy-tatami](https://comfy.org/comfy-tatami/) and [the announcement](https://blog.comfy.org/p/comfy-tatami-open-weight-pbr-material) (16 December 2026, Alexis Rolland): both loaded in full, as did [the model card](https://huggingface.co/Comfy-Org/Comfy-Tatami).

- **What it does:** "Turn texture images into PBR materials." From one flat, top-down texture image it estimates **base colour** ("lighting and shadows removed"), **normal** (DirectX convention, so flip green for three.js), **height**, **roughness** and **ambient occlusion**. There is **no metalness** ("The data does not have it"). For full-scene photos it points to Marigold V2 instead.
- **Two workflows:** Image to Material, and Text to Material, where another image model makes the texture first. **Seamless tiling** nodes ("Seamless Tiling", "Seamless Tiling (VAE)", "Offset Image") cover about a dozen image models, including Flux.1/Kontext, Flux.3, Qwen Image and Qwen Image Edit, Z-Image and Ideogram 4. Comfy Desktop 1.3.0 or newer has a "Texture Generator" app. ComfyUI 0.49.0 or newer has the templates "Comfy Tatami: Image to Material" and "… Text to Material" ([image to material](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/image_tatami_i2mat.json), [text to material](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/image_tatami_t2mat.json)).
- **Model:** five LoRAs, one per map, finetuned from Marigold V2 on **Qwen-Image-Edit-2509**. The card ships `qwen_image_edit_2509_int8_convrot.safetensors`, three Marigold conditioning embeddings, three VAEs and the five LoRAs. It "performs best at 2k". End to end it takes 130 s on "the RTX Spark". No VRAM, RAM or disk figures are published. One reader's comment claims 73.65 GB of downloads, which is unverified.
- **Licence:** the weights are Apache-2.0, "Free for Commercial Use". No page states a licence for the generated maps or for the Qwen base model. Training data was 3,543 Quixel Megascans materials (Epic allowed AI training on 5 November 2026) and 2,869 MatSynth materials, whose licence isn't stated. The card asks users to cite Tatami and Marigold V2. Under ADR 0002, CC-BY-NC-level terms would be acceptable anyway.
- **Fit for Sonata:** tiling surfaces such as bark, rock, packed snow, ice and wood. It **does not make foliage cards:** it outputs no alpha, and a bough on a card is a cut-out, not a tiling surface.

## 6. This machine

- **Blender 4.0.2** (built 2023-12-05) at `C:\Program Files\Blender Foundation\Blender 4.0\blender.exe`. It runs headless with `blender --background --python script.py`, which needs no MCP. It is too old for the official Lab MCP, which needs 5.1+; a portable Blender 5.x zip can sit beside it. The community add-on works on 4.0.
- **`uv` and `uvx`** are in `~/.local/bin`. Python is 3.14 (Scoop). The community server asks for `--python 3.11`, which uv can fetch.
- **GPU: AMD Radeon RX 6600 XT, 8 GB** (RDNA2, Windows). No source shows Qwen-Image-Edit running on it. An fp8 or int8 Qwen Image Edit is about 19–20 GB plus about 8 GB for the text encoder, so local Tatami would mean heavy offloading at best. AMD's ComfyUI guides cover RDNA3 and RDNA4, not RDNA2 ([AMD ROCm blog](https://rocm.blogs.amd.com/artificial-intelligence/comfyui-radeon-9000/README.html)). Expect to run Tatami on **Comfy Cloud** ([shared workflow](https://cloud.comfy.org/?share=7fbfcf19af7f)); its price and output terms were not checked. Cycles baking in Blender can use the GPU through HIP on this card.
- **Disk:** 374 GB free on C:.

## 7. How the parts fit (my reading)

- **Driving Blender.** Headless scripts work today and are repeatable: a script in the repo rebuilds the asset from scratch, like `flat.mjs` rebuilds a render. An MCP server adds a live Blender the owner can watch and tweak. The official one also adds API and manual search, which helps an agent write current `bpy`. The two can coexist. Scripts stay the source of truth, and MCP is a window onto them.
- **What to take from blender-skills:** the reference analysis, the gap-list loop capped at 3 passes, the Match / Close / Miss checklist, the one-variable-per-pass rule, bake settings, the LOD and impostor tables, naming, and the GLB export settings. Re-home them in a Sonata skill that judges the result in the three.js app, not the Blender viewport. Installing the pack wholesale isn't needed.
- **For the spruce,** Blender gives what code could not easily do: real 3D snow lumps, and Cycles-baked AO and shading into the bough atlas (normal, AO, alpha). Hull normals come from the Data Transfer modifier off a cone. It also gives geometry-nodes variation for several tree layouts, and decimation or impostor baking for the far ring. Tatami fits the bark and the ground, not the boughs.
- **Load cost** becomes real: a GLB plus textures per asset. The code forest ships no files.
