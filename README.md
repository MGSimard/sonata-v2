# Sonata

A virtual piano you play from your computer keyboard or by touch, set inside a 3D scene. Each key you hold leaves a holographic stem in the space around the piano, as long as you held it.

- All 88 keys, mapped by physical key position: at zero transpose, `1` through `m` cover C2 to C7. Shift plays the sharp, and CTRL (or the rebindable backquote) reaches the notes past either end.
- Four piano sounds: Grand, Bright, Mellow and Felt.
- Hold or toggle sustain pedal, transpose from −15 to +12, and volume up to 200%.
- An optional on-screen keyboard for mouse and multitouch.
- A sheet reader with a collection of songs written as the keys to press.
- An orbiting camera or a first-person seat at the piano.

## Running it

You need Node 25 or later and pnpm 12.

```sh
pnpm install
pnpm dev
```

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Typecheck and build to `dist/` |
| `pnpm preview` | Serve the production build |
| `pnpm test` | Run the test suite |

## How it's built

Vite and TypeScript. The interface is Solid 2 with ui-sdk. Audio runs on the native Web Audio API with an AudioWorklet limiter. Three.js draws the scene with WebGL2 in an OffscreenCanvas worker, so graphics stay off the main thread where input and audio scheduling live.

The reasons behind these choices are in [`docs/adr/`](docs/adr/). [`GLOSSARY.md`](GLOSSARY.md) defines the project's terms. [GitHub Issues](https://github.com/MGSimard/sonata-v2/issues) tracks specs and ongoing work. See [CONTRIBUTING.md](CONTRIBUTING.md) to report bugs, suggest changes, share a sheet, or send a pull request.

## Licence

The code is under the [MIT licence](LICENSE).

The sounds, models and fonts are by other people and keep their own licences:

| Asset | Source | Licence |
| --- | --- | --- |
| Grand and Mellow sounds | Accurate-Salamander and Noct-Salamander 6.3 by Chisato Yamauchi, based on the Salamander Grand Piano by Alexander Holm | CC BY 4.0, CC BY 3.0 |
| Bright sound | Steinway B from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) | CC0 1.0 |
| Felt sound | [Fuchs & Möhr Felt Piano](https://www.polyphone.io/en/soundfonts/pianos/683-fuchs-mohr-felt-piano) by Tom Guder | Public domain |
| Mannequin | [Manniquin](https://sketchfab.com/3d-models/manniquin-babe04dee6364b3a919abe60ead0724b) by Lluc Guardiolaa | CC BY-NC 4.0 |
| Grand piano | [Open Grand](https://github.com/o-zhu/open_grand) by Oliver Zhu and Open Grand contributors | [MIT](public/piano/Open-Grand-LICENSE.txt) |
| Piano bench | [Grand Piano](https://tevy.dev/models/grand-piano) by tevy | CC0 1.0 |
| Fonts | Figtree, Fira Code and Newsreader | SIL Open Font License 1.1 |

The mannequin is licensed for non-commercial use only, so Sonata as a whole can't be used commercially while it ships that model.

The songs in [`collection/`](collection/) are keyboard arrangements of music by their credited composers, who hold the rights to the original works.
