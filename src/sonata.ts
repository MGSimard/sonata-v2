import { createSignal } from "solid-js"
import { Audio, type AudioReadout } from "./audio/audio"
import type { SoundfontId } from "./audio/soundfonts"
import { PlayingEngine, type PlayingEvent, type PlayingSettings } from "./engine/engine"
import { Graphics } from "./graphics/graphics"
import type { Tint } from "./graphics/palette"
import type { GraphicsReadout } from "./graphics/protocol"
import { canFullscreen, enterFullscreen, isFullscreen, leaveFullscreen } from "./input/fullscreen"
import { listenToKeyboard } from "./input/keyboard"
import { detectKeyNames, keyNamesFor, type KeyNames } from "./input/layouts"
import { defaultSettings, loadSettings, saveSettings, type Settings } from "./settings"

export type Stage = "loading" | "failed" | "ready" | "playing"
export interface Readout {
  audio: AudioReadout
  graphics: GraphicsReadout | null
}

const isPhone = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600

/** Joins input, engine, sound and graphics. Signals here only inform the interface. */
export function createSonata() {
  const phone = isPhone()
  let current = loadSettings(defaultSettings(phone))

  const engine = new PlayingEngine(current)
  const audio = new Audio(phone ? "small" : "full", current.volume)
  const container = document.createElement("div")
  container.className = "scene"
  const graphics = new Graphics(container, current.quality, current.scene)

  const ambience = audio.ambience()
  ambience.rain.echo(audio.room.outside)
  function setAmbience() {
    ambience.setOn(current.ambience && current.scene === "horizon")
    ambience.winter.setOn(current.ambience && current.scene === "winter")
    ambience.rain.setOn(current.ambience && current.scene === "after-hours")
    ambience.print.setOn(current.ambience && current.scene === "print")
    // The room shapes the piano itself, so it stays when the ambience is off.
    audio.room.setOn(current.scene === "after-hours")
  }
  setAmbience()
  ambience.move(graphics.ears())
  graphics.onMove = (ears) => ambience.move(ears)
  graphics.onMoment = (moment) => {
    ambience.handle(moment)
    if (moment.kind === "after-hours") setStemColour(moment.stems)
  }

  const [settings, setSettings] = createSignal(current)
  const [stage, setStage] = createSignal<Stage>("loading")
  const [progress, setProgress] = createSignal(0)
  /** The Soundfont being loaded in place of the current one. */
  const [switchingTo, setSwitchingTo] = createSignal<SoundfontId | null>(null)
  const [switchFailed, setSwitchFailed] = createSignal<SoundfontId | null>(null)
  const [sustain, setSustain] = createSignal(false)
  const [fullscreen, setFullscreen] = createSignal(false)
  const [firstPerson, setFirstPerson] = createSignal(false)
  /** After Hours' Stems turn from silver blue to gold as the sun rises. Null until that Scene has been shown. */
  const [stemColour, setStemColour] = createSignal<Tint | null>(null)
  const [sceneFailed, setSceneFailed] = createSignal(false)
  const [sceneLoading, setSceneLoading] = createSignal(true)
  const [sceneBuilding, setSceneBuilding] = createSignal(false)
  const [detected, setDetected] = createSignal<KeyNames | null>(null)
  const [readout, setReadout] = createSignal<Readout | null>(null)

  const keyNames = () => {
    const { layout } = settings()
    return layout === "auto" ? (detected() ?? keyNamesFor("QWERTY")) : keyNamesFor(layout)
  }

  // Sound first: nothing may delay a note.
  engine.on((event) => audio.handle(event))
  engine.on((event) => graphics.handle(event))
  engine.on((event) => {
    if (event.type === "start") ambience.play(440 * 2 ** ((event.note - 69) / 12))
  })
  engine.on((event) => {
    if (event.type === "settings") change(event.change)
    else if (event.type === "sustain") setSustain(event.on)
  })

  function change(update: Partial<Settings>) {
    const before = current
    current = { ...current, ...update }
    engine.configure(update satisfies Partial<PlayingSettings>)
    if (current.volume !== before.volume) audio.setVolume(current.volume)
    if (current.ambience !== before.ambience || current.scene !== before.scene) setAmbience()
    if (current.quality !== before.quality || current.scene !== before.scene) {
      ambience.resetScene()
      setSceneLoading(true)
      setSceneFailed(false)
      graphics.setQuality(current.quality)
      graphics.setScene(current.scene)
    }
    if (current.readout !== before.readout) measure(current.readout)
    setSettings(current)
    saveSettings(current)
  }

  let readoutTimer: ReturnType<typeof setInterval> | undefined
  let frameReadout: GraphicsReadout | null = null
  function measure(on: boolean) {
    audio.setMeasuring(on)
    graphics.setMeasuring(on)
    clearInterval(readoutTimer)
    if (on) readoutTimer = setInterval(() => setReadout({ audio: audio.readout(), graphics: frameReadout }), 500)
    else setReadout(null)
  }

  graphics.onReadout = (latest) => (frameReadout = latest)
  graphics.onContext = () => setSceneBuilding(true)
  graphics.onReady = () => {
    setSceneBuilding(false)
    setSceneLoading(false)
  }
  graphics.onCamera = (camera) => setFirstPerson(camera.firstPerson)
  graphics.onFailure = (reason) => {
    ambience.resetScene()
    console.error("The 3D view stopped:", reason)
    frameReadout = null
    setSceneBuilding(false)
    setSceneLoading(false)
    setSceneFailed(true)
  }

  // Signals show a change a moment later, so decisions rest on these instead.
  let loaded = false
  let playing = false
  let covered = false
  let switching = false
  const allowPlaying = () => engine.setEnabled(playing && !covered && !switching, performance.now())
  /** Numbers each load, so one that was replaced can tell and stays quiet. */
  let latestLoad = 0

  async function load() {
    const turn = ++latestLoad
    setProgress(0)
    setStage("loading")
    try {
      await audio.load(current.soundfont, setProgress)
      if (turn !== latestLoad) return
      loaded = true
      measure(current.readout)
      setStage("ready")
    } catch (error) {
      if (turn !== latestLoad) return
      console.error(error)
      setStage("failed")
    }
  }

  /** Changes the Soundfont. The current one stays, silent, until the new one is complete. */
  async function chooseSoundfont(soundfont: SoundfontId) {
    setSwitchFailed(null)
    if (!loaded) {
      if (soundfont === current.soundfont && stage() === "loading") return
      change({ soundfont })
      return load()
    }
    const turn = ++latestLoad
    const finish = () => {
      switching = false
      setSwitchingTo(null)
      allowPlaying()
    }
    if (soundfont === current.soundfont) {
      audio.cancelLoad()
      return finish()
    }
    switching = true
    allowPlaying()
    setProgress(0)
    setSwitchingTo(soundfont)
    try {
      await audio.load(soundfont, setProgress)
      if (turn !== latestLoad) return
      change({ soundfont })
    } catch (error) {
      if (turn !== latestLoad) return
      console.error(error)
      setSwitchFailed(soundfont)
    }
    finish()
  }

  async function play({ fullscreen }: { fullscreen: boolean }) {
    // Both need the click itself, so fullscreen can't wait for sound to start.
    void audio.unlock()
    ambience.start()
    if (fullscreen) await enterFullscreen().catch(() => {})
    setStage("playing")
    playing = true
    allowPlaying()
  }

  function begin() {
    graphics.start()
    listenToKeyboard(engine)
    document.addEventListener("fullscreenchange", () => setFullscreen(isFullscreen()))
    // In a window, CTRL+W would otherwise end the session without a word.
    addEventListener("beforeunload", (event) => {
      if (import.meta.env.PROD && stage() === "playing" && !isFullscreen()) event.preventDefault()
    })
    void detectKeyNames().then(setDetected)
    void load()
  }

  return {
    container, phone, settings, stage, progress, sustain, fullscreen, firstPerson, stemColour, sceneFailed, sceneLoading, sceneBuilding, keyNames, readout,
    detectsLayout: () => detected() !== null,
    canFullscreen: canFullscreen(),
    begin, load, play, change, chooseSoundfont, switchingTo, switchFailed,
    dismissSwitchFailure: () => setSwitchFailed(null),
    /** The start screen shows the whole Scene, even while the piano is drawn unseen behind it. */
    setSceneCovered: (pixels: number) => playing && graphics.setCovered(pixels),
    setFirstPerson: (on: boolean) => graphics.setFirstPerson(on),
    setFullscreen: (on: boolean) => (on ? enterFullscreen() : leaveFullscreen()).catch(() => {}),
    setSustain: (on: boolean) => engine.setSustain(on, performance.now()),
    /** While something covers the piano, the keyboard belongs to that instead. */
    setCovered: (on: boolean) => {
      covered = on
      allowPlaying()
    },
    /** Plays from another window's keyboard too. */
    listenTo: (view: Window) => listenToKeyboard(engine, view),
    press: (source: string, note: number, time: number) => engine.pointerDown(source, note, time),
    release: (source: string, time: number) => engine.pointerUp(source, time),
    onPlaying: (listener: (event: PlayingEvent) => void) => engine.on(listener),
    onKeys: (listener: (note: number, down: boolean) => void) => engine.onKeys(listener),
  }
}

export type Sonata = ReturnType<typeof createSonata>
