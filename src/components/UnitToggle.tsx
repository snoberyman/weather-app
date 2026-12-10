// The °C / °F switch. Two real buttons with aria-pressed rather than a
// checkbox, so the state reads aloud as "°F, pressed". The store persists the
// choice, so this component only dispatches.
import { useAppDispatch, useAppSelector } from '../app/store'
import { setUnits, type Units } from '../app/weatherSlice'

const OPTIONS: { units: Units; label: string }[] = [
  { units: 'metric', label: '°C' },
  { units: 'imperial', label: '°F' },
]

const UnitToggle = () => {
  const dispatch = useAppDispatch()
  const units = useAppSelector((s) => s.weather.units)
  return (
    <div
      role="group"
      aria-label="Temperature units"
      className="flex shrink-0 rounded-md overflow-hidden border border-[var(--ink)]"
    >
      {OPTIONS.map((o) => (
        <button
          key={o.units}
          type="button"
          aria-pressed={units === o.units}
          onClick={() => dispatch(setUnits(o.units))}
          className="px-3 py-1.5 text-sm font-semibold cursor-pointer text-[var(--ink)] bg-[var(--sky-top,transparent)] aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--sky-top,#000)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default UnitToggle
