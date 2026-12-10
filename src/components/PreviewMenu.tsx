// "Preview other weather": a disclosure menu in the bottom-right corner of
// the first screen that lets a visitor play any of the seven scenes (day or
// night) over the current city. It only sets the store's preview; the hero
// text and details keep the real data, and the engine eases between scenes
// like any other param change.
import { useEffect, useId, useRef, useState } from 'react'
import { useAppDispatch, useAppSelector } from '../app/store'
import { clearPreview, setPreview } from '../app/weatherSlice'
import type { SceneKind } from '../scene/types'

const SCENES: { kind: SceneKind; label: string }[] = [
  { kind: 'clear', label: 'Sunny' },
  { kind: 'partlyCloudy', label: 'Partly cloudy' },
  { kind: 'cloudy', label: 'Cloudy' },
  { kind: 'fog', label: 'Fog' },
  { kind: 'rain', label: 'Rain' },
  { kind: 'snow', label: 'Snow' },
  { kind: 'storm', label: 'Thunderstorm' },
]

// The shared solid surface (src/lib/surface.ts), so the text keeps 4.5:1
// over every scene, the same as the search input (no frosted glass).
const SURFACE = 'border border-[var(--ink)] bg-[var(--surface)] text-[var(--ink)]'
const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]'
const PRESSED = 'aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--sky-top,#000)]'

const PreviewMenu = () => {
  const dispatch = useAppDispatch()
  const preview = useAppSelector((s) => s.weather.preview)
  const liveIsDay = useAppSelector((s) => s.weather.data?.current.is_day !== 0)
  // Day or night chosen before any scene: there is no preview to hold it yet.
  const [chosenDay, setChosenDay] = useState<boolean | null>(null)
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  // Previewing reads from the store; otherwise start from the live day/night.
  const isDay = preview?.isDay ?? chosenDay ?? liveIsDay

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function chooseScene(kind: SceneKind) {
    dispatch(setPreview({ kind, isDay }))
  }

  function chooseDay(day: boolean) {
    if (preview) dispatch(setPreview({ kind: preview.kind, isDay: day }))
    else setChosenDay(day)
  }

  function backToLive() {
    dispatch(clearPreview())
    setChosenDay(null)
  }

  const current = preview && SCENES.find((s) => s.kind === preview.kind)?.label
  const buttonLabel = preview
    ? `Previewing: ${current} (${preview.isDay ? 'day' : 'night'})`
    : 'Preview other weather'

  return (
    // The panel follows the button in the DOM so Tab enters it next, while
    // column-reverse draws it above the button.
    <div
      ref={rootRef}
      className="absolute bottom-4 right-4 z-[10] flex flex-col-reverse items-end gap-2 font-['Archivo',sans-serif] sm:bottom-6 sm:right-8"
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={`cursor-pointer rounded-md px-3 py-2 text-sm font-semibold ${SURFACE} ${FOCUS}`}
      >
        {buttonLabel}
      </button>
      {open && (
        <div id={panelId} className={`flex w-64 flex-col gap-3 rounded-md p-3 ${SURFACE}`}>
          <div role="group" aria-label="Weather" className="grid grid-cols-2 gap-1.5">
            {SCENES.map((s) => (
              <button
                key={s.kind}
                type="button"
                aria-pressed={preview?.kind === s.kind}
                onClick={() => chooseScene(s.kind)}
                className={`cursor-pointer rounded-md border border-[var(--ink)] px-2 py-1.5 text-sm font-semibold ${PRESSED} ${FOCUS}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div
            role="group"
            aria-label="Time of day"
            className="flex overflow-hidden rounded-md border border-[var(--ink)]"
          >
            {[
              { day: true, label: 'Day' },
              { day: false, label: 'Night' },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                aria-pressed={isDay === o.day}
                onClick={() => chooseDay(o.day)}
                className={`flex-1 cursor-pointer px-3 py-1.5 text-sm font-semibold ${PRESSED} ${FOCUS}`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {preview && (
            <button
              type="button"
              onClick={backToLive}
              className={`cursor-pointer text-left text-sm font-semibold underline ${FOCUS}`}
            >
              Back to live weather
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default PreviewMenu
