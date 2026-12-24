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

Cloudflare builds every push to `master` and puts it live at [sonata.mgsimard.dev](https://sonata.mgsimard.dev). `pnpm exec cf deploy ./dist --dry-run` checks a build without uploading it.

## How it's built

Vite and TypeScript. The interface is Solid 2 with ui-sdk. Audio runs on the native Web Audio API with an AudioWorklet limiter. Sonata's own WebGPU engine in `src/render/` draws the Scene on an OffscreenCanvas in a worker, so graphics stay off the main thread where input and audio scheduling live. Firefox and browsers without WebGPU get the same engine on WebGL2, from `src/render/webgl/`. The build translates its shaders (`tools/webgl/`).

[`GLOSSARY.md`](GLOSSARY.md) defines the project's terms. [GitHub Issues](https://github.com/MGSimard/sonata-v2/issues) tracks specs and ongoing work. See [CONTRIBUTING.md](CONTRIBUTING.md) to report bugs, suggest changes, share a sheet, or send a pull request.

## Licence

The code is under the [MIT licence](LICENSE).

The sounds, models and fonts are by other people and keep their own licences:

| Asset | Source | Licence |
| --- | --- | --- |
| Grand and Mellow sounds | Accurate-Salamander and Noct-Salamander 6.3 by Chisato Yamauchi, based on the Salamander Grand Piano by Alexander Holm | CC BY 4.0, CC BY 3.0 |
| Bright sound | Steinway B from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) | CC0 1.0 |
| Felt sound | [Fuchs & Möhr Felt Piano](https://www.polyphone.io/en/soundfonts/pianos/683-fuchs-mohr-felt-piano) by Tom Guder | Public domain |
| Grand piano | [Open Grand](https://github.com/o-zhu/open_grand) by Oliver Zhu and Open Grand contributors | [MIT](public/piano/Open-Grand-LICENSE.txt) |
| Fonts | Figtree, Fira Code and Newsreader | SIL Open Font License 1.1 |

The songs in [`collection/`](collection/) are keyboard arrangements of music by their credited composers, who hold the rights to the original works.
