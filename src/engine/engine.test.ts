import { describe, expect, it } from "vitest"
import { DEFAULT_BINDINGS, PlayingEngine, canBind, rebind, type PlayingEvent, type PlayingSettings } from "./engine"
import { MAX_TRANSPOSE, MIN_TRANSPOSE, PLAYING_KEYS, pressForEachNote } from "./keymap"

it("shows already held keys once and clears them on the final lift, independent of sustain", () => {
  const engine = new PlayingEngine()
  engine.setEnabled(true, 0)
  engine.setSustain(true, 1)
  engine.pointerDown("a", 60, 2)
  engine.pointerDown("b", 60, 3)
  engine.pointerDown("c", 62, 4)
  engine.pointerUp("c", 5)
  const changes: [number, boolean][] = []
  const stop = engine.onKeys((note, down) => changes.push([note, down]))
  engine.pointerUp("a", 6)
  expect(changes).toEqual([[60, true]])
  engine.pointerUp("b", 7)
  engine.pointerDown("d", 64, 8)
  stop()
  engine.releaseAll(9)
  expect(changes).toEqual([[60, true], [60, false], [64, true]])
})

/** A player at a QWERTY keyboard. Keys are named by what is printed on them. */
function player(settings: Partial<PlayingSettings> = {}, { loaded = true } = {}) {
  const engine = new PlayingEngine(settings)
  const events: PlayingEvent[] = []
  engine.on((event) => events.push(event))
  if (loaded) engine.setEnabled(true, 0)

  let time = 0
  const held = { shiftKey: false, ctrlKey: false, altKey: false, metaKey: false }
  const modifiers = { Shift: "shiftKey", Ctrl: "ctrlKey", Alt: "altKey", Cmd: "metaKey" } as const
  const codeOf = (key: string) =>
    /^\d$/.test(key) ? `Digit${key}` : /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : key
  const isModifier = (key: string): key is keyof typeof modifiers => key in modifiers

  const self = {
    engine,
    events,
    down(key: string, { repeat = false } = {}) {
      if (isModifier(key)) held[modifiers[key]] = true
      return engine.keyDown({ code: codeOf(key), repeat, timeStamp: ++time, ...held })
    },
    up(key: string) {
      if (isModifier(key)) held[modifiers[key]] = false
      engine.keyUp({ code: codeOf(key), timeStamp: ++time })
    },
    /** Presses a combination like "Shift+1" and lets go, returning the note it played. */
    play(combination: string): number | null {
      const keys = combination.split("+")
      const before = events.length
      for (const key of keys) self.down(key)
      for (const key of keys.reverse()) self.up(key)
      const start = events.slice(before).find((event) => event.type === "start")
      return start ? start.note : null
    },
    of: <T extends PlayingEvent["type"]>(type: T) =>
      events.filter((event): event is Extract<PlayingEvent, { type: T }> => event.type === type),
  }
  return self
}

const ROW = [..."1234567890qwertyuiopasdfghjklzxcvbnm"]
const [C2, C7, A0, C8] = [36, 96, 21, 108]

describe("naturals and sharps", () => {
  it("plays every natural from C2 to C7 on the unshifted keys", () => {
    const { play } = player()
    const naturals = []
    for (let note = C2; note <= C7; note++) if (![1, 3, 6, 8, 10].includes(note % 12)) naturals.push(note)
    expect(ROW.map((key) => play(key))).toEqual(naturals)
  })

  it.each([MIN_TRANSPOSE, 0, MAX_TRANSPOSE])(
    "plays the sharp above a natural with Shift, and the natural where there is none, at transpose %i",
    (transpose) => {
      const { play } = player({ transpose })
      for (const key of ROW) {
        const natural = play(key)!
        const hasSharp = ![4, 11].includes((natural - transpose) % 12) && key !== "m"
        expect(play(`Shift+${key}`), key).toBe(hasSharp ? natural + 1 : natural)
      }
    },
  )
})

describe("stray notes", () => {
  it.each([["1", A0], ["t", 35], ["y", 97], ["j", C8], ["k", null], ["m", null]])("plays Ctrl+%s", (key, note) => {
    expect(player().play(`Ctrl+${key}`)).toBe(note)
  })

  it("ignores Shift", () => {
    expect(player().play("Ctrl+Shift+3")).toBe(A0 + 2)
  })

  it("reaches all 88 notes together with the normal keys", () => {
    const { play } = player()
    const notes = ROW.flatMap((key) => [play(key), play(`Shift+${key}`), play(`Ctrl+${key}`)])
    expect(new Set(notes.filter((note) => note !== null)).size).toBe(88)
  })

  it("plays them with the windowed substitute too, until it is let go", () => {
    const { play, down, up } = player()
    down("Backquote")
    expect(play("t")).toBe(35)
    up("Backquote")
    expect(play("1")).toBe(C2)
  })
})

