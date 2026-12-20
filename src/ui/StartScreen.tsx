import { Button } from "@ui-sdk/solid/button"
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@ui-sdk/solid/dialog"
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack } from "@ui-sdk/solid/progress"
import { Show } from "solid-js"
import mark from "../../docs/logo.svg?raw"
import wordmark from "../../docs/logo-wordmark.svg?raw"
import { SOUNDFONTS } from "../audio/soundfonts"
import { nameOfKey } from "../input/layouts"
import type { Sonata } from "../sonata"
import { Credits } from "./Credits"

const hasKeyboard = matchMedia("(any-pointer: fine)").matches

export function StartScreen(props: { sonata: Sonata }) {
  const { sonata } = props
  const ready = () => sonata.stage() === "ready" && !sonata.sceneLoading() && !sonata.switchingTo()
  const keyName = (control: "stray" | "sustain") =>
    nameOfKey(sonata.settings().bindings[control], sonata.keyNames())

  return (
    <main class="start glass-ui">
      <h1 class="start-logo" aria-label="Sonata">
        <span aria-hidden="true" innerHTML={mark} />
        <span aria-hidden="true" innerHTML={wordmark} />
      </h1>

      <div class="start-actions">
        <Show
          when={sonata.stage() !== "failed"}
          fallback={
            <div class="start-failed">
              <p role="alert">The piano sound could not be loaded. Check your connection and try again.</p>
              <Button class="btn-primary" onClick={() => void sonata.load()}>Try again</Button>
              <Show when={sonata.settings().soundfont !== "grand"}>
                <Button class="btn-quiet" onClick={() => void sonata.chooseSoundfont("grand")}>
                  Use {SOUNDFONTS.grand.name} instead
                </Button>
              </Show>
            </div>
          }
        >
          <Show when={ready()} fallback={
            <Progress class="start-progress" value={Math.round(sonata.progress() * 100)}>
              <ProgressLabel>{sonata.stage() === "ready" ? "Loading the scene" : "Loading the piano"}</ProgressLabel>
              <ProgressTrack><ProgressIndicator /></ProgressTrack>
            </Progress>
          }>
            <Button class="start-play" onClick={() => void sonata.play({ fullscreen: sonata.canFullscreen })}>
              Play
            </Button>
            <Show when={sonata.canFullscreen}>
              <Button class="start-window" onClick={() => void sonata.play({ fullscreen: false })}>
                Play in window
              </Button>
            </Show>
          </Show>
        </Show>
      </div>

      <section class="start-help" aria-label="How to play">
        <Show when={hasKeyboard} fallback={
          <p>Tap the piano keys to play. Tap the sustain pedal to let the notes ring.</p>
        }>
          <p>Play with the number and letter keys.</p>
          <div class="start-keys">
            <span><kbd>Shift</kbd> Sharps</span>
            <span><kbd>{keyName("sustain")}</kbd> {sonata.settings().sustainMode === "hold" ? "Sustain" : "Toggle sustain"}</span>
            <span><kbd>Ctrl</kbd> Lowest &amp; highest notes</span>
          </div>
          <p class="start-shortcuts">
            In a window, hold <kbd>{keyName("stray")}</kbd> instead of Ctrl to avoid browser shortcuts.
          </p>
        </Show>
      </section>

      <Dialog>
        <DialogTrigger class="start-credits">Credits</DialogTrigger>
        <DialogBackdrop class="settings-backdrop" />
        <DialogContent class="settings glass glass-ui credits-dialog">
          <header class="settings-head">
            <DialogTitle>Credits</DialogTitle>
            <DialogClose class="sheet-btn">Close</DialogClose>
          </header>
          <div class="settings-scroll"><Credits /></div>
        </DialogContent>
      </Dialog>
    </main>
  )
}
