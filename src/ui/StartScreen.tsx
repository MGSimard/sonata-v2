import { Button } from "@ui-sdk/solid/button"
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue } from "@ui-sdk/solid/progress"
import { Show } from "solid-js"
import { SOUNDFONTS } from "../audio/soundfonts"
import { nameOfKey } from "../input/layouts"
import type { Sonata } from "../sonata"
import { Credits } from "./Credits"
import { SoundfontStatus } from "./SoundfontStatus"

const hasKeyboard = matchMedia("(any-pointer: fine)").matches

export function StartScreen(props: { sonata: Sonata; onSettings: () => void }) {
  const ready = () => props.sonata.stage() === "ready" && !props.sonata.switchingTo()
  const keyName = (control: "stray" | "sustain") =>
    nameOfKey(props.sonata.settings().bindings[control], props.sonata.keyNames())

  return (
    <main class="start">
      <h1>Sonata</h1>

      <Show
        when={props.sonata.stage() !== "failed"}
        fallback={
          <div class="start-actions">
            <p role="alert">The piano sound could not be loaded. Check your connection and try again.</p>
            <Button data-variant="solid" onClick={() => void props.sonata.load()}>Try again</Button>
            <Show when={props.sonata.settings().soundfont !== "grand"}>
              <Button onClick={() => void props.sonata.chooseSoundfont("grand")}>Use {SOUNDFONTS.grand.name} instead</Button>
            </Show>
          </div>
        }
      >
        <Progress value={Math.round(props.sonata.progress() * 100)} data-ready={ready() ? "" : undefined}>
          <ProgressLabel>{ready() ? "Ready to play" : "Loading the piano"}</ProgressLabel>
          <ProgressValue />
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
        <Show when={props.sonata.switchFailed()}>
          <SoundfontStatus sonata={props.sonata} />
        </Show>
        <div class="start-actions">
          <Show when={props.sonata.canFullscreen}>
            <Button data-variant="solid" disabled={!ready()} onClick={() => void props.sonata.play({ fullscreen: true })}>
              Play fullscreen
            </Button>
          </Show>
          <Button
            data-variant={props.sonata.canFullscreen ? undefined : "solid"}
            disabled={!ready()}
            onClick={() => void props.sonata.play({ fullscreen: false })}
          >
            {props.sonata.canFullscreen ? "Play in window" : "Play"}
          </Button>
          <Button onClick={() => props.onSettings()}>Settings</Button>
        </div>
      </Show>

      <Show when={hasKeyboard}>
        <section class="start-help">
          <p>
            Play with the number and letter keys. Hold <kbd>Shift</kbd> for sharps,{" "}
            <kbd>{keyName("sustain")}</kbd> to sustain, and <kbd>Ctrl</kbd> for stray notes, the lowest and highest
            on the piano.
          </p>
          <p>
            Stray notes work best in fullscreen. In a window, your browser may use <kbd>Ctrl</kbd>+<kbd>T</kbd> and <kbd>Ctrl</kbd>+<kbd>W</kbd> for its own tabs, so hold <kbd>{keyName("stray")}</kbd> there instead.
          </p>
        </section>
      </Show>
      <Credits />
    </main>
  )
}
