import plan from "./bench.json"

/** The front edge of the naturals, where the player's distance from the keys is measured from. */
const KEYS_FRONT = 0.166

/** The middle of the bench along the piano's length. `gap` runs from the front of the naturals to the front of the seat. */
export const benchCentre = (gap = plan.gap) => KEYS_FRONT + gap + plan.depth / 2
/** The bench's size, and the plan of its legs from its middle. */
export const BENCH = { width: plan.width, depth: plan.depth, height: plan.height, legs: plan.legs as [number, number] }
