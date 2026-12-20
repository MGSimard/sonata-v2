# Implicit state machines in Sonata

Static inventory of production code under `src/` updated after the audit of `111e085`. Each row groups one behavior whose response to the next event depends on remembered history. Some are nested or concurrent. Rows marked **derived** are projections of another machine. The phase names describe observed behavior. Only some appear as types in the code.

I included small latches, time windows, and resource protocols. I excluded isolated preferences, pure calculations, continuous animation without transitions, framework internals, tests, tools, and prototypes. Source locations are relative to `src/`.

## Session and input

| # | Behavior | States and transition rules | Source |
|---|---|---|---|
| 1 | Startup | Explicit Stage covers loading → failed or ready → playing. Retry starts a new load. The Play click starts audio and ambience, optionally waits for fullscreen, then enables play. No separate stage represents that wait. | [sonata.ts](../src/sonata.ts), [ui/StartScreen.tsx](../src/ui/StartScreen.tsx) |
| 2 | Permission to play | Before Play → enabled only while playing and neither covered by Settings nor switching Soundfonts. Either blocker releases physical inputs. Clearing one blocker leaves the other in force. | [sonata.ts](../src/sonata.ts), [ui/App.tsx](../src/ui/App.tsx), [engine/engine.ts](../src/engine/engine.ts) |
| 3 | Soundfont selection | Before the first success, selection replaces the startup request. Thereafter idle → switching → commit or retain old sound with error. Re-selecting the active sound cancels. Retry, replacement and dismissal leave the error state. Only the latest request may finish in the UI. | [sonata.ts](../src/sonata.ts), [audio/audio.ts](../src/audio/audio.ts) |
| 4 | Soundfont feedback | Loading → filled only when the requested sound becomes current. Cancellation restores idle. A failure offers retry. Overlay visibility determines which status component is mounted. | [ui/piano/soundfont.tsx](../src/ui/piano/soundfont.tsx), [ui/App.tsx](../src/ui/App.tsx) |
| 5 | Fullscreen | Windowed ↔ fullscreen via browser events. A request can fail without changing the observed state. Playing in a window arms the production unload warning. | [sonata.ts](../src/sonata.ts), [input/fullscreen.ts](../src/input/fullscreen.ts) |
| 6 | Layout detection | Auto starts with QWERTY fallback. Successful detection supplies names, manual selection overrides them, and returning to auto reuses detection. | [sonata.ts](../src/sonata.ts), [input/layouts.ts](../src/input/layouts.ts) |
| 7 | Save settings | Clean → pending latest snapshot → write on 400 ms of quiet or page hide. Another change restarts the delay. Storage failure clears pending but keeps in-memory settings. | [settings.ts](../src/settings.ts) |
| 8 | Keyboard routing | Tab enters navigation mode, pointer down exits. Focused controls then reserve Space and arrows in navigation mode. Text fields bypass playing. Text focus, blur, hidden page and Meta release physical inputs. | [input/keyboard.ts](../src/input/keyboard.ts), [engine/engine.ts](../src/engine/engine.ts) |
| 9 | Rebinding | Idle → waiting for a control → refused but still listening, accepted with possible swap, or cancelled by Escape or pointer. The dialog must be open for listeners to run. | [ui/SettingsDialog.tsx](../src/ui/SettingsDialog.tsx), [engine/engine.ts](../src/engine/engine.ts) |
| 10 | Press per source | Free → holding a specific press ID and pitch → free. Duplicate down releases the previous press first. Key repeat is ignored for notes. Remapping while held preserves the original pitch on release. | [engine/engine.ts](../src/engine/engine.ts) |
| 11 | Note per pitch | Quiet → held by one or more sources → pedal alone or damped on last release. A new strike removes pedal-only ownership. Pedal off damps only pedal-only notes. | [engine/engine.ts](../src/engine/engine.ts) |
| 12 | Sustain ownership | Off, held by pedal key, or latched. Hold-mode key-up and focus loss clear key-owned sustain. Latched sustain survives release-all. Turning off clears ownership. | [engine/engine.ts](../src/engine/engine.ts) |
| 13 | Stray modifier | Bound key down sets a latch, key-up or release-all clears it. The current Ctrl modifier also selects Stray notes for a new press. | [engine/engine.ts](../src/engine/engine.ts) |
| 14 | Sustain pad | Pointer down toggles immediately and arms suppression of the following activation. Cancel or activation clears the latch. Keyboard activation normally bypasses it. | [ui/piano/sustain.tsx](../src/ui/piano/sustain.tsx) |

## Overlay and Sheets

