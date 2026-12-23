import {
  createChange,
  createResize,
  definePrimitive,
  live,
  type ChangeDetails,
  type ResizeDraft,
  type ResizeHandle,
} from "@ui-sdk/core"
import { createParts } from "@ui-sdk/solid/primitive"
import { MIN_PANEL, type Area, type Box } from "../sheets/panel-box"

interface FloatingPanelOptions {
  box: Box
  /** The panel stays within this, measured from the corner of its container. */
  area: Area
  /** Docked panels keep their place and only change height. */
  docked?: boolean
  onBoxChange?: (box: Box, details: ChangeDetails<"drag" | "resize-key" | "imperative">) => void
}

const KEY = "panel"
const MIN_DOCKED_HEIGHT = 120

const floatingPanel = definePrimitive({
  name: "floating-panel",
  options: { box: "value", area: "value", docked: "boolean", onBoxChange: "callback" },
  controlled: ["box"],
  live: ["draft"],
  state: (options: FloatingPanelOptions) => ({
    box: options.box,
    docked: options.docked ?? false,
    draft: null as ResizeDraft | null,
  }),
  sync: (options) => ({ box: options.box, docked: options.docked ?? false }),
  api: (context) => {
    const change = createChange(context)
    const resize = createResize(context, {
      boxes: (state) => ({ [KEY]: state.box }),
      draft: "draft",
      set: (value, details) => change("box", value[KEY]!, details),
      min: () => {
        const { docked, area } = context.options()
        return docked
          ? { width: area.width, height: Math.min(MIN_DOCKED_HEIGHT, area.height) }
          : { width: Math.min(MIN_PANEL.width, area.width), height: Math.min(MIN_PANEL.height, area.height) }
      },
      bounds: () => {
        const { area } = context.options()
        return { left: 0, top: 0, right: area.width, bottom: area.height }
      },
      step: () => 8,
      largeStep: () => 64,
      label: () => "Sheet panel",
    })
    const heading = (): ResizeHandle => (context.store.get().docked ? "n" : "move")
    return { resize, heading }
  },
  slots: (slot) => ({
    root: slot({
      attrs: (state, { api }) => ({
        style: api.resize.boxStyle(state, KEY),
        "data-docked": state.docked ? "" : undefined,
      }),
      live: live((state, { api }) => ({ style: api.resize.style(state, KEY) })),
    }),
    /** Dragging anywhere on the bar but its buttons moves the panel. */
    bar: slot({
      on: {
        pointerdown: (event, { api, el }) => {
          if ((event.target as Element).closest("button, a")) return
          api.resize.pointerdown(event, KEY, api.heading(), el!)
        },
      },
    }),
    /** A button on the bar that still moves the panel when it's dragged. */
    button: slot({
      attrs: () => ({ type: "button" }),
      on: {
        pointerdown: (event, { api, el }) => api.resize.pointerdown(event, KEY, api.heading(), el!),
      },
    }),
    grip: slot({
      attrs: () => ({ type: "button" }),
      on: {
        pointerdown: (event, { api, el }) => api.resize.pointerdown(event, KEY, api.heading(), el!),
        keydown: (event, { api }) => api.resize.keydown(event, KEY, api.heading()),
      },
    }),
    handle: slot<{ handle: ResizeHandle }>({
      props: { handle: "string" },
      present: (state) => !state.docked,
      attrs: (_state, { api, props }) => api.resize.handleAttrs(props.handle),
      on: {
        pointerdown: (event, { api, el, props }) => api.resize.pointerdown(event, KEY, props.handle, el!),
        keydown: (event, { api, props }) => api.resize.keydown(event, KEY, props.handle),
      },
    }),
  }),
  agent: { actions: [] },
})

export const {
  Root: FloatingPanel,
  Bar: FloatingPanelBar,
  Button: FloatingPanelButton,
  Grip: FloatingPanelGrip,
  Handle: FloatingPanelHandle,
} = createParts(floatingPanel, { root: "section", bar: "div", button: "button", grip: "button", handle: "div" })
