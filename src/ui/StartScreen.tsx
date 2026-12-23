import { Button } from "@ui-sdk/solid/button"
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@ui-sdk/solid/dialog"
import { Show } from "solid-js"
import close from "../../docs/icons/close.svg?raw"
import mark from "../../docs/logo.svg?raw"
import wordmark from "../../docs/logo-wordmark.svg?raw"
import { nameOfKey } from "../input/layouts"
import type { Sonata } from "../sonata"
import { Credits } from "./Credits"
import { Loading } from "./Loading"
import { Tip } from "./Tip"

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
              <p class="start-message" role="alert">The piano didn't load.</p>
              <Button class="again" onClick={() => void sonata.load()}>Try again</Button>
            </div>
          }
        >
          <Show when={ready()} fallback={
            <Loading
              label={sonata.stage() === "ready" ? "Loading the scene" : "Loading the piano"}
              value={sonata.stage() === "ready" ? null : sonata.progress()}
            />
          }>
            <Button class="start-primary" onClick={() => void sonata.play({ fullscreen: sonata.canFullscreen })}>
              Play
            </Button>
            <Show when={sonata.canFullscreen}>
              <Button class="start-secondary" onClick={() => void sonata.play({ fullscreen: false })}>
                Play in window
              </Button>
            </Show>
          </Show>
        </Show>
      </div>

      <Show when={ready()}>
        <footer class="start-foot">
          <Show when={hasKeyboard}>
            <p class="start-hint">Play with your keyboard.</p>
            <div class="start-keys">
              <span><kbd>Shift</kbd> Sharps</span>
              <span><kbd>{keyName("sustain")}</kbd> Sustain</span>
              <span><kbd>Ctrl</kbd> Stray notes</span>
            </div>
            <p class="start-shortcuts">
              In a window, hold <kbd>{keyName("stray")}</kbd> instead of Ctrl to avoid browser shortcuts.
            </p>
          </Show>
          <Dialog>
            <DialogTrigger class="start-secondary">Credits</DialogTrigger>
            <DialogBackdrop class="settings-backdrop" />
            <DialogContent class="settings glass glass-ui credits-dialog">
              <header class="settings-head">
                <DialogTitle>Credits</DialogTitle>
                <Tip label="Close">
                  {(trigger) => (
                    <DialogClose {...trigger} class="sheet-btn sheet-icon">
                      <span class="icon" aria-hidden="true" innerHTML={close} />
                    </DialogClose>
                  )}
                </Tip>
              </header>
              <div class="settings-scroll"><Credits /></div>
            </DialogContent>
          </Dialog>
        </footer>
      </Show>
    </main>
  )
}
