import { Button } from "@ui-sdk/solid/button"
import { Toggle } from "@ui-sdk/solid/toggle"
import { Show } from "solid-js"
import camera from "../../docs/icons/camera.svg?raw"
import fullscreenEnter from "../../docs/icons/fullscreen-enter.svg?raw"
import fullscreenLeave from "../../docs/icons/fullscreen-leave.svg?raw"
import overlayPiano from "../../docs/icons/overlay-piano.svg?raw"
import settings from "../../docs/icons/settings.svg?raw"
import sheets from "../../docs/icons/sheets.svg?raw"
import lockup from "../../docs/logo-lockup.svg?raw"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"

const Icon = (props: { svg: string }) => <span class="icon" aria-hidden="true" innerHTML={props.svg} />

export function TopBar(props: { sonata: Sonata; sheets: Sheets; onSettings: () => void }) {
  return (
    <header class="bar">
      <div class="bar-shade" />
      <div class="brand" role="img" aria-label="Sonata" innerHTML={lockup} />
      <div class="bar-controls">
        <Toggle
          aria-label="Sheets"
          pressed={props.sheets.panelOpen()}
          onPressedChange={(open) => props.sheets.openPanel(open)}
        >
          <Icon svg={sheets} />
        </Toggle>
        <Show when={!props.sonata.sceneFailed()}>
          <Toggle
            aria-label="First person"
            pressed={props.sonata.firstPerson()}
            onPressedChange={(on) => props.sonata.setFirstPerson(on)}
          >
            <Icon svg={camera} />
          </Toggle>
          <Toggle
            aria-label="Overlay piano"
            pressed={props.sonata.settings().overlay}
            onPressedChange={(overlay) => props.sonata.change({ overlay })}
          >
            <Icon svg={overlayPiano} />
          </Toggle>
        </Show>
        <Show when={props.sonata.canFullscreen}>
          <Toggle
            aria-label="Fullscreen"
            pressed={props.sonata.fullscreen()}
            onPressedChange={(on) => void props.sonata.setFullscreen(on)}
          >
            <Icon svg={props.sonata.fullscreen() ? fullscreenLeave : fullscreenEnter} />
          </Toggle>
        </Show>
        <Button aria-label="Settings" onClick={() => props.onSettings()}>
          <Icon svg={settings} />
        </Button>
      </div>
    </header>
  )
}
