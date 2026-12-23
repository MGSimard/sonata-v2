import { Show, createSignal, onSettled } from "solid-js"
import { createSheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"
import { Brief } from "./piano/Brief"
import { OverlayPiano } from "./piano/OverlayPiano"
import { Loading } from "./Loading"
import { Readout } from "./Readout"
import { SettingsDialog } from "./SettingsDialog"
import { SheetPanel } from "./SheetPanel"
import { SheetPopout } from "./SheetPopout"
import { SoundfontStatus } from "./SoundfontStatus"
import { StartScreen } from "./StartScreen"
import { TopBar } from "./TopBar"

/** How long after the last note the controls come back on their own. */
const QUIET_MS = 2500

export function App(props: { sonata: Sonata }) {
  const [settingsOpen, setSettingsOpen] = createSignal(false)
  let root!: HTMLDivElement

  const sheets = createSheets(props.sonata)

  /** Shown as asked, and also whenever the 3D piano can't be played. */
  const pianoShown = () =>
    props.sonata.settings().overlay || props.sonata.sceneFailed() || props.sonata.sceneLoading()

  const openSettings = (open: boolean) => {
    setSettingsOpen(open)
    props.sonata.setCovered(open)
  }

  onSettled(() => {
    root.prepend(props.sonata.container)

    let quiet: ReturnType<typeof setTimeout>
    const show = () => root.removeAttribute("data-playing")
    const stopListening = props.sonata.onPlaying((event) => {
      if (event.type === "start") {
        root.setAttribute("data-playing", "")
        clearTimeout(quiet)
        quiet = setTimeout(show, QUIET_MS)
      } else if (event.type === "settings") show()
    })
    const moved = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && !event.buttons) show()
    }
    root.addEventListener("pointermove", moved)
    return () => {
      stopListening()
      clearTimeout(quiet)
      root.removeEventListener("pointermove", moved)
    }
  })

  return (
    <div class="app" ref={root}>
      <Show
        when={props.sonata.stage() === "playing"}
        fallback={
          <>
            {/* A browser prepares an effect the first time it draws it. All of these at once would stop everything for a second after Play. */}
            <Show when={props.sonata.sceneBuilding()}>
              <div class="rehearsal" inert>
                <i class="floor" />
                <TopBar sonata={props.sonata} sheets={sheets} onSettings={() => {}} />
                <OverlayPiano sonata={props.sonata} />
              </div>
            </Show>
            <StartScreen sonata={props.sonata} onHowToPlay={() => openSettings(true)} />
          </>
        }
      >
        <i class="floor" />
        <TopBar sonata={props.sonata} sheets={sheets} onSettings={() => openSettings(true)} />
        {/* The piano shows how a Soundfont change is going on its own glass. */}
        <Show when={!pianoShown()}>
          <SoundfontStatus sonata={props.sonata} />
        </Show>
        <Show when={props.sonata.sceneLoading()}>
          <Loading class="notice" label="Loading the scene" value={null} />
        </Show>
        <Show when={props.sonata.sceneFailed()}>
          <p class="notice">The 3D view isn't available.</p>
        </Show>
        <Show when={sheets.panelOpen()}>
          <SheetPanel sonata={props.sonata} sheets={sheets} />
        </Show>
        <Show when={sheets.popout()}>
          {(popout) => (
            <Show when={sheets.current()}>
              {(sheet) => <SheetPopout sonata={props.sonata} sheets={sheets} sheet={sheet()} window={popout()} />}
            </Show>
          )}
        </Show>
        <Show when={pianoShown()} fallback={<Brief sonata={props.sonata} />}>
          <OverlayPiano sonata={props.sonata} />
        </Show>
      </Show>
      <Show when={props.sonata.readout()}>{(readout) => <Readout readout={readout()} />}</Show>
      <SettingsDialog sonata={props.sonata} open={settingsOpen()} onOpenChange={openSettings} />
    </div>
  )
}
