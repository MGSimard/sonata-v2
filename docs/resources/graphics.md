# Graphics sources

Sonata draws with the Three.js WebGPU renderer and writes shaders in TSL. GLSL and engine-specific sources need porting. See the [README](README.md) for how to use and extend this list.

## Scans, textures and HDRIs

- [Poly Haven](https://polyhaven.com/) · CC0 · scanned models, 8K PBR textures, HDRIs. Its API lists every asset (`https://api.polyhaven.com/assets?type=models`) and its files (`https://api.polyhaven.com/files/<id>`). Used for the Winter Clearing rocks (`tools/blender/rock.py`) and the After Hours [walnut veneer](https://polyhaven.com/a/walnut_veneer_02).
- [ambientCG](https://ambientcg.com/) · CC0 · seamless PBR materials and HDRIs.
- [EmberGen free VDBs](https://jangafx.com/software/embergen/download/free-vdb-animations) · CC0 · smoke, fire and explosion simulations.

## Models and props

- [Open Grand](https://github.com/o-zhu/open_grand) · MIT · an 88-key concert grand for the browser. Used for Sonata's instrument geometry, action and materials.
- Adjustable piano benches · copyrighted, reference only · measured and looked at for Sonata's [own bench](../../tools/blender/README.md#piano-bench).
  - Used for size and range: [Yamaha No.500](https://usa.yamaha.com/products/musical_instruments/pianos/accessories/no500/specs.html) (660 × 372 mm, 406–560 mm high), Steinway's Largo through [Maene](https://www.maene.be/en_BE/steinway-largo-pianobench) (580 × 420 mm, 450–590 mm) and Jansen's artist bench through [Heid Music](https://www.heidmusic.com/jansen-artist-piano-bench-polished-ebony/) (546 × 419 mm, 457–533 mm). The last two are dealers' figures. Maene's page blocks scripts, so its figures come from a search result.
  - Used for the mechanism: [Thomann KB-47BP](https://www.thomannmusic.com/thomann_kb_47bp.htm), photographed raised and with its seat off, and a technician's [photo from below](https://my.ptg.org/discussion/boston-adjustable-bench-mechanism-repair) of a Boston bench. Both show one screw with opposite threads driving two pairs of crossed arms.
  - Used for the tufting: [Vanda King's Jansen photos](https://www.vandaking.com/jansen-artist-piano-bench.html).
  - Judged, not used: the No.500's gas-spring columns look modern beside this piano. [K&M 13981](https://www.thomannmusic.com/km_piano_bench_13981.htm) and [Poppler's J850](https://www.popplersmusic.com/item/J850/) added nothing. An [Etsy listing](https://www.etsy.com/listing/821534905) for a bare mechanism refused access.
- Steinway key height · reference only · 28⅛″ from floor to white keys, from [Stan Watkins](https://www.stanwatkinspiano.com/blog/key-features-in-a-student-piano), a teacher's blog. Weak, but it sets the height of Sonata's piano. No figure from Steinway was found.
- [Sketchfab](https://sketchfab.com/) · licence per model · the API's CC0 filter is `licenses=7c23a1ba438d4306920229c12afcb5f9`. Used for the [mannequin](https://sketchfab.com/3d-models/manniquin-babe04dee6364b3a919abe60ead0724b) (CC BY-NC). Judged for snowy spruce: nothing passed.
- [Kenney](https://kenney.nl/assets) · CC0 · modular low-poly 3D, 2D, audio and UI kits.
- [Quaternius](https://quaternius.itch.io/150-lowpoly-nature-models) · CC0 · low-poly packs, nature included.
- [Open Source 3D Assets](https://github.com/ToxSam/open-source-3D-assets) · CC0 registry, licence per pack · 991+ GLB models in a JSON registry that ships its own `AGENTS.md`.
- [Met Open Access](https://www.metmuseum.org/art/collection) · public domain works marked Open Access · artworks for framed prints. Used for the After Hours entrance etching.
- [Mint](https://mint.gg/) · CC0 · free models. Judged: its spruces are AI-generated, with the wrong shape and no detail.
- [Fab](https://www.fab.com/) · Fab Standard or paid · Megascans and marketplace models. Judged: the Standard licence requires keeping end users from extracting content, which a web page cannot do. Reference only.

The `sonata-foliage` skill sets the order for sourcing vegetation and how to judge it.

## Characters, rigging and animation

- [Handcraft](https://kevintngo.github.io/handcraft/) · MIT · 64 hand animations at 60 fps for Blender, glTF and Unreal.
- [Humanoit](https://github.com/azakhary/humanoit) · MIT code, third-party asset terms apply separately · browser editor for characters, hair and cloth, with an MCP server that needs a local companion.
- [Mesh2Motion](https://mesh2motion.org/) · MIT code, CC0 assets · auto-rigger and animation export.
- [SkinTokens](https://github.com/VAST-AI-Research/SkinTokens) · MIT · model that rigs and skins meshes automatically.
- [AccuRIG](https://actorcore.reallusion.com/auto-rig) · freeware · desktop auto-rigger with clean finger weights.
- [Mixamo](https://www.mixamo.com/) · free account · biped auto-rig and a mocap library.

## Shaders, lighting and VFX

- [Speedball GI](https://github.com/norio/speedball-gi) · MIT · DDGI bounce lighting on the Three.js WebGPU renderer.
- [Tidewater](https://github.com/dgreenheck/tidewater) · MIT · WebGPU and WGSL: FFT ocean, volumetric clouds, sky, GTAO.
- [Clearwater](https://github.com/Aureliengmz/clearwater) · MIT · single-file WebGL2 FFT shallow water with caustics and Fresnel.
- [Shadertoy](https://www.shadertoy.com/) · reference · GLSL shaders with a live sandbox.
- [The Book of Shaders](https://thebookofshaders.com/) · free · step-by-step interactive GLSL guide.
- [Inigo Quilez](https://iquilezles.org/) · free · SDFs, raymarching and procedural maths.
- [Effekseer](https://effekseer.github.io/en/) · MIT · particle editor with a web runtime.
- [Godot Shaders](https://godotshaders.com/) · CC0, MIT or GPLv3 per shader · community shaders for Godot.
- [Keijiro Takahashi's repos](https://github.com/keijiro) · MIT or Unlicense · VFX Graph, shader and rendering experiments for Unity.

## Three.js projects to learn from

- [Three.js Playground](https://github.com/ryanfitzpatrickio/threejs-playground) · MIT · WebGPU, TSL and Rapier genre examples: city chunks, parkour.
- [Tokyo Platform](https://github.com/norio/tokyo-platform) · MIT code, CC0 assets · first-person Three.js station and city.
- [Bruno Simon, Folio 2025](https://github.com/brunosimon/folio-2025) · MIT · 3D driving world with vehicle physics.
- [Godot demo projects](https://github.com/godotengine/godot-demo-projects) · MIT · official Godot gameplay and rendering demos.

## Art and technique references

- [80.lv](https://80.lv/) · breakdowns of real-time environments. The snow and foliage articles used so far are summarised in `docs/research/foliage-entries.md`.
- Botanical archives and snow science for the spruce (Yale Nature Walk, Archivio Flora VdA, Plantarium, NSIDC) are linked in `docs/research/winter-clearing-spruce.md`.
- Product pages make good material references: rugs, velvet, limewash and slatwall for After Hours are linked from each object's page in `docs/scenes/after-hours/`.
- [The Level Design Book](https://book.leveldesignbook.com/) · free · 3D level design and blockouts.
- [Red Blob Games](https://www.redblobgames.com/) · free · interactive guides to pathfinding, hex grids and procedural generation.
