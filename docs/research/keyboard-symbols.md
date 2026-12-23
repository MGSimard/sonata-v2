# Which symbols to show for sharps on the number keys

Research for issue #26, December 2026. A US keyboard types `^` with Shift+6. A Canadian French one types `?` and a German one `&`. Can Sonata show each player the symbol their own keyboard types?

**Verdict: no, not reliably. Sharps on the number keys are written `! @ $ % ^ * (` for everyone, as every virtual piano sheet does. Letters do follow the player's keyboard, because the browser reports those.**

## What a browser can tell a page

`navigator.keyboard.getLayoutMap()` is the only way to ask.

- It gives what each key types **without** Shift, and never the layout's name. [Chromium's Windows code](https://github.com/chromium/chromium/blob/main/ui/events/keycodes/dom/dom_keyboard_layout_map_win.cc) looks keys up with "all keys up". The macOS and Linux versions do the same.
- It only exists in Chromium browsers ([MDN's data](https://github.com/mdn/browser-compat-data/blob/main/api/Keyboard.json)). Firefox and Safari don't have it, and [Mozilla's position is negative](https://github.com/mozilla/standards-positions/issues/300) because it helps identify people.
- It can describe a different layout from the active one. When the active layout has no Latin letters, such as Greek or Russian, it returns the first installed layout that does ([source](https://github.com/chromium/chromium/blob/main/ui/events/keycodes/dom/dom_keyboard_layout_map_base.cc)).
- Chromium has no event for a layout change ([its interface file](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/modules/keyboard/keyboard.idl) lists none), so the answer goes stale if the player switches.
- On Android, Chrome's code [returns an empty map](https://github.com/chromium/chromium/blob/main/content/browser/renderer_host/render_widget_host_view_base.cc) instead of an error. That is read from the source, not seen on a device. Sonata uses the QWERTY letter for any key the browser leaves out.

## Ways to get the symbol anyway

- **Recognise the keyboard by its unshifted keys, then look its symbols up in a table.** Built and removed. The table is written by hand, so it is a guess for every keyboard nobody checked. Against 112 Windows layouts it was exact on 83, kept the US symbols on 14 whose Shift types digits, and was wrong on 15. Inuktitut Latin types digits with Shift but looks identical to a US keyboard, so no table can be complete. It does nothing in Firefox and Safari.
- **Learn it from real key presses** (`event.key` when Shift+6 is pressed). This is the true symbol, in every browser. But a Sheet is read before it is played, so the symbols would be wrong first and then change while the player reads.

## Letters are different

Without Shift is all a letter needs, and its capital follows from it. Capitals came out right on 95 of the 98 Windows layouts with Latin letters. The other three (Turkish F and two Azerbaijani) only miss the dot on `İ`.

## What virtual piano sheets do

- Converters and players share one fixed order, `1!2@34$5%6^78*9(0qQwWeErtTyYuiIoOpPasSdDfgGhHjJklLzZxcCvVbBnm`: for example [MidiToVirtualPianoMacro](https://github.com/Stereo101/python-MidiToVirtualPianoMacro), [midi-converter](https://github.com/ArijanJ/midi-converter) and [shhh](https://github.com/woahwoahwoahwoahwoahwoah/shhh), which calls it "the standard 61-key layout".
- [Virtual Piano](https://virtualpiano.net/) reads the key's number and the Shift state, then uses its own fixed table: Shift with the 6 key is always `^`, whatever the keyboard types. So `^` is the name of a key press there, not the character typed. Nothing in the part of its script that could be read handles other layouts. Its help pages refuse automated readers, so they weren't checked.
- [Perfect Piano](https://perfectpiano.net/virtual-piano/) and [Online Piano](https://online-piano.io/keyboards/azerty/) play by key position like Sonata, and both say their on-screen letters are the US ones.
- No site was found that rewrites sheets for other keyboards. One desktop player, [roblox-piano-player](https://github.com/LoNE-W0LvES/roblox-piano-player), offers a QWERTY, AZERTY or QWERTZ choice.
