import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack } from "@ui-sdk/solid/progress"

/** A label over a thin line. The line fills from 0 to 1, or sweeps while the value is null because nobody knows how far it is. */
export function Loading(props: { label: string; value: number | null; class?: string }) {
  return (
    <Progress
      class={["loading", props.class]}
      value={props.value === null ? null : Math.round(props.value * 100)}
    >
      <ProgressLabel>{props.label}</ProgressLabel>
      <ProgressTrack><ProgressIndicator /></ProgressTrack>
    </Progress>
  )
}
