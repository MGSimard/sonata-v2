import { Button } from "@ui-sdk/solid/button"
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue } from "@ui-sdk/solid/progress"
import { Show } from "solid-js"
import settingsIcon from "../../docs/icons/settings.svg?raw"
import lockup from "../../docs/logo-lockup.svg?raw"
import { SOUNDFONTS } from "../audio/soundfonts"
import { nameOfKey } from "../input/layouts"
import type { Sonata } from "../sonata"
import { Credits } from "./Credits"
import { SoundfontStatus } from "./SoundfontStatus"
import { Tip } from "./Tip"

const hasKeyboard = matchMedia("(any-pointer: fine)").matches

export function StartScreen(props: { sonata: Sonata; onSettings: () => void }) {
  const pianoReady = () => props.sonata.stage() === "ready" && !props.sonata.switchingTo()
  const ready = () => pianoReady() && !props.sonata.sceneLoading()
  const keyName = (control: "stray" | "sustain") =>
    nameOfKey(props.sonata.settings().bindings[control], props.sonata.keyNames())

  return (
    <main class="start glass-ui">
      <h1 class="start-logo" aria-label="Sonata" innerHTML={lockup} />

      <div class="start-card glass">
        <Show
          when={props.sonata.stage() !== "failed"}
          fallback={
            <div class="start-failed">
              <p role="alert">The piano sound could not be loaded. Check your connection and try again.</p>
              <div class="start-actions">
                <Button class="btn-primary" onClick={() => void props.sonata.load()}>Try again</Button>
                <Show when={props.sonata.settings().soundfont !== "grand"}>
                  <Button class="btn-quiet" onClick={() => void props.sonata.chooseSoundfont("grand")}>
                    Use {SOUNDFONTS.grand.name} instead
                  </Button>
                </Show>
              </div>
            </div>
          }
        >
          <Progress
            class="start-progress"
            value={Math.round(props.sonata.progress() * 100)}
            data-ready={ready() ? "" : undefined}
          >
            <ProgressLabel>{ready() ? "Ready to play" : pianoReady() ? "Loading the scene" : "Loading the piano"}</ProgressLabel>
            <ProgressValue class="num" />
            <ProgressTrack>
              <ProgressIndicator />
            </ProgressTrack>
          </Progress>
          <Show when={props.sonata.switchFailed()}>
            <SoundfontStatus sonata={props.sonata} />
          </Show>
          <div class="start-actions">
            <Show when={props.sonata.canFullscreen}>
              <Button class="btn-primary" disabled={!ready()} onClick={() => void props.sonata.play({ fullscreen: true })}>
                Play fullscreen
              </Button>
            </Show>
            <Button
              class={props.sonata.canFullscreen ? "btn-quiet" : "btn-primary"}
              disabled={!ready()}
              onClick={() => void props.sonata.play({ fullscreen: false })}
            >
              {props.sonata.canFullscreen ? "Play in window" : "Play"}
            </Button>
            <Tip label="Settings">
              {(trigger) => (
                <Button {...trigger} class="sheet-btn sheet-icon start-settings" onClick={() => props.onSettings()}>
                  <span class="icon" aria-hidden="true" innerHTML={settingsIcon} />
                </Button>
              )}
            </Tip>
          </div>
        </Show>

        <Show when={hasKeyboard}>
          <section class="start-help" aria-label="How to play">
            <p>
              Play with the number and letter keys. Hold <kbd>Shift</kbd> for sharps,{" "}
              <kbd>{keyName("sustain")}</kbd> to sustain, and <kbd>Ctrl</kbd> for stray notes, the lowest and highest
              on the piano.
            </p>
            <p>
              Stray notes work best in fullscreen. In a window, your browser may use <kbd>Ctrl</kbd>+<kbd>T</kbd> and{" "}
              <kbd>Ctrl</kbd>+<kbd>W</kbd> for its own tabs, so hold <kbd>{keyName("stray")}</kbd> there instead.
            </p>
          </section>
        </Show>

        <Credits />
      </div>
    </main>
  )
}
