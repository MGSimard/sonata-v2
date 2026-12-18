import { createSignal, onCleanup } from "solid-js"
import type { WinterSound } from "../audio/winter-air"
import type { Sonata } from "../sonata"

const sounds = [
  ["snow", "Snowfall"], ["flakes", "Snow brush"], ["floor", "Stillness"],
  ["spruce-a", "Spruce A"], ["spruce-b", "Spruce B"], ["owl", "Owl"],
] as const

export function WinterSounds(props: { sonata: Sonata }) {
  const [active, setActive] = createSignal<WinterSound | null>(null)
  const [boost, setBoost] = createSignal(false)
  const [error, setError] = createSignal(false)
  let controller: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  function stop() {
    controller?.abort()
    clearTimeout(timer)
    setActive(null)
  }
  onCleanup(stop)

  async function play(sound: WinterSound) {
    stop()
    setError(false)
    controller = new AbortController()
    const { signal } = controller
    setActive(sound)
    try {
      const seconds = await props.sonata.audition!(sound, boost(), signal)
      if (seconds && !signal.aborted) timer = setTimeout(stop, seconds * 1000)
    } catch {
      if (signal.aborted) return
      stop()
      setError(true)
    }
  }

  return (
    <details class="winter-sounds" onToggle={e => { if (!e.currentTarget.open) stop() }}>
      <style>{`
        .winter-sounds { position:absolute; z-index:5; left:16px; top:64px; color:#edf2fa;
          background:#101723ed; border:1px solid #ffffff29; border-radius:12px; font:13px/1.4 system-ui;
          max-height:calc(100% - 80px); overflow:auto; pointer-events:auto }
        .winter-sounds summary { cursor:pointer; padding:9px 13px; font-weight:550 }
        .winter-sounds section { padding:0 10px 10px; width:min(292px, 88vw) }
        .winter-sounds div { display:grid; grid-template-columns:repeat(3,1fr); gap:5px }
        .winter-sounds button { font:inherit; color:inherit; padding:8px 3px; border:0; border-radius:6px;
          cursor:pointer; background:#ffffff14 }
        .winter-sounds button:hover { background:#ffffff28 }
        .winter-sounds button[aria-pressed=true] { background:#f0d5ad; color:#151b29 }
        .winter-sounds footer { display:flex; align-items:center; justify-content:space-between; margin-top:9px }
        .winter-sounds footer button { padding:5px 14px }
        .winter-sounds button:disabled { opacity:.45; cursor:default }
      `}</style>
      <summary>Winter sounds · Dev</summary>
      <section>
        <div>{sounds.map(([id, label]) => (
          <button type="button" aria-pressed={active() === id ? "true" : "false"} onClick={() => void play(id)}>{label}</button>
        ))}</div>
        <footer>
          <button type="button" aria-pressed={boost() ? "true" : "false"} onClick={() => {
            const sound = active()
            setBoost(!boost())
            if (sound) void play(sound)
          }}>Boost +28 dB</button>
          <button type="button" disabled={!active()} onClick={stop}>Stop</button>
        </footer>
        {error() && <p role="alert">Couldn’t play that sound. Try again.</p>}
      </section>
    </details>
  )
}
