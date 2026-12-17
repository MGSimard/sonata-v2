import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/solid/tooltip"
import type { ComponentProps, JSX } from "@solidjs/web"

type Side = ComponentProps<typeof TooltipContent>["side"]

// Names an icon-only control: the tip is its accessible name, so the control takes no aria-label.
export function Tip(props: {
  label: string
  side?: Side
  children: (trigger: Record<string, unknown>) => JSX.Element
}) {
  return (
    <Tooltip type="label" delay={400}>
      <TooltipTrigger render={(trigger) => props.children(trigger as Record<string, unknown>)} />
      <TooltipContent class="tip" side={props.side}>
        {props.label}
      </TooltipContent>
    </Tooltip>
  )
}
