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
import { cameraFixed } from "../graphics/camera"
import type { Sheets } from "../sheets/sheets"
import type { Sonata } from "../sonata"
import { ScenePicker } from "./ScenePicker"
import { Tip } from "./Tip"

const Icon = (props: { svg: string }) => <span class="icon" aria-hidden="true" innerHTML={props.svg} />

export function TopBar(props: { sonata: Sonata; sheets: Sheets; onSettings: () => void }) {
  return (
    <header class="bar">
      <div class="bar-shade" />
      <div class="bar-scene glass-ui">
        <div class="brand" role="img" aria-label="Sonata" innerHTML={lockup} />
        <ScenePicker sonata={props.sonata} />
      </div>
      <div class="bar-controls">
        <Tip label="Sheets" side="bottom">
          {(trigger) => (
            <Toggle
              {...trigger}
              data-name="sheets"
              pressed={props.sheets.panelOpen()}
              onPressedChange={(open) => props.sheets.openPanel(open)}
            >
              <Icon svg={sheets} />
            </Toggle>
          )}
        </Tip>
        <Show when={!props.sonata.sceneFailed()}>
          <Tip label="Overlay piano" side="bottom">
            {(trigger) => (
              <Toggle
                {...trigger}
                pressed={props.sonata.settings().overlay}
                onPressedChange={(overlay) => props.sonata.change({ overlay })}
              >
                <Icon svg={overlayPiano} />
              </Toggle>
            )}
          </Tip>
          <Show when={!cameraFixed(props.sonata.settings().scene)}>
            <Tip label="First person" side="bottom">
              {(trigger) => (
                <Toggle
                  {...trigger}
                  pressed={props.sonata.firstPerson()}
                  onPressedChange={(on) => props.sonata.setFirstPerson(on)}
                >
                  <Icon svg={camera} />
                </Toggle>
              )}
            </Tip>
          </Show>
        </Show>
        <Show when={props.sonata.canFullscreen}>
          <Tip label="Fullscreen" side="bottom">
            {(trigger) => (
              <Toggle
                {...trigger}
                pressed={props.sonata.fullscreen()}
                onPressedChange={(on) => void props.sonata.setFullscreen(on)}
              >
                <Icon svg={props.sonata.fullscreen() ? fullscreenLeave : fullscreenEnter} />
              </Toggle>
            )}
          </Tip>
        </Show>
        <Tip label="Settings" side="bottom">
          {(trigger) => (
            <Button {...trigger} onClick={() => props.onSettings()}>
              <Icon svg={settings} />
            </Button>
          )}
        </Tip>
      </div>
    </header>
  )
}
