export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface Area {
  width: number
  height: number
}

export const MIN_PANEL = { width: 300, height: 180 }
const MIN_DOCKED = 120
const MARGIN = 12

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

/** On the right, over the Scene, until the player places it. */
export function firstBox(area: Area): Box {
  const width = clamp(area.width * 0.42, 420, 640)
  return { x: area.width - width - MARGIN, y: 0, width, height: area.height - MARGIN }
}

/** In the middle of the screen, or lower to clear the top bar, until the player moves it. Wide enough for a line of 86 characters. */
export function centredBox(area: Area, barHeight: number): Box {
  const width = Math.min(Math.max(area.width * 0.46, 420), 880, area.width)
  const height = Math.min(area.height * 0.7, 640)
  return { x: Math.round((area.width - width) / 2), y: Math.max(Math.round((area.height - height) / 2), barHeight), width, height }
}

/** The nearest place and size entirely inside the area. */
export function fitBox(box: Box, area: Area): Box {
  const width = Math.min(Math.max(box.width, MIN_PANEL.width), area.width)
  const height = Math.min(Math.max(box.height, MIN_PANEL.height), area.height)
  return {
    x: clamp(box.x, 0, area.width - width),
    y: clamp(box.y, 0, area.height - height),
    width,
    height,
  }
}

/** Across the whole width and resting on the Overlay piano, for phones. */
export function dockedBox(height: number | null, area: Area): Box {
  const fitted = Math.min(Math.max(height ?? area.height * 0.7, MIN_DOCKED), area.height)
  return { x: 0, y: area.height - fitted, width: area.width, height: fitted }
}