| # | Behavior | States and transition rules | Source |
|---|---|---|---|
| 15 | Overlay fallback **derived** | Shown by preference or forced during scene loading or failure. Ready restores the preference. Hiding unmounts pointer handling and mounts Brief. | [ui/App.tsx](../src/ui/App.tsx), [ui/piano/OverlayPiano.tsx](../src/ui/piano/OverlayPiano.tsx) |
| 16 | Glissando per pointer | Idle → captured on a key → slide to another key by releasing and pressing. Moving off the keys retains the last note. Up, cancel or unmount releases it. | [ui/piano/OverlayPiano.tsx](../src/ui/piano/OverlayPiano.tsx) |
| 17 | Key illumination | Start lights a key. Only a stop with lifted clears it. Overlay and miniature receive physical holds on subscription, independently of audible sustain. | [ui/piano/OverlayPiano.tsx](../src/ui/piano/OverlayPiano.tsx), [ui/piano/miniature.tsx](../src/ui/piano/miniature.tsx) |
| 18 | Piano viewport | Full ↔ partial as available width changes. In partial mode the miniature adjusts a remembered, clamped position. | [ui/piano/view.ts](../src/ui/piano/view.ts), [ui/piano/miniature.tsx](../src/ui/piano/miniature.tsx) |
| 19 | Controls while playing | Note starts hide controls and renew a 2.5 s timer. Timeout, unpressed mouse movement or keyboard settings changes reveal them. | [ui/App.tsx](../src/ui/App.tsx) |
| 20 | Brief feedback | Hidden → volume, transpose or toggle-sustain feedback → hidden after 1.5 s. The latest event replaces content and restarts the timer. | [ui/piano/Brief.tsx](../src/ui/piano/Brief.tsx) |
| 21 | Dial and transpose drag | Idle → captured with starting coordinate, value and travel → relative movement → idle on up or lost capture. Built-in drag and track presses are suppressed. | [ui/piano/dial.tsx](../src/ui/piano/dial.tsx) |
| 22 | Wheel increments | Fractional deltas accumulate until a whole step can be applied. The remainder carries forward. Ctrl-wheel bypasses adjustment. | [ui/piano/dial.tsx](../src/ui/piano/dial.tsx) |
| 23 | Transpose animation | Sleeping → frame scheduled → moving → sleeping when settled. Grab, hover, nearby notes and value changes can wake it. Scene changes replace the object. | [ui/piano/motion.ts](../src/ui/piano/motion.ts), [ui/piano/transpose.tsx](../src/ui/piano/transpose.tsx) |
| 24 | Sheet navigation | Explicit list/read combines with saved ID and open flag. A valid saved selection starts in read. Closing preserves selection. Opening a Sheet changes the ID and clears messages. | [sheets/sheets.ts](../src/sheets/sheets.ts) |
| 25 | Reader location | Panel → blocked with message or detached reader. Opening the panel while detached shows the list alongside the reader. Selecting another Sheet updates the window. Closing or refreshing the window restores the panel. Parent page hide closes the child. | [sheets/sheets.ts](../src/sheets/sheets.ts), [sheets/popout.ts](../src/sheets/popout.ts) |
| 26 | Panel geometry | Unmeasured → centred or restored and fitted → drag or resize draft → updated saved box. Resize observation refits the box. Docked constraints exist in the primitive. | [ui/SheetPanel.tsx](../src/ui/SheetPanel.tsx), [ui/floating-panel.ts](../src/ui/floating-panel.ts) |
| 27 | Reading position | Single-column vertical scrolling ↔ horizontal column paging. Sheet, text or layout changes reset scroll. Resize refits columns, scroll updates the tracked range, page events advance the active reader. | [ui/SheetReader.tsx](../src/ui/SheetReader.tsx) |
| 28 | Reader wheel | Vertical deltas accumulate in column mode. Reversal discards the partial turn. Crossing the threshold turns once and resets. | [ui/SheetReader.tsx](../src/ui/SheetReader.tsx) |
| 29 | Clipboard feedback | Copy starts an async write. Success clears the shared message and arms timed Copied feedback. Failure sets a shared message. Navigation and newer requests invalidate older responses. | [sheets/sheets.ts](../src/sheets/sheets.ts), [ui/SheetReader.tsx](../src/ui/SheetReader.tsx) |
| 30 | Export resource | Download creates a temporary object URL, triggers a click and revokes the URL after ten seconds. | [sheets/sheets.ts](../src/sheets/sheets.ts) |

## Audio

