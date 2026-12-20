# Implicit state machines in Sonata

Static inventory of production code under `src/` updated after the audit of `111e085`. Each row groups one behavior whose response to the next event depends on remembered history. Some are nested or concurrent. Rows marked **derived** are projections of another machine. The phase names describe observed behavior. Only some appear as types in the code.

I included small latches, time windows, and resource protocols. I excluded isolated preferences, pure calculations, continuous animation without transitions, framework internals, tests, tools, and prototypes. Source locations are relative to `src/`.

## Session and input

| # | Behavior | States and transition rules | Source |
|---|---|---|---|
| 1 | Startup | Explicit Stage covers loading → failed or ready → playing. Retry starts a new load. The Play click starts audio and ambience, optionally waits for fullscreen, then enables play. No separate stage represents that wait. | [sonata.ts:110](../src/sonata.ts#L110), [ui/StartScreen.tsx:15](../src/ui/StartScreen.tsx#L15) |
| 2 | Permission to play | Before Play → enabled only while playing and neither covered by Settings nor switching Soundfonts. Either blocker releases physical inputs. Clearing one blocker leaves the other in force. | [sonata.ts:111](../src/sonata.ts#L111), [ui/App.tsx:27](../src/ui/App.tsx#L27), [engine/engine.ts:144](../src/engine/engine.ts#L144) |
| 3 | Soundfont selection | Before the first success, selection replaces the startup request. Thereafter idle → switching → commit or retain old sound with error. Re-selecting the active sound cancels. Retry, replacement and dismissal leave the error state. Only the latest request may finish in the UI. | [sonata.ts:119](../src/sonata.ts#L119), [audio/audio.ts:69](../src/audio/audio.ts#L69) |
| 4 | Soundfont feedback | Loading → filled only when the requested sound becomes current. Cancellation restores idle. A failure offers retry. Overlay visibility determines which status component is mounted. | [ui/piano/soundfont.tsx:19](../src/ui/piano/soundfont.tsx#L19), [ui/App.tsx:63](../src/ui/App.tsx#L63) |
| 5 | Fullscreen | Windowed ↔ fullscreen via browser events. A request can fail without changing the observed state. Playing in a window arms the production unload warning. | [sonata.ts:169](../src/sonata.ts#L169), [input/fullscreen.ts:1](../src/input/fullscreen.ts#L1) |
| 6 | Layout detection | Auto starts with QWERTY fallback. Successful detection supplies names, manual selection overrides them, and returning to auto reuses detection. | [sonata.ts:52](../src/sonata.ts#L52), [input/layouts.ts:1](../src/input/layouts.ts#L1) |
| 7 | Save settings | Clean → pending latest snapshot → write on 400 ms of quiet or page hide. Another change restarts the delay. Storage failure clears pending but keeps in-memory settings. | [settings.ts:128](../src/settings.ts#L128) |
| 8 | Keyboard routing | Tab enters navigation mode, pointer down exits. Focused controls then reserve Space and arrows in navigation mode. Text fields bypass playing. Text focus, blur, hidden page and Meta release physical inputs. | [input/keyboard.ts:11](../src/input/keyboard.ts#L11), [engine/engine.ts:150](../src/engine/engine.ts#L150) |
| 9 | Rebinding | Idle → waiting for a control → refused but still listening, accepted with possible swap, or cancelled by Escape or pointer. The dialog must be open for listeners to run. | [ui/SettingsDialog.tsx:191](../src/ui/SettingsDialog.tsx#L191), [engine/engine.ts:87](../src/engine/engine.ts#L87) |
| 10 | Press per source | Free → holding a specific press ID and pitch → free. Duplicate down releases the previous press first. Key repeat is ignored for notes. Remapping while held preserves the original pitch on release. | [engine/engine.ts:202](../src/engine/engine.ts#L202) |
| 11 | Note per pitch | Quiet → held by one or more sources → pedal alone or damped on last release. A new strike removes pedal-only ownership. Pedal off damps only pedal-only notes. | [engine/engine.ts:105](../src/engine/engine.ts#L105), [engine/engine.ts:182](../src/engine/engine.ts#L182) |
| 12 | Sustain ownership | Off, held by pedal key, or latched. Hold-mode key-up and focus loss clear key-owned sustain. Latched sustain survives release-all. Turning off clears ownership. | [engine/engine.ts:168](../src/engine/engine.ts#L168), [engine/engine.ts:242](../src/engine/engine.ts#L242) |
| 13 | Stray modifier | Bound key down sets a latch, key-up or release-all clears it. The current Ctrl modifier also selects Stray notes for a new press. | [engine/engine.ts:167](../src/engine/engine.ts#L167), [engine/engine.ts:200](../src/engine/engine.ts#L200) |
| 14 | Sustain pad | Pointer down toggles immediately and arms suppression of the following activation. Cancel or activation clears the latch. Keyboard activation normally bypasses it. | [ui/piano/sustain.tsx:11](../src/ui/piano/sustain.tsx#L11) |

## Overlay and Sheets

| # | Behavior | States and transition rules | Source |
|---|---|---|---|
| 15 | Overlay fallback **derived** | Shown by preference or forced during scene loading or failure. Ready restores the preference. Hiding unmounts pointer handling and mounts Brief. | [ui/App.tsx:24](../src/ui/App.tsx#L24), [ui/piano/OverlayPiano.tsx:85](../src/ui/piano/OverlayPiano.tsx#L85) |
| 16 | Glissando per pointer | Idle → captured on a key → slide to another key by releasing and pressing. Moving off the keys retains the last note. Up, cancel or unmount releases it. | [ui/piano/OverlayPiano.tsx:45](../src/ui/piano/OverlayPiano.tsx#L45) |
| 17 | Key illumination | Start lights a key. Only a stop with lifted clears it. Overlay and miniature receive physical holds on subscription, independently of audible sustain. | [ui/piano/OverlayPiano.tsx:39](../src/ui/piano/OverlayPiano.tsx#L39), [ui/piano/miniature.tsx:24](../src/ui/piano/miniature.tsx#L24) |
| 18 | Piano viewport | Full ↔ partial as available width changes. In partial mode the miniature adjusts a remembered, clamped position. | [ui/piano/view.ts:23](../src/ui/piano/view.ts#L23), [ui/piano/miniature.tsx:45](../src/ui/piano/miniature.tsx#L45) |
| 19 | Controls while playing | Note starts hide controls and renew a 2.5 s timer. Timeout, unpressed mouse movement or keyboard settings changes reveal them. | [ui/App.tsx:35](../src/ui/App.tsx#L35) |
| 20 | Brief feedback | Hidden → volume, transpose or toggle-sustain feedback → hidden after 1.5 s. The latest event replaces content and restarts the timer. | [ui/piano/Brief.tsx:18](../src/ui/piano/Brief.tsx#L18) |
| 21 | Dial and transpose drag | Idle → captured with starting coordinate, value and travel → relative movement → idle on up or lost capture. Built-in drag and track presses are suppressed. | [ui/piano/dial.tsx:40](../src/ui/piano/dial.tsx#L40) |
| 22 | Wheel increments | Fractional deltas accumulate until a whole step can be applied. The remainder carries forward. Ctrl-wheel bypasses adjustment. | [ui/piano/dial.tsx:21](../src/ui/piano/dial.tsx#L21) |
| 23 | Transpose animation | Sleeping → frame scheduled → moving → sleeping when settled. Grab, hover, nearby notes and value changes can wake it. Scene changes replace the object. | [ui/piano/motion.ts:28](../src/ui/piano/motion.ts#L28), [ui/piano/transpose.tsx:50](../src/ui/piano/transpose.tsx#L50) |
| 24 | Sheet navigation | Explicit list/read combines with saved ID and open flag. A valid saved selection starts in read. Closing preserves selection. Opening a Sheet changes the ID and clears messages. | [sheets/sheets.ts:31](../src/sheets/sheets.ts#L31) |
| 25 | Reader location | Panel → blocked with message or detached reader. Opening the panel while detached shows the list alongside the reader. Selecting another Sheet updates the window. Closing or refreshing the window restores the panel. Parent page hide closes the child. | [sheets/sheets.ts:68](../src/sheets/sheets.ts#L68), [sheets/popout.ts:5](../src/sheets/popout.ts#L5) |
| 26 | Panel geometry | Unmeasured → centred or restored and fitted → drag or resize draft → updated saved box. Resize observation refits the box. Docked constraints exist in the primitive. | [ui/SheetPanel.tsx:19](../src/ui/SheetPanel.tsx#L19), [ui/floating-panel.ts:25](../src/ui/floating-panel.ts#L25) |
| 27 | Reading position | Single-column vertical scrolling ↔ horizontal column paging. Sheet, text or layout changes reset scroll. Resize refits columns, scroll updates the tracked range, page events advance the active reader. | [ui/SheetReader.tsx:34](../src/ui/SheetReader.tsx#L34) |
| 28 | Reader wheel | Vertical deltas accumulate in column mode. Reversal discards the partial turn. Crossing the threshold turns once and resets. | [ui/SheetReader.tsx:103](../src/ui/SheetReader.tsx#L103) |
| 29 | Clipboard feedback | Copy starts an async write. Success clears the shared message and arms timed Copied feedback. Failure sets a shared message. Navigation and newer requests invalidate older responses. | [sheets/sheets.ts:92](../src/sheets/sheets.ts#L92), [ui/SheetReader.tsx:201](../src/ui/SheetReader.tsx#L201) |
| 30 | Export resource | Download creates a temporary object URL, triggers a click and revokes the URL after ten seconds. | [sheets/sheets.ts:21](../src/sheets/sheets.ts#L21) |

## Audio

| # | Behavior | States and transition rules | Source |
|---|---|---|---|
| 31 | Recording transaction | Abort predecessor → fetch, count bytes and decode each sample alongside limiter setup → swap the entire bank on success. Failure or cancellation aborts remaining work and leaves the bank intact. | [audio/audio.ts:69](../src/audio/audio.ts#L69) |
| 32 | Output readiness | Master initially disconnected → worklet module available → limiter connected once. Play requests context resume. A later strike retries resume if interrupted. | [audio/audio.ts:132](../src/audio/audio.ts#L132), [audio/audio.ts:187](../src/audio/audio.ts#L187) |
| 33 | Voice per strike | Ringing → natural end or untracked fade → disconnected. Damp and bank replacement fade voices. Re-strike and voice stealing cut them faster. An old end callback checks identity before deleting a replacement. | [audio/audio.ts:196](../src/audio/audio.ts#L196), [audio/voices.ts:35](../src/audio/voices.ts#L35) |
| 34 | Volume ramp | Settled → ramping → settled. A new change interpolates the current gain, cancels the old schedule and starts there. | [audio/audio.ts:151](../src/audio/audio.ts#L151) |
| 35 | Limiter | Peak clamps gain immediately, recovery moves toward unity. Reporting independently gates periodic peak and minimum-gain messages. Counters reset every reporting window. | [audio/limiter.worklet.js:5](../src/audio/limiter.worklet.js#L5) |
| 36 | Ambience routing | Start once arms updates. Scene and preference route to Horizon, Winter or neither. Each bus connects, fades in, fades out and disconnects later if still off. | [sonata.ts:31](../src/sonata.ts#L31), [audio/ambience.ts:133](../src/audio/ambience.ts#L133), [audio/winter-air.ts:57](../src/audio/winter-air.ts#L57) |
| 37 | Horizon weather and water | Enabling seeds deadlines. Gusts rise, hold, fall and rest. Stirs, ripples and drops independently schedule ahead and advance their deadlines. | [audio/ambience.ts:163](../src/audio/ambience.ts#L163), [audio/ambience.ts:199](../src/audio/ambience.ts#L199) |
| 38 | Musical afterglow | Presses remember frequencies and silence lingering tones. After an idle threshold, recent music can sound again on a timer until memory expires or playing resumes. | [audio/ambience.ts:177](../src/audio/ambience.ts#L177), [audio/ambience.ts:273](../src/audio/ambience.ts#L273) |
| 39 | Horizon sound cues | Fuse schedules hush, wake sets night and restores the world mix, dawn clears night and restarts breeze. Surface and leave cues trigger one-shots. Night can change even while muted after startup. Scene replacement and failure clear night and any pending hush. | [audio/ambience.ts:298](../src/audio/ambience.ts#L298) |
| 40 | Winter wildlife | Playing or an unsettled sky suppresses opportunities. Quiet permits flakes, owl and creaks on separate clocks. Missed events are skipped. Owl playback delays creaks. | [audio/winter-air.ts:74](../src/audio/winter-air.ts#L74), [audio/ambience.ts:188](../src/audio/ambience.ts#L188) |
| 41 | Winter clip cache | Absent → loading → cached or absent on failure. Duplicate requests are ignored. Re-enabling can retry missing clips. | [audio/winter-air.ts:103](../src/audio/winter-air.ts#L103) |

## Graphics and diagnostics

| # | Behavior | States and transition rules | Source |
|---|---|---|---|
| 42 | Scene lifetime | Absent → canvas and worker starting → ready or failed with teardown. Scene or quality changes replace both. Scene change also resets camera. Loading and failure are separate signals. | [graphics/graphics.ts:44](../src/graphics/graphics.ts#L44), [sonata.ts:77](../src/sonata.ts#L77) |
| 43 | Worker readiness | Await init → accept timestamped messages while assets load → first frame → report ready and animate. Initialization or readiness rejection reports failure. | [graphics/worker.ts:134](../src/graphics/worker.ts#L134), [graphics/view.ts:95](../src/graphics/view.ts#L95), [graphics/winter.ts:185](../src/graphics/winter.ts#L185) |
| 44 | Performer readiness | Mannequin loads independently. Success attaches animation, failure leaves the scene usable. Winter retraces shadows if the piano arrived first. First person hides the performer. | [graphics/view.ts:110](../src/graphics/view.ts#L110), [graphics/winter.ts:213](../src/graphics/winter.ts#L213) |
| 45 | Input replay | Main thread records held presses and last pedal event. A replacement worker receives these after init. Worker ignores unknown releases and marks visual key lift only on the final holder. | [graphics/graphics.ts:67](../src/graphics/graphics.ts#L67), [graphics/worker.ts:35](../src/graphics/worker.ts#L35) |
| 46 | Camera mode | Orbit → first person by near zoom or command. Zooming out exits at a preset distance. Explicit exit resets to scene defaults. Worker resets gaze on mode change and eases toward targets. | [graphics/camera.ts:62](../src/graphics/camera.ts#L62), [graphics/graphics.ts:120](../src/graphics/graphics.ts#L120), [graphics/worker.ts:63](../src/graphics/worker.ts#L63) |
| 47 | Camera gesture | Pointer count selects idle, one-pointer orbit or look, or two-pointer pinch. Removing a pointer changes the interpretation of the next move. | [graphics/camera.ts:74](../src/graphics/camera.ts#L74) |
| 48 | Performance motion | Rest → rising or active → 2.5 s grace after final release → fade → rest. Playing during grace cancels the fade. During fade it resumes from the current amount. | [graphics/motion.ts:2](../src/graphics/motion.ts#L2), [graphics/worker.ts:48](../src/graphics/worker.ts#L48) |
| 49 | Framing | Size or scale change marks resize pending. Next frame applies it. Overlay coverage independently eases to target then snaps within half a pixel. | [graphics/worker.ts:111](../src/graphics/worker.ts#L111) |
| 50 | Adaptive resolution | Warm-up → observe → two slow periods trigger reduction → evaluate improvement. Ineffective reduction reverses and waits 30 periods. Calm permits a raise. Failed raises increase patience. | [graphics/resolution.ts:11](../src/graphics/resolution.ts#L11) |
| 51 | Readout | Off → sampling → published at 500 ms intervals → cleared on disable. Graphics reports separately by frame period. Long pauses reset period timing. Worker failure clears cached graphics data. | [sonata.ts:88](../src/sonata.ts#L88), [graphics/worker.ts:74](../src/graphics/worker.ts#L74), [audio/audio.ts:165](../src/audio/audio.ts#L165) |
| 52 | GPU queries | Unsupported bypasses timing. Free → measuring → pending → reported or discarded on disjoint → reusable. Eight pending queries suspend new measurements. | [graphics/gpu-timer.ts:14](../src/graphics/gpu-timer.ts#L14) |
| 53 | Spark buffer | Begin frame → allocate rider slots and append particles → end frame retires stale riders and uploads changed ranges. Particle slots wrap for reuse. | [graphics/sparks.ts:90](../src/graphics/sparks.ts#L90) |
| 54 | Sky lighting cache | First capture creates a cube camera. Winter skips repeated moon-only lighting for the same moon and program count. Active aurora invalidates that shortcut. | [graphics/night-sky.ts:95](../src/graphics/night-sky.ts#L95), [graphics/winter.ts:273](../src/graphics/winter.ts#L273) |

## Music-driven scenes

| # | Behavior | States and transition rules | Source |
|---|---|---|---|
| 55 | Horizon phrase recognition | Recent presses form chord and run windows with separate cooldowns. Short gaps build passage time, silence drains it. A strong moment or enough extra playing can trigger a fuse once rested. | [graphics/conductor.ts:130](../src/graphics/conductor.ts#L130) |
| 56 | Horizon awakening | Asleep → fuse in flight → wake on landing → night → dawn after minimum duration plus silence or maximum duration → rest. Fuse presence itself prevents another awakening. | [graphics/conductor.ts:156](../src/graphics/conductor.ts#L156), [graphics/conductor.ts:303](../src/graphics/conductor.ts#L303), [graphics/conductor.ts:335](../src/graphics/conductor.ts#L335) |
| 57 | Note thread | Allocate route → extend while held → release and burn away → scatter and remove. Capacity pressure evicts a released thread first, otherwise the oldest. | [graphics/conductor.ts:113](../src/graphics/conductor.ts#L113), [graphics/conductor.ts:181](../src/graphics/conductor.ts#L181) |
| 58 | Ribbon | Ordinary or fuse ribbon travels and burns away. Fuse landing fires wake once. Expiry or capacity eviction removes the ribbon. | [graphics/conductor.ts:241](../src/graphics/conductor.ts#L241) |
| 59 | Spirit release | Awakening advances a timed sequence of releases including a whale. Continued playing can add koi. Route capacity limits koi and an existing whale blocks a second one. | [graphics/conductor.ts:375](../src/graphics/conductor.ts#L375) |
| 60 | Individual spirit | Travelling underwater → surface once → leave once → burn away and remove. Flags prevent repeated sound and water cues. | [graphics/conductor.ts:418](../src/graphics/conductor.ts#L418) |
| 61 | Lamps and rings | Created → live → expired or evicted. Held owners extend lamp deadlines. Rings expire by age. | [graphics/conductor.ts:483](../src/graphics/conductor.ts#L483) |
| 62 | Winter phrase recognition | Holds bridge gaps. Short gaps build passage time and silence drains it. After 30 s by default, a chord, run or extra passage time triggers the hush if cooldown permits. | [graphics/winter-music.ts:57](../src/graphics/winter-music.ts#L57) |
| 63 | Winter aurora | Calm → hush and dimming → opening → reactive sky → leaving → moon restored and 45 s cooldown. Leaving snapshots brightness and activity. Held notes prevent silence-based departure. | [graphics/winter-music.ts:81](../src/graphics/winter-music.ts#L81) |
| 64 | Aurora waves | After hush, nearby presses within 1.2 s strengthen and steer the last wave. Others allocate up to capacity. Waves expire after 5 s or clear at reset. | [graphics/winter-music.ts:63](../src/graphics/winter-music.ts#L63) |
| 65 | Winter calm **derived** | Hush or moon at or below 95% marks disturbed. Crossing back emits calm. Only changes are forwarded to the audio scheduler. | [graphics/winter.ts:260](../src/graphics/winter.ts#L260), [audio/ambience.ts:298](../src/audio/ambience.ts#L298) |

## Regression checks

- Change graphics quality after Horizon wakes and before dawn. The next scene should start with the daylight mix.
- Hold a note across an overlay remount. Both keyboards should light the note until the final release.
- Cancel a Soundfont switch by selecting the current sound. Only a successful switch should animate completion.
- Start copying a Sheet and change selection before the write completes. Neither success nor failure should change the new reader’s feedback.
