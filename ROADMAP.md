# Sonata V2 roadmap

The [first milestone spec](https://github.com/MGSimard/sonata-v2/issues/1) covers the prototypes and playable test scene. The owner accepted the local piano as the baseline. Deployment is deferred. The 20 ms audio target remains unverified on wired audio.

See the [glossary](GLOSSARY.md) for terms, the [decision records](docs/adr/) for engineering choices and the [brainstorm](BRAINSTORM.md) for the original goals and ideas. Detailed milestone specs live in GitHub Issues.

## Agreed features after the playable piano

The planning discussion left the order open.

- **Sheets.** Players read keyboard characters in a draggable, resizable panel while playing. Each Sheet has a title, the song’s release date, a transpose value and the notes. The author and a YouTube link to the original song are optional. Include the owner’s collection, allow players to paste and save their own Sheets in the browser, and support local import and export. Sonata never plays Sheets automatically.
- **Soundfonts.** Add Bright and Mellow alongside Grand. Load only the selected soundfont.
- **Piano and character.** Replace the placeholders with an open-lid grand and a swaying mannequin.
- **Scenes.** Let players choose a scene with its own lighting, atmosphere and stems. Give background sounds and subtle room reverb separate switches.

MIDI, velocity input and other instruments remain deferred.

## Proposed next step

Write the Sheets milestone spec. Start with one local Sheet that a player can paste, move, resize and read while playing. Decide how editing hands keyboard input back to the piano, how opening a Sheet affects transpose, and how saved Sheets travel between browsers. The first interaction to verify is that typing notes into the editor stays silent and playing resumes immediately after editing.
