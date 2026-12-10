// The next 24 hours as a horizontal strip, starting at the city's current
// hour and running past midnight. It replaces the old four fixed "Temp @"
// boxes, which read hard-coded indexes into today's hours (and showed 3 PM
// under the 7 PM label). The strip scrolls sideways on narrow screens and is
// focusable so keyboard users can scroll it too.
import type { Units } from '../../app/weatherSlice'
import { formatTemp } from '../../lib/format'
import type { Forecast } from '../../types/weatherTypes'
import { nextHours } from './hours'

interface HourlyStripProps {
  forecast: Forecast
  localtime: string
  units: Units
}

export default function HourlyStrip({ forecast, localtime, units }: HourlyStripProps) {
  const hours = nextHours(forecast, localtime, 24)
  return (
    <div
      // Named apart from its "Next 24 hours" section: two regions with one
      // name are indistinguishable in a screen reader's landmark list.
      role="region"
      aria-label="Hourly forecast, scrolls sideways"
      tabIndex={0}
      className="-mx-1 overflow-x-auto px-1 pb-3 [scrollbar-color:var(--ink-soft)_transparent] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
    >
      <ol className="flex w-max">
        {hours.map((h, i) => (
          <li
            key={h.time}
            className="flex w-24 shrink-0 flex-col gap-1 border-l border-[var(--rule)] px-3 first:border-l-0 first:pl-0"
          >
            <span className="text-sm font-semibold text-[var(--ink-soft)]">
              {i === 0 ? 'Now' : h.time.slice(11, 16)}
            </span>
            <span className="font-display text-3xl font-bold">
              {formatTemp(units === 'metric' ? h.temp_c : h.temp_f, units)}
            </span>
            <span className="text-xs leading-snug text-[var(--ink-soft)]">{h.condition.text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
