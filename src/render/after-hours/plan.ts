import seat from "../../graphics/banquette.json"
import door from "../../graphics/door.json"
import phones from "../../graphics/headphones.json"
import table from "../../graphics/lamp-table.json"
import nook from "../../graphics/nook.json"
import {
  BOUNCE_GRID, CEILING, CONSOLE, CORNER, COVE, COVE_HEIGHT, COVE_STRIPS, DAYLIGHT, DECK, DISPLAY, FRAME, LAMP, LIBRARY, NICHE, PRINT_AT, RUG, STACKS, SUN, TABLE, TEA_TABLE,
  wallPoint, WALLS, WINDOW,
} from "../../graphics/after-hours-place"
import { PHOTO } from "../../graphics/after-hours-surfaces"
import { CONTACT } from "../../graphics/contact-shadows"
import { BOOK_SETBACK } from "../../graphics/library"
import { SPEED, FADE } from "../../graphics/after-hours-song"

/** The sun's shadow map, across and down the glass. */
export const SUN_MAP = [384, 1536] as const
/** The box that the light on the piano is measured in, and its steps. */
export const PIANO_GRID = [96, 48, 80] as const
const PIANO_LOW = [-.9, -.02, -2.8], PIANO_SIZE = [1.8, 2.2, 3.8]
/** What the strings' photograph covers: half its width, half its length, and the middle in z. */
export const STRINGS = { halfWidth: .814, halfLength: 1.4, z: -1.2 }

const n = (v: number) => { const text = String(+v.toFixed(6)); return /[.e]/.test(text) ? text : `${text}.` }
const vec = (...values: number[]) => `vec${values.length}f(${values.map(n).join(",")})`
const list = (type: string, all: string[]) => `array<${type}, ${all.length}>(${all.join(",")})`
const light = (hex: string, k: number) => vec(...[1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2 * k))
const radians = (degrees: number) => degrees * Math.PI / 180
/** Undoes the turn that the furniture's generator gave to what lies on a table. */
const unturn = (degrees: number) => { const c = Math.cos(radians(degrees)), s = Math.sin(radians(degrees)); return `mat2x2f(${[c, -s, s, c].map(n).join(",")})` }
const { front, back, curtains, shelves } = WALLS, [low, high] = NICHE.boards

