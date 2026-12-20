import { Button } from "@ui-sdk/solid/button"
import { Menu, MenuContent, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@ui-sdk/solid/menu"
import { For, Show, createEffect, createSignal } from "solid-js"
import { SOUNDFONTS, SOUNDFONT_IDS, type SoundfontId } from "../../audio/soundfonts"
import type { Sonata } from "../../sonata"

const nameOf = (id: SoundfontId) => SOUNDFONTS[id].name

/**
 * The Soundfont's name, always in sight at the right end of the glass's edge. Pressing it opens a menu.
 * Its background fills while one loads. When one fails, the Soundfont before it stays in use.
 */
export function EdgeMenu(props: { sonata: Sonata }) {
  const { sonata } = props
  const loading = () => sonata.switchingTo()
  const failed = () => sonata.switchFailed()
  const shown = () => loading() ?? sonata.settings().soundfont
  const choose = (id: SoundfontId) => void sonata.chooseSoundfont(id)
  const [filled, setFilled] = createSignal(false)
  createEffect(
    () => ({ target: loading(), current: sonata.settings().soundfont }),
    (now, before) => void setFilled(!now.target && before?.target === now.current),
  )
  return (
    <div
      class="edge-menu"
      data-state={loading() ? "loading" : filled() ? "filled" : undefined}
      style={{ "--progress": sonata.progress() }}
    >
      <Show when={failed()}>
        {(id) => (
          <p>
            <span aria-hidden="true">{nameOf(id())} didn't load</span>
            <Button class="again" onClick={() => choose(id())}>Try again</Button>
          </p>
        )}
      </Show>
      <Menu>
        <MenuTrigger class="soundfont" aria-label={`Soundfont, ${nameOf(shown())}`}>
          {nameOf(shown())}
        </MenuTrigger>
        <MenuContent class="soundfont-menu" side="top" align="end" sideOffset={8}>
          <MenuRadioGroup value={shown()} onValueChange={(id) => choose(id as SoundfontId)}>
            <For each={SOUNDFONT_IDS}>
              {(id) => (
                <MenuRadioItem class="soundfont-item" value={id} closeOnSelect>
                  <MenuItemIndicator class="dot" />
                  <span>{SOUNDFONTS[id].name}</span>
                  <small>{SOUNDFONTS[id].description}</small>
                </MenuRadioItem>
              )}
            </For>
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
      {/* For screen readers. */}
      <p class="unseen" role="status">
        {failed() ? `${nameOf(failed()!)} didn't load.` : loading() ? `Loading ${nameOf(loading()!)}.` : ""}
      </p>
    </div>
  )
}
