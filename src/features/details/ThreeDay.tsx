// Today and the next two days: high and low, the day's condition and the
// chance of rain. Laid out as three columns divided by ink rules on wide
// screens and stacked rows on phones, rather than three identical cards.
import type { Units } from '../../app/weatherSlice'
import { formatTemp } from '../../lib/format'
import type { Forecast } from '../../types/weatherTypes'
import { dayLabel } from './hours'

interface ThreeDayProps {
  forecast: Forecast
  units: Units
}

export default function ThreeDay({ forecast, units }: ThreeDayProps) {
  const metric = units === 'metric'
  return (
    <ol className="grid border-y border-[var(--rule)] sm:grid-cols-3">
      {forecast.forecastday.map((d, i) => (
        <li
          key={d.date}
          className="border-t border-[var(--rule)] py-5 first:border-t-0 sm:border-t-0 sm:border-l sm:px-6 sm:first:border-l-0 sm:first:pl-0"
        >
          <h3 className="text-base font-semibold">{dayLabel(d.date, i)}</h3>
          <p className="mt-1 font-display text-5xl font-extrabold leading-none">
            <span className="sr-only">High </span>
            {formatTemp(metric ? d.day.maxtemp_c : d.day.maxtemp_f)}
          </p>
          <p className="mt-2 text-base">
            Low {formatTemp(metric ? d.day.mintemp_c : d.day.mintemp_f)}
          </p>
          <p className="mt-3 text-base">{d.day.condition.text}</p>
          <p className="text-sm text-[var(--ink-soft)]">
            {d.day.daily_chance_of_rain}% chance of rain
          </p>
        </li>
      ))}
    </ol>
  )
}