| # | Behavior | States and transition rules | Source |
|---|---|---|---|
| 31 | Recording transaction | Abort predecessor → fetch, count bytes and decode each sample alongside limiter setup → swap the entire bank on success. Failure or cancellation aborts remaining work and leaves the bank intact. | [audio/audio.ts](../src/audio/audio.ts) |
| 32 | Output readiness | Master initially disconnected → worklet module available → limiter connected once. Play requests context resume. A later strike retries resume if interrupted. | [audio/audio.ts](../src/audio/audio.ts) |
| 33 | Voice per strike | Ringing → natural end or untracked fade → disconnected. Damp and bank replacement fade voices. Re-strike and voice stealing cut them faster. An old end callback checks identity before deleting a replacement. | [audio/audio.ts](../src/audio/audio.ts), [audio/voices.ts](../src/audio/voices.ts) |
| 34 | Volume ramp | Settled → ramping → settled. A new change interpolates the current gain, cancels the old schedule and starts there. | [audio/audio.ts](../src/audio/audio.ts) |
| 35 | Limiter | Peak clamps gain immediately, recovery moves toward unity. Reporting independently gates periodic peak and minimum-gain messages. Counters reset every reporting window. | [audio/limiter.worklet.js](../src/audio/limiter.worklet.js) |
| 36 | Ambience routing | Start once arms updates. Scene and preference route to Horizon, Winter or neither. Each bus connects, fades in, fades out and disconnects later if still off. | [sonata.ts](../src/sonata.ts), [audio/ambience.ts](../src/audio/ambience.ts), [audio/winter-air.ts](../src/audio/winter-air.ts) |
| 37 | Horizon weather and water | Enabling seeds deadlines. Gusts rise, hold, fall and rest. Stirs, ripples and drops independently schedule ahead and advance their deadlines. | [audio/ambience.ts](../src/audio/ambience.ts) |
| 38 | Musical afterglow | Presses remember frequencies and silence lingering tones. After an idle threshold, recent music can sound again on a timer until memory expires or playing resumes. | [audio/ambience.ts](../src/audio/ambience.ts) |
| 39 | Horizon sound cues | Fuse schedules hush, wake sets night and restores the world mix, dawn clears night and restarts breeze. Surface and leave cues trigger one-shots. Night can change even while muted after startup. Scene replacement and failure clear night and any pending hush. | [audio/ambience.ts](../src/audio/ambience.ts) |
| 40 | Winter wildlife | Playing or an unsettled sky suppresses opportunities. Quiet permits flakes, owl and creaks on separate clocks. Missed events are skipped. Owl playback delays creaks. | [audio/winter-air.ts](../src/audio/winter-air.ts), [audio/ambience.ts](../src/audio/ambience.ts) |
| 41 | Winter clip cache | Absent → loading → cached or absent on failure. Duplicate requests are ignored. Re-enabling can retry missing clips. | [audio/winter-air.ts](../src/audio/winter-air.ts) |

## Graphics and diagnostics

| # | Behavior | States and transition rules | Source |
|---|---|---|---|
| 42 | Scene lifetime | Absent → canvas and worker starting → ready or failed with teardown. Scene or quality changes replace both. Scene change also resets camera. Loading and failure are separate signals. | [graphics/graphics.ts](../src/graphics/graphics.ts), [sonata.ts](../src/sonata.ts) |
| 43 | Worker readiness | Await init → accept timestamped messages while assets load → first frame → report ready and animate. Initialization or readiness rejection reports failure. | [graphics/worker.ts](../src/graphics/worker.ts), [graphics/view.ts](../src/graphics/view.ts), [graphics/winter.ts](../src/graphics/winter.ts) |
| 44 | Performer readiness | Mannequin loads independently. Success attaches animation, failure leaves the scene usable. Winter retraces shadows if the piano arrived first. First person hides the performer. | [graphics/view.ts](../src/graphics/view.ts), [graphics/winter.ts](../src/graphics/winter.ts) |
| 45 | Input replay | Main thread records held presses and last pedal event. A replacement worker receives these after init. Worker ignores unknown releases and marks visual key lift only on the final holder. | [graphics/graphics.ts](../src/graphics/graphics.ts), [graphics/worker.ts](../src/graphics/worker.ts) |
| 46 | Camera mode | Orbit → first person by near zoom or command. Zooming out exits at a preset distance. Explicit exit resets to scene defaults. Worker resets gaze on mode change and eases toward targets. | [graphics/camera.ts](../src/graphics/camera.ts), [graphics/graphics.ts](../src/graphics/graphics.ts), [graphics/worker.ts](../src/graphics/worker.ts) |
| 47 | Camera gesture | Pointer count selects idle, one-pointer orbit or look, or two-pointer pinch. Removing a pointer changes the interpretation of the next move. | [graphics/camera.ts](../src/graphics/camera.ts) |
| 48 | Performance motion | Rest → rising or active → 2.5 s grace after final release → fade → rest. Playing during grace cancels the fade. During fade it resumes from the current amount. | [graphics/motion.ts](../src/graphics/motion.ts), [graphics/worker.ts](../src/graphics/worker.ts) |
| 49 | Framing | Size or scale change marks resize pending. Next frame applies it. Overlay coverage independently eases to target then snaps within half a pixel. | [graphics/worker.ts](../src/graphics/worker.ts) |
| 50 | Adaptive resolution | Warm-up → observe → two slow periods trigger reduction → evaluate improvement. Ineffective reduction reverses and waits 30 periods. Calm permits a raise. Failed raises increase patience. | [graphics/resolution.ts](../src/graphics/resolution.ts) |
| 51 | Readout | Off → sampling → published at 500 ms intervals → cleared on disable. Graphics reports separately by frame period. Long pauses reset period timing. Worker failure clears cached graphics data. | [sonata.ts](../src/sonata.ts), [graphics/worker.ts](../src/graphics/worker.ts), [audio/audio.ts](../src/audio/audio.ts) |
| 52 | GPU queries | Unsupported bypasses timing. Free → measuring → pending → reported or discarded on disjoint → reusable. Eight pending queries suspend new measurements. | [graphics/gpu-timer.ts](../src/graphics/gpu-timer.ts) |
| 53 | Spark buffer | Begin frame → allocate rider slots and append particles → end frame retires stale riders and uploads changed ranges. Particle slots wrap for reuse. | [graphics/sparks.ts](../src/graphics/sparks.ts) |
| 54 | Sky lighting cache | First capture creates a cube camera. Winter skips repeated moon-only lighting for the same moon and program count. Active aurora invalidates that shortcut. | [graphics/night-sky.ts](../src/graphics/night-sky.ts), [graphics/winter.ts](../src/graphics/winter.ts) |