describe("transpose", () => {
  it("moves normal and stray notes", () => {
    const { play } = player({ transpose: 5 })
    expect([play("1"), play("m"), play("Ctrl+1"), play("Ctrl+t")]).toEqual([41, 101, 26, 40])
  })

  it("silences keys that land off the piano", () => {
    const low = player({ transpose: -15 })
    expect([low.play("1"), low.play("Ctrl+t"), low.play("Ctrl+y")]).toEqual([A0, null, 82])
    const high = player({ transpose: 12 })
    expect([high.play("m"), high.play("Ctrl+y")]).toEqual([C8, null])
  })

  it("steps with the arrows and stops where 1 or m reaches the end of the piano", () => {
    const { down, up, play } = player()
    const tap = (key: string, times: number) => {
      for (let i = 0; i < times; i++) (down(key), up(key))
    }
    tap("ArrowUp", 20)
    expect(play("m")).toBe(C8)
    tap("ArrowDown", 40)
    expect(play("1")).toBe(A0)
  })

  it("leaves held notes at the pitch they started with", () => {
    const { down, up, of } = player()
    down("1")
    down("ArrowUp")
    up("1")
    expect(of("start").map((event) => event.note)).toEqual([C2])
    expect(of("stop").map((event) => event.note)).toEqual([C2])
  })
})

describe("holding and releasing", () => {
  it.each(["Shift", "Ctrl"])("ends the same note when %s is let go first", (modifier) => {
    const { down, up, of } = player()
    down(modifier)
    down("1")
    up(modifier)
    expect(of("stop")).toEqual([])
    up("1")
    expect(of("stop")[0]!.note).toBe(of("start")[0]!.note)
  })

  it("plays a held key once but still keeps its repeats from the browser", () => {
    const { down, of } = player()
    down("1")
    expect(down("1", { repeat: true })).toBe(true)
    expect(of("start")).toHaveLength(1)
  })

  it("keeps silent piano keys from the browser", () => {
    const { down } = player()
    down("Ctrl")
    expect(down("k")).toBe(true)
  })

  it("leaves other keys and Alt or Cmd shortcuts to the browser", () => {
    const { down, up, of } = player()
    expect(down("F5")).toBe(false)
    down("Alt")
    expect(down("1")).toBe(false)
    up("Alt")
    down("Cmd")
    expect(down("c")).toBe(false)
    expect(of("start")).toEqual([])
  })

  it("carries the time of the input that caused each event", () => {
    const { down, up, events } = player()
    down("1")
    up("1")
    expect(events).toMatchObject([
      { type: "start", time: 1 },
      { type: "stop", time: 2 },
      { type: "damp", time: 2 },
    ])
  })

  it("recovers when a key's release was never reported", () => {
    const { down, up, of } = player()
    down("1")
    down("1")
    expect(of("stop")).toHaveLength(1)
    up("1")
    expect(of("start").map((event) => event.id)).toEqual(of("stop").map((event) => event.id))
  })

  it("lets go of everything when focus is lost", () => {
    const { down, engine, of } = player()
    down("1")
    down("Space")
    down("2")
    engine.releaseAll(99)
    expect(of("stop").map((event) => event.time)).toEqual([99, 99])
    expect(of("damp").map((event) => event.note).sort()).toEqual([36, 38])
    expect(engine.sustain).toBe(false)
  })

  it("lets go of everything when Cmd goes down, since its releases are never reported", () => {
    const { down, of } = player()
    down("1")
    down("Cmd")
    expect(of("damp")).toHaveLength(1)
  })
})

describe("one note held twice", () => {
  it("strikes again for each press and ends when the last is released", () => {
    const { down, up, engine, of } = player()
    down("1")
    engine.pointerDown("finger", C2, 50)
    up("1")
    expect(of("start").map((event) => event.note)).toEqual([C2, C2])
    expect(of("stop")).toMatchObject([{ lifted: false }])
    expect(of("damp")).toEqual([])
    engine.pointerUp("finger", 60)
    expect(of("stop")).toMatchObject([{ lifted: false }, { lifted: true }])
    expect(of("damp")).toMatchObject([{ note: C2, time: 60 }])
  })
})

