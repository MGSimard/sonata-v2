# Audio sources

See the [README](README.md) for how to use and extend this list.

## Piano samples

- [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano) · CC BY 3.0 · Yamaha C5, AB pair about 12 cm above the strings, so almost no room. The recordings behind Grand and Mellow.
- [Accurate-Salamander and Noct-Salamander](https://www.ir.isas.jaxa.jp/~cyamauch/AccurateSalamander/) · CC BY 4.0 · Chisato Yamauchi's editions of Salamander, mirrored on [archive.org](https://archive.org/download/httpswww.ir.isas.jaxa.jpcyamauchaccuratesalamander/). Used for Grand and Mellow.
- [VCSL](https://github.com/sgossner/VCSL) · CC0 · Versilian Community Sample Library. Its Steinway B close microphones are used for Bright.
- [Fuchs & Möhr Felt Piano](https://www.polyphone.io/en/soundfonts/pianos/683-fuchs-mohr-felt-piano) · public domain · Tom Guder's felt upright, mirrored in [cueharbor/starter-instruments](https://huggingface.co/datasets/cueharbor/starter-instruments). Used for Felt.
- [Headroom Piano](https://github.com/sfzinstruments/BengtNilsson.HeadroomPiano) · CC BY 4.0 · Yamaha C3 with close and Decca-tree room microphones. Auditioned as Bright 3 and Mellow 3, not chosen.
- [Splendid Grand Piano](https://github.com/sfzinstruments/SplendidGrandPiano) · no licence in the repo · Steinway. Auditioned as Bright 4, not chosen.
- [Meta Open Sound](https://github.com/facebookincubator/Meta-open-sound) · CC0 · piano and guitar samples plus game and VR effects. Its piano was downloaded for auditions.
- [Polyphone soundfonts](https://www.polyphone.io/en/soundfonts) · licence per soundfont · SF2 instrument library.

## Effects and ambience

- [Freesound](https://freesound.org/) · CC0 or CC BY per sound · filter by licence. Used for Winter Clearing's spruce creaks and owl, all CC0 (sources in `docs/scenes/winter-audio.md`).
- [Sonniss GDC bundles](https://sonniss.com/gameaudiogdc/) · royalty-free, no credit, no AI training · gigabytes of studio effects and foley.
- [OpenGameArt](https://opengameart.org/) · CC0 or CC BY per item · music, loops and effects.
- [ChipTone](https://sfbgames.itch.io/chiptone) · free tool, CC0 output · browser effects generator for UI, retro and quick prototypes.

## Sound design references

- [Gris, by its sound designer Rubén Rincón](https://medium.com/@rubenrincon/gris-eng-873e9a3fa374) · reading only · ambience muted when a colour returns, few sounds at once, wide loudness range, the singer's voice in the creatures. Used for Answering Hills' sound.
- [Gris, Nomada Studio interview](https://specialreservegames.com/blog/nomada-gris-b42a06/) · reading only · the composer linked certain chords to colours. Blocks scripts, but the Wayback Machine has it.
- [Gris, Berlinist interview](https://gamemusic.net/?p=20097) · reading only · much of the ambient score came from one Yamaha VSS-33 keyboard.

## Acoustics

Ring times, absorption coefficients and listening-room standards, each with its source, are in `docs/research/after-hours-acoustics.md`. The two tools worth reaching for again:

- [pyroomacoustics materials database](https://pyroomacoustics.readthedocs.io/en/stable/pyroomacoustics.materials.database.html) · absorption coefficients by material and frequency band.
- [Sengpiel RT60 calculator](https://sengpielaudio.com/calculator-RT60Coeff.htm) · ring time from room size and surfaces.

### After Hours weather

- [Cabin · rain spectrum and thunder level](https://www.youtube.com/watch?v=WUbpXWW1qN4) · reference only · measured, no redistribution.
- [Hotel · rain spectrum and thunder level](https://www.youtube.com/watch?v=mPZkdNFkNps) · reference only · measured, no redistribution.
- [Bedroom · more frequent transients](https://www.youtube.com/watch?v=77glrCz-vEA) · reference only · measured, no redistribution.
- [Small house · fewer transients](https://www.youtube.com/watch?v=QH-3GwAVI5o) · reference only · measured, no redistribution.
- [Window storm · densest transients](https://www.youtube.com/watch?v=rt_i7pqZNpo) · reference only · measured, no redistribution.
- [Rain behind window by Mjeno](https://freesound.org/people/Mjeno/sounds/399282/) · CC0 · Open window, equalised for the continuous loop.
- [Heavy Rain Behind A Window by unfa](https://freesound.org/people/unfa/sounds/533154/) · CC0 · Indoor recording, twelve isolated pane hits.
- [Distant Thunder by richwise](https://freesound.org/people/richwise/sounds/361401/) · CC0 · Five distant thunder cuts.
- [Distant rumbles by richwise](https://freesound.org/people/richwise/sounds/584946/) · CC0 · Two rolling thunder cuts.
- [Indoor Thunder Through Window by ESKVY](https://freesound.org/people/ESKVY/sounds/859869/) · CC0 · One rumble recorded through closed glass.
- [Rain_Heavy_Indoors recording.wav by KaleidacousticsAudio](https://freesound.org/people/KaleidacousticsAudio/sounds/630425/) · CC0 · Closed windows, only 0.01 detected transients/s. Too smooth for the target on its own.
- [steady_rain_room_window_indoor.wav by musicalmorsels](https://freesound.org/people/musicalmorsels/sounds/510488/) · CC0 · Closed sill, too many strong impacts.
- [Heavy Rain Indoors - Window closed by cinnxi](https://freesound.org/people/cinnxi/sounds/854720/) · CC0 · Loud ledge impacts, rejected.
- [Interior Rain by Vrymaa](https://freesound.org/people/Vrymaa/sounds/810879/) · CC0 · Skylight, overhead perspective.
- [Rain under the Window by HOrvi64](https://freesound.org/people/HOrvi64/sounds/832060/) · CC0 · Roof window, overhead perspective.
- [Stereo Rain + Thunder + Hail Storm (Indoor Recording) by musicvision31](https://freesound.org/people/musicvision31/sounds/431787/) · CC0 · Hail on glass, rejected.
- [Deszczyk pada, a my w domu.WAV by Karola3206](https://freesound.org/people/Karola3206/sounds/476095/) · CC0 · Kitchen noise, rejected.
- [Rain - medium to heavy rainfall with occasional distant thunder by mellow_minx](https://freesound.org/people/mellow_minx/sounds/826231/) · CC0 · Open door, comparison only.
- [Heavy_Rain_Distant_Thunder.wav by morvei01](https://freesound.org/people/morvei01/sounds/352850/) · CC0 · Bathroom window, comparison only.
- [Rolling_Distant_Thunder_In_Heavy_Rain_05 by BlondPanda](https://freesound.org/people/BlondPanda/sounds/778373/) · CC0 · Heavy downpour, comparison only.
- [rainstorm with distant thunder.wav by hairpin79](https://freesound.org/people/hairpin79/sounds/317481/) · CC0 · Distant storm with changing rain level, comparison only.
- [thunder and gentle rain_01.flac by wwstudioswastaken](https://freesound.org/people/wwstudioswastaken/sounds/641055/) · CC0 · Outdoor doorstep, comparison only.
- [Distant Thunder 1 by Fission9](https://freesound.org/people/Fission9/sounds/581122/) · CC0 · Rolling thunder, comparison only.
- [Thunder Outside.wav by ecfike](https://freesound.org/people/ecfike/sounds/160995/) · CC0 · Indoor storm, comparison only.
- [Bass Rumble In The Distance by BrainClaim](https://freesound.org/people/BrainClaim/sounds/273805/) · CC0 · Filtered river, rejected.
