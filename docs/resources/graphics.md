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

- [Handcraft](https://github.com/kevintngo/handcraft) · [MIT](https://github.com/kevintngo/handcraft/blob/main/LICENSE) · 64 hand animations at 60 fps for Blender, glTF and Unreal. The [catalogue](https://github.com/kevintngo/handcraft/blob/main/library/catalog.json) has no piano performance. Use the [viewer](https://kevintngo.github.io/handcraft/) for [pianist](../scenes/pianist.md) motion study only.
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

- [Death Billiards](https://madhouse.co.jp/works/movie_dathbilliards/) · copyrighted, reference only · the owner's three stills and [VAP's trailer at 0:19](https://www.youtube.com/watch?v=gIjXmuei4T0&t=18s) informed the [pianist](../scenes/pianist.md). The tapered forearms, narrow wrist joints and curved fingers read well at the keys.
- Madhouse · copyrighted, reference only · [film artwork](https://madhouse.co.jp/special2/dathbilliards/), [trailer](https://www.youtube.com/watch?v=BhmQ7pHlyo0), [director Q&A](https://madhouse.co.jp/special2/dathbilliards/qanda.html?r=1), [TV credits](https://madhouse.co.jp/works/tv_deathparade/) and [animation notes](https://madhouse.co.jp/special2/deathparade/column.html). Production context and thread effects for the [mannequin study](../research/piano-mannequin.md).
- VAP · copyrighted, reference only · [Death Parade](https://www.vap.co.jp/deathparade/), [introduction](https://www.vap.co.jp/deathparade/introduction/), [glossary](https://www.vap.co.jp/deathparade/introduction/words.html), [characters](https://www.vap.co.jp/deathparade/character/), [episodes](https://www.vap.co.jp/deathparade/story/) and [specials](https://www.vap.co.jp/deathparade/special/). The glossary explains the dolls' role but leaves their material open.
- VAP · copyrighted, reference only · [video gallery](https://www.vap.co.jp/deathparade/movie/), [second trailer](https://www.youtube.com/watch?v=n9lr8jqI-24) and previews for episodes [7](https://www.youtube.com/watch?v=2sRhQp8oH4k) and [8](https://www.youtube.com/watch?v=PVT4rPbQeno). The first trailer above gives the clearest match.
- Death Parade programme listings · copyrighted, reference only · [Nippon TV](https://www.ntv.co.jp/deathparade/) ([English](https://www.ntv.co.jp/english/pc/2014/12/death-parade.html)), [Apple TV](https://tv.apple.com/us/episode/alcohol-poison/umc.cmc.avsa6a9a46alfq8k10zsvbl?showId=umc.cmc.4vq9vsl5ne3ud77ghtmze808d), [Google Play](https://play.google.com/store/tv/show/Death_Parade_Original_Japanese_Version?id=iZudB9Py2Ds), [Prime Video](https://www.primevideo.com/detail/0JY9BARN3G7T0BBIFPH2AWWGZO) and [d Anime Store](https://animestore.docomo.ne.jp/animestore/ci_pc?workId=11605&partId=11605007). Apple TV identifies episode 7 as the explanation for Decim assembling mannequins.
- [ANSUR II](https://www.openlab.psu.edu/ansur2/) · US Army data, no licence stated · body measurements of 4,082 men and 1,986 women from 2012, with a [summary report](https://tools.openlab.psu.edu/publicData/ANSURII-TR15-007.pdf). It gave the pianist's 1.80 m proportions in the [posture research](../research/pianist-posture.md). Filter the [male data](https://tools.openlab.psu.edu/publicData/ANSUR_II_MALE_Public.csv) by stature rather than scaling the means.
- [Best Mannequins B. Casual](https://www.archiexpo.com/prod/best-mannequins-bv/product-4655965-2559356.html) · product listing, read from a search summary · an abstract male shop mannequin: 188 cm tall, chest 98 cm, waist 76 cm, hips 84 cm. A floor for how slim the pianist can be and still read as a man.
- [Side view of person playing piano](https://commons.wikimedia.org/wiki/File:Side_view_of_person_playing_piano.jpg) · CC BY 4.0, reference only · a bare forearm at the keys, seen from the side. The elbow sits no higher than the wrist, the top edge runs straight and the fullness hangs below. It corrected the pianist's forearms.
- Piano and bench dimensions · copyrighted, reference only · [Yamaha FAQ](https://faq.yamaha.com/fr/s/article/000001202?language=en_US) for the height of a grand's keys, [Yamaha No.500](https://usa.yamaha.com/products/musical_instruments/pianos/accessories/no500/specs.html) for a concert bench's range, Jansen's artist bench through [Vanda King](https://www.vandaking.com/jansen-artist-piano-bench.html) and Steinway's Largo through [Maene](https://www.maene.be/en_BE/steinway-largo-pianobench). The Jansen and Steinway figures come from dealers. The [Stan Watkins](https://www.stanwatkinspiano.com/blog/key-features-in-a-student-piano) Steinway key height comes from a teacher's blog and is weak.
- Historical piano methods · public domain · [Czerny's *Letters to a Young Lady*](https://en.wikisource.org/wiki/Letters_to_a_Young_Lady_(Czerny)/Letter_1) and [Hofmann's *Piano Playing*](https://www.gutenberg.org/ebooks/39211). Czerny's first letter is the most exact old source on seat height, elbows, fingers and thumb.
- Piano posture guidance · copyrighted or CC BY, reference only · [Yamaha's guide](https://www.yamaha.com/en/musical_instrument_guide/piano/play/play002.html), [BAPAM's *The Healthy Pianist*](https://www.bapam.org.uk/?p=59585), [James 2018](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2018.02125/full) and Chang's [*Fundamentals of Piano Practice*](https://fundamentals-of-piano-practice.readthedocs.io/chapter1/ch1_procedures/II.3.html), which is not academic. They give rules in words, not measurements.
- Measured pianist posture · copyrighted or CC BY, reference only · [Shamoto 2013](https://digital.library.unt.edu/ark:/67531/metadc271895/m2/1/high_res_d/dissertation.pdf) for 39 pianists' benches, trunk lean and head drop, [Kaufman-Cohen et al. 2018](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0208788) for elbow and wrist angles, [Goebl and Palmer 2013](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0050901) for finger and wrist angles in figures, and [Turner's thesis](https://opus.uleth.ca/server/api/core/bitstreams/c0b2c024-c996-4f83-bef8-4881215635a8/content) for two elite pianists' bench positions. These were the best numbers found.
- Piano studies judged of little use for posture · reference only · [Tominaga et al. 2016](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0161324) and [Lin et al. 2024](https://www.mdpi.com/1424-8220/24/4/1221) give no angles in the text. [Clemente et al. 2014](https://pubmed.ncbi.nlm.nih.gov/25194112/) was read as an abstract only. [Wong et al. 2022](https://revuemusicaleoicrm.org/rmo-vol9-n2/relationship-between-pianists-perceptions/) gives no baseline values, and [its companion paper](https://journals.sagepub.com/doi/10.1177/20592043221137887) refused access. [Zhang and Li 2025](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2025.1601818/full) relies on self-report. The reviews by [Jurinić et al. 2025](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2025.1690422/full) and [Rousseau et al. 2023](https://researchonline.ljmu.ac.uk/id/eprint/17585/) give no posture values. [Turner et al. 2022](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2022.838554/full), [Lee 2010](https://www.usf.edu/arts/music/documents/about/sang-hie-lee-hand-biomechanics-in-skilled-pianists-playing-a-scale-in-thirds.pdf) and [Honarmand et al. 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC5788778/) also give none.
- Glenn Gould's chair · copyrighted, reference only · the [Glenn Gould Foundation](https://www.glenngould.ca/2021/06/23/on-goulds-signature-chair/) and [The Canadian Encyclopedia](https://www.thecanadianencyclopedia.ca/en/article/glenn-gould). His seat was 14 inches high, against a standard bench's 20.
- [Online Anthropometry, 1.9 Corrections](https://personal.cityu.edu.hk/meachan/Online%20Anthropometry/Chapter1/Ch1-9.htm) · City University of Hong Kong course notes · subtract 40 mm from erect seated measurements for slump. No source is cited, so the figure is weak.
- [80.lv](https://80.lv/) · breakdowns of real-time environments. The snow and foliage articles used so far are summarised in `docs/research/foliage-entries.md`.
- Botanical archives and snow science for the spruce (Yale Nature Walk, Archivio Flora VdA, Plantarium, NSIDC) are linked in `docs/research/winter-clearing-spruce.md`.
- Product pages make good material references: rugs, velvet, limewash and slatwall for After Hours are linked from each object's page in `docs/scenes/after-hours/`.
- [The Level Design Book](https://book.leveldesignbook.com/) · free · 3D level design and blockouts.
- [Red Blob Games](https://www.redblobgames.com/) · free · interactive guides to pathfinding, hex grids and procedural generation.