/** Where everything stands in the room and what colour its lights are, for the shaders. */
export const PLAN = Object.entries({
  LOW: vec(back, 0, shelves), HIGH: vec(front, CEILING, curtains), CEILING: n(CEILING), PHOTO: vec(...PHOTO), BOUNCE: vec(...BOUNCE_GRID),
  LAMP: vec(...LAMP), SUN: vec(...SUN), BULB: light("#ffdaa9", 1.95), COVE_LIGHT: light("#ffd197", 1.32), NIGHT: light("#5477ae", .22), SHELF_LIGHT: light("#ffcc98", .232),
  WINDOW: vec((WINDOW.parting[0]! + WINDOW.parting[1]!) / 2, 1.3, curtains - .05),
  GLASS: vec(DAYLIGHT.x, 0, DAYLIGHT.z), MORNING: vec(DAYLIGHT.slopeX, DAYLIGHT.slopeY, 1), BEAM_SIZE: vec(DAYLIGHT.width, CEILING, DAYLIGHT.reach), SUN_MAP: vec(...SUN_MAP),

  CONSOLE_AT: vec(CONSOLE.x, 0, CONSOLE.z), CONSOLE_TOP: vec(CONSOLE.halfDepth - .01, .024, CONSOLE.halfWidth - .01), CONSOLE_LEG: n(CONSOLE.legOffset),
  FRAME_AT: vec(front - .024, FRAME.height, CONSOLE.z), FRAME_HALF: vec(FRAME.halfHeight, FRAME.halfWidth),
  ENTRY_FROM: n(CONSOLE.x - CONSOLE.halfDepth), ENTRY_TOP: n(FRAME.height + FRAME.halfHeight), ENTRY_HALF: n(CONSOLE.halfWidth),
  TEA_AT: vec(TEA_TABLE.x, 0, TEA_TABLE.z), TEA_RADIUS: n(TEA_TABLE.radius), TABLE_AT: vec(TABLE[0], 0, TABLE[1]), TABLE_RADIUS: n(table.radius), TABLE_TOP: n(table.height), TABLE_BASE: n(table.base),
  SEAT_AT: vec(seat.x, seat.z), SEAT_ARC: vec(radians(seat.start + seat.sweep / 2), radians(seat.sweep / 2)), SEAT_RADIUS: n(seat.radius), SEAT_DEPTH: n(seat.depth),

  COVES: COVE.length,
  COVE_A: list("vec4f", COVE.map(([[ax, z], [bx]]) => vec(ax, COVE_HEIGHT, z, ax > front - .2 && bx > front - .2 ? .35 : 1))),
  COVE_U: list("vec4f", COVE_STRIPS.map(({ u, length }) => vec(...u, length))), COVE_WALL: list("vec3f", COVE_STRIPS.map(({ wall }) => vec(...wall))),
  COVE_AIM: list("vec3f", COVE_STRIPS.map(({ aim }) => vec(...aim))), COVE_DIR: list("vec3f", COVE_STRIPS.map(({ dir }) => vec(...dir))),

  BEND: vec(CORNER.x, CORNER.z), RADIUS: n(CORNER.radius),
  NICHE_LEFT: n(NICHE.left), NICHE_CROWN: n(NICHE.crown), NICHE_RIGHT: n(NICHE.right), NICHE_SPRING: n(NICHE.spring), NICHE_TOP: n(NICHE.top), NICHE_STRIP: n(NICHE.strip),
  COUNTER: n(NICHE.counter), SHELF_LOW: n(low), SHELF_HIGH: n(high), SHELF_THICK: n(NICHE.thickness),
  LIBRARY: vec(LIBRARY.from, LIBRARY.to, LIBRARY.boards[0]! - LIBRARY.thickness, LIBRARY.boards.at(-1)!), LIT_CUBBY: list("vec4f", LIBRARY.lit.map(cell => vec(...cell))),
  PUCK: list("vec3f", LIBRARY.lit.map(([a, b, , roof]) => vec(...wallPoint((a + b) / 2, roof - LIBRARY.thickness - .012, .025)))), BOOK_SETBACK: n(BOOK_SETBACK),
  STACKS: list("vec2f", STACKS.flatMap(row => row.map(([a, b]) => vec(a, b)))), PRINT_AT: n(PRINT_AT), DECK_AT: vec(...DECK), GLASS_DOORS: n(DISPLAY.doors / (DISPLAY.end - NICHE.left)),

  CONTACT_AT: vec(CONTACT.x, CONTACT.z), CONTACT_SIZE: vec(CONTACT.width, CONTACT.depth), RUG_AT: vec(RUG.x, RUG.z), RUG_HALF: vec(RUG.width / 2, RUG.depth / 2),
  SLAT_PITCH: n(nook.pitch), SLAT_HALF: n(nook.width / 2),
  DOOR_AT: n(door.z), DOOR_TRIM: vec(door.width / 2 + door.gap + .069, door.height + door.undercut + door.gap + .069),
  DOOR_PANEL: vec(door.width / 2 - .132, door.undercut + .194, door.undercut + door.height - .132), DOOR_ROSE: n(door.z + door.width / 2 - .063),
  SLEEVE_AT: vec(table.x + phones.sleeveX, table.z + phones.sleeveZ), SLEEVE_HALF: n(phones.side / 2), SLEEVE_TURN: unturn(phones.angle), PHONES_AT: vec(phones.forward, phones.right), PHONES_TURN: unturn(phones.turn),

  PIANO_GRID: vec(...PIANO_GRID), PIANO_LOW: vec(...PIANO_LOW), PIANO_SIZE: vec(...PIANO_SIZE), STRINGS_AT: vec(0, STRINGS.z), STRINGS_SIZE: vec(STRINGS.halfWidth * 2, STRINGS.halfLength * 2),
  SPEED: n(SPEED), FADE: vec(...FADE),
}).map(([name, value]) => `const ${name} = ${value};`).join("\n")
