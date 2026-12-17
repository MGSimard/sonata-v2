# Sheet reader layout: how hands-busy readers avoid scrolling

Research for the sheet reader in `src/ui/SheetReader.tsx`. Today the reader has a Pages control (1–4) that sets a CSS column count, with `column-fill: auto`, a fixed panel height, and pages turned by a keyboard/MIDI control or the wheel. The prototype on the table would pick the fewest columns that fit the whole sheet, show "1 / 3", and fade an edge only when the sheet can't fit.

For scale: the five sheets in `collection/` have 10 to 54 lines of notes. Their longest lines are 32 to 89 characters. The sample `collection/kensuke-ushio-lit.md` has 54 lines, with a median of 19 characters, 90% of lines at 29 or fewer, and a longest line of 32. Lines are short and uneven, and a few long lines set the column width.

Sections 1–6 are findings, each with a link. Section 7 is my own ideas. Where a source failed to load or only a secondhand copy exists, the text says so.

## 1. Sheet-music readers

### forScore

- **Performance mode** "disables most gestures and controls to allow you to focus entirely on your music". It removes "the possibility of unintentionally triggering annotations or other features", and "the forward page turn zone is enlarged to take up the right two-thirds of the screen" ([forScore KB: performance mode](https://forscore.co/kb/performance-mode/)).
- **Half-page turns** split a turn into two steps, "like a farmhouse door". The first tap shows the top half of the next page above the bottom half of the current page, and the second tap finishes the turn. A divider marks the split, and the player can drag it. Its position "is saved per page of score" ([forScore: Half-page Turns](https://forscore.co/?p=769), [forScore: half-page turns](https://forscore.co/?p=345)). Half turns "are only available in portrait orientation (or in Split Screen views that can display an entire page)" ([forscore.co/?p=769](https://forscore.co/?p=769)).
- **Multiple pages at once**: two-up is offered "when your device is in landscape orientation, or whenever forScore's window is too short to display a standard portrait-oriented page". "forScore 14.1 or later displays up to five pages at once based on the window's current size and aspect ratio." A long press can force 2 or 3 pages ([forScore: viewing multiple pages at a time](https://forscore.freshdesk.com/support/solutions/articles/151000204882)). So the count is chosen from the window shape, and a manual override is still available.
- **Hands-free turning**: foot pedals, and face gestures with forScore Pro ([forScore: hands-free page turning](https://forscore.freshdesk.com/support/solutions/articles/151000204976)). Perform, Cue, Reflow and Face Gestures "can now be enabled per-window" ([forscore.co/?p=1908](https://forscore.co/?p=1908)). I found no first-party page that says what Reflow does, so I leave it out.
- **Automatic turns without listening**:
  - *Autoturn* turns the page when the metronome reaches a beat or measure count that is saved per page. forScore says it relies on a steady tempo, and recommends Replay or a pedal when the tempo changes ([forScore KB: Autoturn](https://forscore.co/kb/autoturn/)).
  - *Replay* records the player's page turns against an audio track and plays them back ([forScore: Using Replay](https://forscore.co/?p=443)).

### Newzik

- Face-gesture turns, by "winking, or by moving your lips to the left or right". A "Long eye wink" setting requires "at least 150 ms" ([Newzik: face gestures](https://support.newzik.com/en/support/solutions/articles/77000572319-turning-pages-with-face-gestures)).
- The Page Turn settings also cover ([Newzik: Turning Pages folder](https://support.newzik.com/en/support/solutions/folders/77000104200)):
  - Half-page turns, "to see the top section of the next page whilst still displaying the bottom section".
  - Bluetooth pedals.
  - Page turns synchronized to a media file.
  - An experimental "shock" detection that turns pages "by knocking on your music stand".
  - A red "Scroll Mark" on the left when turning in landscape single-page mode. I saw only the folder listing for this one, not the article.
- For reflowable content (MusicXML, Lyrics & Chords), Newzik scrolls instead of paging. "Slow Scroll" reduces the scroll speed ([Newzik: Slow Scroll](https://support.newzik.com/en/support/solutions/articles/77000152014-slow-scroll)). "Scrolling by line" moves "line by line instead of page by page" ([Newzik: Scrolling by Line](https://support.newzik.com/en/support/solutions/articles/77000152030-scrolling-by-line)).

### piaScore

- Its help pages refused direct fetching (HTTP 403). The search engine's excerpt of the official article says that after a gesture another one "cannot be made for almost 2 seconds", and that if one eye stays closed "the score will be flipped in succession" ([piaScore: turn a page by wink](https://help.piascore.com/hc/en-us/articles/4407316321037-How-to-turn-a-page-by-gesture-wink)). Treat this as unverified.

### Soundslice

Soundslice is the closest match to Sonata's problem, because it re-lays out notation for the screen instead of showing fixed PDF pages.

- **Three layouts**: Scroll (the default), Paged and Horizontal. "Paged layout always guarantees that each 'page' of music will fit entirely on your current screen." Pages are computed from screen size, zoom, the stave-width setting, and whether to respect the author's stave breaks. "If any single bar of your music doesn't fit in a page, we'll automatically reduce the music's size" ([Soundslice: Notation layout](https://www.soundslice.com/help/en/player/advanced/242/fluid-layout)).
- Pages are "drawn on the fly depending on your screen size, your zoom level, your chosen stave width and the nature of the music itself". The stave-width slider has "Fit to screen" at its far end ([Soundslice blog: paged layout](https://www.soundslice.com/blog/241/introducing-our-new-paged-layout/)).
- **Pages per screen** is "Auto" by default, picking 1 or 2 pages. "Our current threshold is a notation width of 1500 pixels" ([Soundslice: Notation layout](https://www.soundslice.com/help/en/player/advanced/242/fluid-layout)).
- **Preview next page**: during playback, "when your cursor reaches the final system of the current page", the next page appears early. With one page, Soundslice shows "the first system of the next page, at the top of the current page". With two pages, it replaces "the left page with the next page". Page-turn buttons are hidden during playback ([Soundslice: Notation layout](https://www.soundslice.com/help/en/player/advanced/242/fluid-layout), [Soundslice blog: next-page previews](https://www.soundslice.com/blog/319/automatic-next-page-previews-during-playback/)). This is a half-page turn decided by position, not by the player.
- **Playhead scrolling** in Scroll layout ([Soundslice: playhead scrolling options](https://soundslice.com/help/en/player/advanced/116/playhead-scrolling-options)):
  - "Keep playhead at top of screen" is the default.
  - "Keep playhead in middle of screen".
  - "Only scroll when necessary" scrolls "only when the *next* bar is currently offscreen".
  - Automatic scrolling can be turned off.
- In 2018 Soundslice switched the default from keeping "both the current bar and the next bar ... always visible", which left the playhead near the bottom, to putting "the current playing bar at the *top* of the screen" ([Soundslice blog: default scrolling changed](https://www.soundslice.com/blog/78/default-playhead-scrolling-mode-changed/)).

### MuseScore, Henle, MobileSheets

- **MuseScore 4** has Page view and Continuous view (horizontal and vertical), and in Page view "MuseScore applies system (line) and page breaks automatically" ([MuseScore handbook: navigating your score](https://musescore.org/en/handbook/4/navigating-your-score)). I read this in a search excerpt, not by opening the page. I found nothing first-party on how the MuseScore app turns pages during playback, only forum posts, so I leave it out.
- **Henle Library**: in 2019 Henle replied to a request that "Half-page turns are on the list of future improvements" ([Henle blog, 2019](https://blog.henle.de/en/2019/05/13/the-henle-library-app-an-update/)). I could not confirm the current state.
- **MobileSheets**: the official manual didn't load (PDF 404, empty HTML page). Forum posts mention two-page landscape mode and half-page turns, but forum posts are secondhand, so this is unverified.

## 2. Lyric, chord and setlist apps

These apps are the closest to Sonata's case: plain text, uneven lines, read at a distance.

- **SongbookPro** has four layout modes ([SongbookPro: Song Display settings](https://songbook-pro.com/docs/manual/settings/song-display)):
  - "**Auto**: If the song can be displayed on a single page it will be, otherwise scrolling will be used."
  - "**Split songs into pages**: The app will use as many columns as it can fit to optimise screen space and you can swipe sideways to move between pages."
  - "**Fit to page** (Windows only): songs will be forced to display on a single page. The font size will be reduced in some cases to make this possible."
  - Scroll.

  For lines too long for a column, the player chooses between splitting the line and shrinking the whole song so no line breaks. Autoscroll runs at a set *duration* for the whole song (90 s by default), not a tempo. "Overscroll" extends the scrollable area "by 50% of the screen height" so the last lines can reach the reading position ([SongbookPro: auto-scroll](https://songbook-pro.com/docs/manual/live-buttons/auto-scroll)).
- **OpenSongApp** has three scaling modes ([OpenSongApp manual: Scaling](https://sites.google.com/site/opensongtabletmusicviewer/user-manual/display/scaling)):
  - Off.
  - "maximising the width" (the default): text is "the maximum size it can be whilst fitting the width of the screen".
  - "fitting the entire song on the screen", where "the app will also try to split the song into 1, 2 or 3 columns to give the maximum font size available".

  Lyrics "are NOT wrapped". Columns "are worked out automatically to be the best split of songs to allow maximum scaling". Options include "Scale columns independently", manual column-break markers, a "Maximum autoscale font size", and a "Preferred minimum font size". When fitting would go below that minimum, the app falls back to a gentler mode. This is the clearest documented rule I found for choosing the column count *together with* the font size.
- **OnSong** pages through long charts instead of fitting them:
  - "Scroll Page" moves a set share of the screen height, 75% by default and adjustable from 25% to 100%.
  - Half-page scrolling is "Automatic" by default and "will use half page scrolling when the page is longer than the height of the screen" ([OnSong: Scrolling Behavior](https://www.onsongapp.com/docs/scrolling-behavior)).
  - Autoscroll is set as a song duration, "like a teleprompter", with an optional non-linear Timeline ([OnSong: Autoscroll](https://onsongapp.com/docs/autoscroll)).
  - Zoom has "Fit to Page Height" and min/max zoom limits ([OnSong: Zoom](https://onsongapp.com/docs/zoom)).
- **Ultimate Guitar**: Autoscroll "enables or disables automatic scrolling during playback". Speed is set with + and −, "a fixed scrolling speed or match it closer to the original song tempo" ([Ultimate Guitar help: tab tools](https://help.ultimate-guitar.com/en/articles/14880177-what-are-tab-tools-and-how-to-use-them)).
- **Chordify**: I found no first-party help page about its chord view's scrolling, so it is left out.

## 3. Teleprompters and karaoke

- **PromptSmart VoiceTrack** "automatically scrolls as you speak", with "all audio ... processed locally on your device". It "stops when you pause or improvise, and seamlessly resumes when you return to your script". The other mode scrolls at a fixed 70–400 wpm ([PromptSmart](https://promptsmart.com/), [How it works](https://promptsmart.com/how-it-works.html)). The pages don't describe how the current line is marked.
- **Apple Music Sing** lets you sing "while viewing the lyrics as they're highlighted", with "real-time, beat-by-beat lyrics" ([Apple Support: Sing along with Apple Music](https://support.apple.com/en-us/guide/iphone/iphe16e0f316/ios)). Detail on per-syllable animation comes only from press coverage, so it is left out.

Both share one pattern: timing comes from the performance (voice or the track), the current line is marked, and the text holds still when the performer departs from it.

## 4. Piano practice tools

- **Tomplay**: "In Wait Mode, Tomplay listens to you and moves on only when you play the right notes". Sheet music "scrolls automatically in time with the music", and MIDI gives "more precise note detection" ([Tomplay: how it works](https://tomplay.com/how-it-works)).
- **Metronaut** (formerly Antescofo): "Metronaut listens as you play". "AI Tempo" "adapts the accompaniment to your playing in real time", and you can "play without turning pages thanks to automatic scrolling" ([Metronaut](https://metronautapp.com/)).
- **Synthesia**: sheet music has preset sizes, cycled with F3. Turning off falling notes "will extend the sheet music view to multiple lines and fill the screen" ([Synthesia support: sheet music](https://synthesia.app/support/Guide/DisplaySheetMusic)). The page says nothing about paging.
- **flowkey**: its help center covers microphone and MIDI note detection, and says a direct connection is more reliable than the mic ([flowkey help](https://help.flowkey.com/en/)). I found no first-party article on how its wait mode moves the sheet.
- **Simply Piano**: its help site did not resolve, so there are no findings.

Sonata takes key presses straight from the keyboard or MIDI, so it doesn't face the note-detection problem these tools work around.

## 5. E-readers and the web platform

### How e-readers pick one or two columns

- **Readium CSS 2** (Readium is an open-source EPUB reading engine): with columns set to `auto`, it calculates "the number of columns based on the line-length and the space available". It uses "an optimal line-length, computed for the current font selected by the user". The playground's line-length presets are 40 / 55 / 70 (minimal / optimal / maximal). "Responsive pagination is no longer implemented, you will have to implement it yourself" ([Readium CSS 2 release note](https://blog.readium.org/release-note-readium-css-v2/)). Readium's multicol notes restate the CSS formula (below), and say overflow "additional column boxes are created in the inline direction" ([Readium CSS: multicolumn layout](https://readium.org/css/docs/CSS04-multicolumn_layout.html)).
- **KOReader** (an open-source e-reader app): `defaults.lua` has `DCREREADER_TWO_PAGE_THRESHOLD = 7` with the comment "default minimum screen height for reading with 2 pages in landscape mode" ([koreader/defaults.lua](https://raw.githubusercontent.com/koreader/koreader/master/defaults.lua)). The only code using it is commented out, and it compares screen inches (size ÷ DPI). The live choice is now a user setting in ReaderRolling ([credocument.lua](https://github.com/koreader/koreader/blob/master/frontend/document/credocument.lua)). In short, KOReader chose by physical screen size, then gave the choice to the user.
- **Kindle**: Amazon's help page didn't load (HTTP 503), so I have no first-party facts.

### CSS multi-column (the reader's current mechanism)

- **Count and width** combine like this ([CSS Multi-column Layout 1, §3.4](https://drafts.csswg.org/css-multicol-1/)):

  ```
  N = min(column-count, max(1, floor((U + gap) / (column-width + gap))))
  ```

  With `column-width` alone, the browser fits as many columns as the width allows. With both set, `column-count` is a maximum. "The used value for column-count is calculated without regard for explicit column breaks or constrained column heights."

  So CSS can choose a count from *width*, but no CSS property chooses it from *content height*. "Fewest columns that fit the whole sheet" has to be measured in script.
- **`column-fill`**: `balance` is the initial value. If balanced, browsers "should try to minimize variations in column height". Otherwise columns "are filled sequentially". When the height is constrained, extra columns overflow in the inline direction ([multicol-1 §7.1, §8](https://drafts.csswg.org/css-multicol-1/)).
- **Multicol Level 2** adds `column-height` and `column-wrap: wrap`, where "Overflow columns create a new multicol row in the block direction". Whether the property is needed is still an open issue (#11754), and it is an Editor's Draft ([CSS Multi-column Layout 2, §4.2, §4.4](https://drafts.csswg.org/css-multicol-2/)). This would make vertical paging (rows of columns) possible without script, but it is not ready.

### Breaks, fitting and measuring

- **Fragmentation**: `break-inside: avoid-column` keeps a box from splitting across columns. `orphans` and `widows` set how many line boxes must stay together at a break (initial 2). These apply to lines *inside* one block. Sonata puts each sheet line in its own `<div>`, so `break-inside: avoid` on a group of `<div>`s is the tool for keeping a phrase together ([CSS Fragmentation 3, §3.2–3.3](https://drafts.csswg.org/css-break-3/)).
- **`text-fit`**: the CSSWG chose a single `text-fit` property over separate `text-grow` and `text-shrink` ([csswg-drafts #12887](https://github.com/w3c/csswg-drafts/issues/12887)) and put it in CSS Text 5 ([resolution](https://lists.w3.org/Archives/Public/public-css-archive/2025Nov/0427.html)).
  - The draft computes a scaling factor for each line box. With `consistent`, every line uses the smallest factor. It scales the font size, and a percentage clamps the factor ([CSS Text 5, §1.1](https://drafts.csswg.org/css-text-5/)).
  - Syntax is `[none | grow | shrink] [consistent | per-line | per-line-all]? <percentage>?`.
  - It is marked "Experimental" and "Limited availability", and "does not affect a container's intrinsic size" ([MDN: text-fit](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/text-fit)).
  - It fits text to the *inline* size only, so it can't fit a sheet to a panel's height.
- **Container queries**: `cqi` and `cqb` are 1% of the query container's inline or block size ([MDN: container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries)). A note size like `clamp(min, Xcqb, max)` can follow the panel's height without script, but it can't know the line count.
- **`text-wrap: balance`** works only for short blocks, six lines or fewer in Chromium. `pretty` uses a slower algorithm that favors better layout over speed ([MDN: text-wrap](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/text-wrap)). Sheet lines must not wrap, so these don't apply.
- **ResizeObserver** delivers resize callbacks "before paint". Layout is re-run if callbacks change it. Loops are cut off with "ResizeObserver loop completed with undelivered notifications" ([MDN: ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver)). Measuring and setting the column count in the callback therefore lands in the same frame. A guard against setting the same value twice avoids the loop error.

## 6. Patterns across the findings

1. **Fit is chosen from the content and the space, with a floor on size.** OpenSongApp picks 1–3 columns to get the largest font, and stops at a minimum size. SongbookPro's Auto uses one page if the song fits, otherwise scrolling. Soundslice Paged guarantees each page fits, and shrinks the music only when one bar wouldn't. forScore and Soundslice pick 1 or 2 pages from the window shape. Readium picks columns from line length. None of them asks for a manual count first, but several keep an override (forScore's long press, Readium's forced count, SongbookPro's modes).
2. **Show the next part before the current one ends.** forScore, Newzik and (per a 2019 request) Henle use half-page turns. Soundslice previews the next system or page automatically from the cursor. SongbookPro's overscroll and OnSong's half-page scrolling do the same in scrolling apps.
3. **Hands-free turning**: pedals in every sheet-music app, face gestures (forScore, Newzik, piaScore), knock detection (Newzik), time-based turns (forScore Autoturn and Replay, OnSong and SongbookPro autoscroll), and turns driven by the performance (PromptSmart, Tomplay, Metronaut, Soundslice's cursor).
4. **Following the performance holds still when the performer departs** (PromptSmart "stops when you pause or improvise"), and moves only on confirmed progress (Tomplay "moves on only when you play the right notes").
5. **The reading position is a setting**: top, middle, or "only when the next bar is offscreen" (Soundslice). Soundslice changed its default to top because it suits paper-trained readers.

## 7. Ideas for Sonata's reader

These are my proposals, not findings. Each says which finding it comes from and whether it fits the "fit to panel" prototype or replaces it.

### A. Auto columns, with note size as the second lever (extends the prototype)

Following OpenSongApp and Soundslice, choose the column count *and* a note size together:

- Keep the note size from Settings as the preferred size.
- If the sheet fits in N columns at that size, use the fewest N.
- If it would need one more column than the panel width allows, allow a small shrink, down to a floor (for example 85% of the setting), before adding a page.

The prototype's measure-on-resize loop already exists, so this adds one variable.

- Trade-off: the size changes while the player resizes the panel, which can surprise them. A firm floor keeps notes readable at piano distance.
- Uneven lines: the column width has to be set by the longest line, not the average, because notes must not wrap. On "Lit", the 32-character longest line sets a column that is mostly empty for the 19-character median. Choosing the count from the longest line is still right, because a wrapped line reads as two bars.

### B. Readium's rule for the starting count (extends the prototype)

Compute the maximum count that fits the width with the CSS formula and `column-width` = longest line + gap, then pick the *fewest* that fits the height. The formula gives the ceiling for free. Script only measures height. Measure in a ResizeObserver with a same-value guard, so the result lands before paint.

### C. Half-page turns as the turn animation (fits the prototype)

When the sheet doesn't fit, turn by *one column* instead of a whole page, like forScore's and Newzik's half-page turn adapted to columns. The column that was on the right moves left, and the player's eyes travel one column instead of jumping back to the left edge. `turn()` in `SheetReader.tsx` already does this. It steps `scrollLeft` by one column's width (`(clientWidth + gap) / pages`) from the nearest column. The point is to keep that one-column turn in the prototype, and not switch to whole-page turns when "1 / 3" suggests pages. The indicator could count columns past the first screen, or show a position bar, so it doesn't promise page-sized jumps.

- Trade-off: there are more turns. Each turn is smaller and continuous, which suits a player who can't look away for long.

### D. Keep phrases whole across columns (fits the prototype)

Sheets often repeat four-line groups ("Lit" has several). Fragmentation allows `break-inside: avoid` on a wrapper. If Sheets mark phrases with blank lines, wrap each phrase in a block with `break-inside: avoid-column` so a column never ends mid-phrase. Columns get shorter and uneven, which can cost a page. The "fewest columns" measure should run *after* applying it.

### E. Follow the player with the notes played (new; could replace manual turns but not the fit)

Sonata knows every key pressed. Like Tomplay's wait mode and PromptSmart's "hold your place", match played notes against the sheet's chords and phrases to keep a cursor:

- Highlight the current line, karaoke-style, after Apple Music Sing.
- When the cursor reaches the last line of the last visible column, turn one column, after Soundslice's "preview next page ... when your cursor reaches the final system".
- Never move backward on a mismatch, and stop advancing when the player improvises or repeats, as PromptSmart does.

This makes turning hands-free with no pedal, and works with A–D. Trade-offs:

- Letter sheets are loose about rhythm, have repeats, and players skip lines, so the matcher needs a tolerance window: search a few lines ahead, not the whole sheet.
- A wrong jump is worse than no jump, so it should advance only on a confident match and keep the manual turn control.
- It needs a parser from letters to keys. `readLine` already splits words, and the transpose has to match.

### F. Reading position for scrolling sheets (alternative to the prototype)

If the panel is narrow, as on a phone or a small pop-out, a single scrolling column with a follow cursor (E) could beat columns, as in Soundslice's Scroll layout. Keep the current line about a third from the top, or "only scroll when the next line is offscreen". This would replace the column fit in that size class, not everywhere.

### G. What to show when it can't fit (fits the prototype)

The prototype's edge fade plus "1 / 3" matches common practice. Two additions from the findings:

- Show the next column partly, rather than fading to nothing, so the player sees what comes next like the top half in a half-page turn. A partial column at the right edge reads as "more to come" without the indicator.
- Like OnSong's "Automatic" half-page mode, turn on any of this only when the sheet doesn't fit. A sheet that fits shows no indicator, fade or turn affordance.

### H. Keep a manual override somewhere (complements the prototype)

forScore keeps "always 2 or 3 pages" behind a long press, and Readium honours a forced count. The 1–4 segmented control could go, with "Auto" as the only visible behavior. Players who want a fixed count could set "Columns: Auto / 1 / 2 / 3 / 4" in Settings, next to note size.

### Not useful yet

- `text-fit`: it fits only the inline size, is experimental, and per-line scaling would make letters different sizes from line to line, which harms reading.
- `column-wrap` and `column-height` (Multicol 2): an Editor's Draft whose need is still debated.
- `text-wrap: balance` and `pretty`: sheet lines must not wrap.
- Face or knock gestures: Sonata already has keyboard and MIDI turns, and on a computer the camera adds permission prompts for little gain over (E).
