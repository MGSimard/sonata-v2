# Interface sources

See the [README](README.md) for how to use and extend this list.

## Game UI and UX

- [Game UI Database](https://www.gameuidatabase.com/) · reference · searchable menus, HUDs and screens from thousands of games.
- [Interface In Game](https://interfaceingame.com/) · reference · breakdowns of real game UI and UX.
- [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/) · free · checklist of accessibility basics.
- [Lospec](https://lospec.com/) · free · colour palettes, art references and pixel-art tools.

## Sheet readers and music apps

The help pages of forScore, Newzik, piaScore, Soundslice, MuseScore, Henle, OnSong, SongBook Pro, Ultimate Guitar, PromptSmart, Synthesia, flowkey, Tomplay and Metronaut are linked by topic (page turns, autoscroll, fitting, gestures) in `docs/research/sheet-reader-layout.md`.

How far ahead players read, and how spacing helps, is in `docs/research/sheet-notation.md`:

- [Perra et al., Review on Eye-Hand Span in Sight-Reading of Music](https://bop.unibe.ch/JEMR/article/download/7845/11197/34672) · reference · how far ahead players see. The PDF downloads.
- [Stenberg and Cross, White spaces, music notation and the facilitation of sight-reading](https://pmc.ncbi.nlm.nih.gov/articles/PMC6439220) · reference · abstract only so far. PMC, Nature and Springer refuse automated access.
- [LilyPond, horizontal spacing](https://lilypond.org/doc/v2.26/Documentation/notation/horizontal-spacing-overview) · reference · the rule engravers use for the room each note gets.

How Virtual Piano, Perfect Piano, Online Piano, MidiToVirtualPianoMacro, midi-converter, shhh and roblox-piano-player write sharps and handle other keyboards is in `docs/research/keyboard-symbols.md`, with links.

## Web platform

- [MDN](https://developer.mozilla.org/) · reference · APIs and CSS properties, with browser support.
- [Keyboard Map](https://wicg.github.io/keyboard-map/) · draft spec, Chromium only · tells a page what each key types without Shift. Good for letters, not for Shift symbols: `docs/research/keyboard-symbols.md`.
- [xkeyboard-config's US layouts](https://github.com/xkbcommon/libxkbcommon/blob/master/test/data/symbols/us) · reference · what every key types on Linux. Used for Colemak, which Windows doesn't ship.
- [CSS Working Group drafts](https://drafts.csswg.org/) · specs · multi-column, fragmentation and `text-fit` were read for the sheet reader.
- [Readium CSS](https://readium.org/css/docs/CSS04-multicolumn_layout.html) · reference · how e-readers choose one or two columns.
- [Firefox's wheel events](https://github.com/mozilla-firefox/firefox/blob/main/dom/events/WheelEvent.cpp) · MPL 2.0 · why one notch comes as 6 lines on Windows' default of 3 (`mousewheel.system_scroll_override`), while `wheelDeltaY` stays at 120. Transpose and Volume count notches from it.

## Icons and type

- [game-icons.net](https://game-icons.net/) · CC BY 3.0, needs credit · 4,100+ vector game icons. Sonata draws its own icons with the `sonata-icons` skill, so use these as silhouette references.
- [Figtree](https://github.com/erikdkennedy/figtree), [Newsreader](https://github.com/productiontype/Newsreader) and [Fira Code](https://github.com/tonsky/FiraCode) · OFL · the shipped fonts, in `public/fonts/` with their licences. `tools/prepare-fonts.py` cuts them from the [Google Fonts](https://github.com/google/fonts) builds. Fira Code's own release has a different em size, so it renders larger.