describe("sustain", () => {
  it("keeps released notes ringing while held, but not their stems", () => {
    const { down, up, of } = player()
    down("Space")
    down("1")
    up("1")
    expect(of("stop")).toHaveLength(1)
    expect(of("damp")).toEqual([])
    up("Space")
    expect(of("damp")).toMatchObject([{ note: C2 }])
  })

  it("does not cut notes that are still held when it ends", () => {
    const { down, up, of } = player()
    down("Space")
    down("1")
    up("Space")
    expect(of("damp")).toEqual([])
    up("1")
    expect(of("damp")).toHaveLength(1)
  })

  it("turns on and off with separate presses in toggle mode", () => {
    const { down, up, engine } = player({ sustainMode: "toggle" })
    down("Space")
    down("Space", { repeat: true })
    up("Space")
    expect(engine.sustain).toBe(true)
    down("Space")
    expect(engine.sustain).toBe(false)
  })
})

describe("sustain and focus", () => {
  it("stays on in toggle mode when focus is lost, while notes are still let go", () => {
    const { down, up, engine, of } = player({ sustainMode: "toggle" })
    down("Space")
    up("Space")
    down("1")
    engine.releaseAll(99)
    engine.releaseAll(100)
    expect(engine.sustain).toBe(true)
    expect(of("stop")).toHaveLength(1)
    expect(of("damp")).toEqual([])
    down("Space")
    expect(of("damp")).toMatchObject([{ note: C2 }])
  })

  it("stays on when it was turned on from the screen", () => {
    const { engine } = player()
    engine.setSustain(true, 5)
    engine.releaseAll(99)
    expect(engine.sustain).toBe(true)
  })

  it("keeps a new screen toggle even if Space is still held", () => {
    const { down, engine } = player()
    down("Space")
    engine.setSustain(false, 5)
    engine.setSustain(true, 6)
    engine.releaseAll(99)
    expect(engine.sustain).toBe(true)
  })

  it("is let go in hold mode, since the key's release is never seen", () => {
    const { down, engine } = player()
    down("Space")
    engine.releaseAll(99)
    expect(engine.sustain).toBe(false)
  })

  it("ends when the held key is released after a toggle-mode switch", () => {
    const { down, up, engine } = player({ sustainMode: "toggle" })
    down("Space")
    up("Space")
    engine.configure({ sustainMode: "hold" })
    down("Space")
    up("Space")
    expect(engine.sustain).toBe(false)
  })
})

describe("volume", () => {
  it("steps with the arrows, repeats while held, and stays between 0 and 200%", () => {
    const { down, of } = player({ volume: 1.9 })
    down("ArrowRight")
    for (let i = 0; i < 5; i++) down("ArrowRight", { repeat: true })
    expect(of("settings").at(-1)!.change).toEqual({ volume: 2 })
    for (let i = 0; i < 50; i++) down("ArrowLeft", { repeat: true })
    expect(of("settings").at(-1)!.change).toEqual({ volume: 0 })
  })
})

describe("turning the Sheet", () => {
  it("goes on and back, also while the key is held, without touching the notes", () => {
    const { down, events } = player()
    expect(down("PageDown")).toBe(true)
    down("PageDown", { repeat: true })
    down("PageUp")
    expect(events).toEqual([1, 1, -1].map((direction) => ({ type: "page", direction })))
  })
})

describe("loading", () => {
  it("drops input instead of saving it for later", () => {
    const { down, engine, events } = player({}, { loaded: false })
    down("1")
    down("Space")
    engine.pointerDown("finger", 60, 5)
    engine.setEnabled(true, 10)
    down("1", { repeat: true })
    expect(events).toEqual([])
  })
})

describe("rebinding", () => {
  it("uses the new key and frees the old one", () => {
    const { down, engine } = player({ bindings: rebind(DEFAULT_BINDINGS, "sustain", "CapsLock") })
    expect(down("Space")).toBe(false)
    down("CapsLock")
    expect(engine.sustain).toBe(true)
  })

  it("swaps two controls rather than leaving one without a key", () => {
    const bindings = rebind(DEFAULT_BINDINGS, "sustain", "ArrowUp")
    expect(bindings).toMatchObject({ sustain: "ArrowUp", transposeUp: "Space" })
  })

  it("refuses keys that play notes or belong to the browser", () => {
    expect(["KeyA", "Digit1", "Escape", "ShiftLeft", "F5"].some(canBind)).toBe(false)
    expect(["Space", "Comma", "Numpad0", "CapsLock"].every(canBind)).toBe(true)
  })
})

describe("labels", () => {
  it.each([-15, -4, 0, 7, 12])("names the press that really plays each note at transpose %i", (transpose) => {
    const { engine, of } = player({ transpose })
    for (const [note, { code, sharp, stray }] of pressForEachNote(transpose)) {
      engine.keyDown({
        code, shiftKey: sharp, ctrlKey: stray, altKey: false, metaKey: false, repeat: false, timeStamp: 1,
      })
      engine.keyUp({ code, timeStamp: 2 })
      expect(of("start").at(-1)!.note).toBe(note)
    }
    expect(PLAYING_KEYS).toHaveLength(36)
  })
})
