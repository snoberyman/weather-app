// Pure helpers that shape WeatherAPI's forecast for the details section: which
// hours come next, what to call each day, and where light rain ends and heavy
// rain begins. Kept free of React so the time arithmetic is tested directly.
import type { Units } from '../../app/weatherSlice'
import type { Forecast, HourData } from '../../types/weatherTypes'

// The next `count` hours, starting with the one the city's clock is in now.
// WeatherAPI gives each day its own 24 hours, so the days are joined into one
// run and the slice starts at today's index for the current hour; that is what
// lets the strip cross midnight. The day is found by date, not assumed to be
// the first, because the forecast and the local clock can disagree around
// midnight. Near the end of the forecast fewer hours come back, never padding.
export function nextHours(forecast: Forecast, localtime: string, count: number): HourData[] {
  const [date, clock = '0:00'] = localtime.split(' ')
  const hourNow = parseInt(clock, 10) || 0
  const days = forecast.forecastday
  const today = Math.max(
    0,
    days.findIndex((d) => d.date === date),
  )
  const run = days.slice(today).flatMap((d) => d.hour)
  return run.slice(hourNow, hourNow + count)
}

const WEEKDAY = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

// "Today", "Tomorrow", then "Fri 11 Dec". The date is read as UTC midnight and
// formatted in UTC, so the weekday is the city's and not shifted by the
// visitor's own time zone.
export function dayLabel(date: string, index: number): string {
  if (index === 0) return 'Today'
  if (index === 1) return 'Tomorrow'
  return WEEKDAY.format(new Date(`${date}T00:00:00Z`)).replace(',', '')
}

export interface RainBand {
  name: 'None' | 'Light' | 'Moderate' | 'Heavy'
  from: number
  to: number
}

// Hourly rain rates, per the usual meteorological bands: light under 2.5 mm
// (0.1 in), moderate to 7.6 mm (0.3 in), heavy above. Each band starts where
// the last ends so no reading falls between two colours on the heatmap.
export function rainBands(units: Units): RainBand[] {
  const [trace, light, moderate, top] =
    units === 'metric' ? [0.01, 2.5, 7.6, 500] : [0.001, 0.1, 0.3, 20]
  return [
    { name: 'None', from: 0, to: trace },
    { name: 'Light', from: trace, to: light },
    { name: 'Moderate', from: light, to: moderate },
    { name: 'Heavy', from: moderate, to: top },
  ]
}