## Music-driven scenes

| # | Behavior | States and transition rules | Source |
|---|---|---|---|
| 55 | Horizon phrase recognition | Recent presses form chord and run windows with separate cooldowns. Short gaps build passage time, silence drains it. A strong moment or enough extra playing can trigger a fuse once rested. | [graphics/conductor.ts](../src/graphics/conductor.ts) |
| 56 | Horizon awakening | Asleep → fuse in flight → wake on landing → night → dawn after minimum duration plus silence or maximum duration → rest. Fuse presence itself prevents another awakening. | [graphics/conductor.ts](../src/graphics/conductor.ts) |
| 57 | Note thread | Allocate route → extend while held → release and burn away → scatter and remove. Capacity pressure evicts a released thread first, otherwise the oldest. | [graphics/conductor.ts](../src/graphics/conductor.ts) |
| 58 | Ribbon | Ordinary or fuse ribbon travels and burns away. Fuse landing fires wake once. Expiry or capacity eviction removes the ribbon. | [graphics/conductor.ts](../src/graphics/conductor.ts) |
| 59 | Spirit release | Awakening advances a timed sequence of releases including a whale. Continued playing can add koi. Route capacity limits koi and an existing whale blocks a second one. | [graphics/conductor.ts](../src/graphics/conductor.ts) |
| 60 | Individual spirit | Travelling underwater → surface once → leave once → burn away and remove. Flags prevent repeated sound and water cues. | [graphics/conductor.ts](../src/graphics/conductor.ts) |
| 61 | Lamps and rings | Created → live → expired or evicted. Held owners extend lamp deadlines. Rings expire by age. | [graphics/conductor.ts](../src/graphics/conductor.ts) |
| 62 | Winter phrase recognition | Holds bridge gaps. Short gaps build passage time and silence drains it. After 30 s by default, a chord, run or extra passage time triggers the hush if cooldown permits. | [graphics/winter-music.ts](../src/graphics/winter-music.ts) |
| 63 | Winter aurora | Calm → hush and dimming → opening → reactive sky → leaving → moon restored and 45 s cooldown. Leaving snapshots brightness and activity. Held notes prevent silence-based departure. | [graphics/winter-music.ts](../src/graphics/winter-music.ts) |
| 64 | Aurora waves | After hush, nearby presses within 1.2 s strengthen and steer the last wave. Others allocate up to capacity. Waves expire after 5 s or clear at reset. | [graphics/winter-music.ts](../src/graphics/winter-music.ts) |
| 65 | Winter calm **derived** | Hush or moon at or below 95% marks disturbed. Crossing back emits calm. Only changes are forwarded to the audio scheduler. | [graphics/winter.ts](../src/graphics/winter.ts), [audio/ambience.ts](../src/audio/ambience.ts) |

## Regression checks

- Change graphics quality after Horizon wakes and before dawn. The next scene should start with the daylight mix.
- Hold a note across an overlay remount. Both keyboards should light the note until the final release.
- Cancel a Soundfont switch by selecting the current sound. Only a successful switch should animate completion.
- Start copying a Sheet and change selection before the write completes. Neither success nor failure should change the new reader’s feedback.
