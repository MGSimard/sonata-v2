import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from "@ui-sdk/solid/select"
import { For } from "solid-js"
import { SCENE_IDS, type SceneId } from "../graphics/protocol"
import type { Sonata } from "../sonata"

const names: Record<SceneId, string> = { horizon: "Infinite Horizon", winter: "Winter Clearing", "after-hours": "After Hours", print: "Answering Hills" }
const scenes = SCENE_IDS.map(value => ({ value, label: names[value] }))

export function ScenePicker(props: { sonata: Sonata }) {
  return (
    <Select
      items={scenes}
      value={props.sonata.settings().scene}
      onValueChange={(scene) => scene && props.sonata.change({ scene: scene as SceneId })}
      onOpenChange={props.sonata.setCovered}
    >
      <SelectTrigger aria-label="Scene">
        <SelectValue />
      </SelectTrigger>
      <SelectContent class="glass-ui">
        <For each={scenes}>
          {(scene) => (
            <SelectItem value={scene.value}>
              {scene.label}
              <SelectItemIndicator />
            </SelectItem>
          )}
        </For>
      </SelectContent>
    </Select>
  )
}
