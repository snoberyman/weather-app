import { describe, it, expect } from 'vitest'
import type { Forecast, ForecastDay, HourData } from '../../types/weatherTypes'
import { dayLabel, nextHours, rainBands } from './hours'

// Three days of hours whose temperature is the hour of the day plus 100 per
// day (day 1, 15:00 is 115°), so any slot can be checked against its source.
function hour(date: string, h: number, day: number): HourData {
  return {
    time: `${date} ${String(h).padStart(2, '0')}:00`,
    temp_c: day * 100 + h,
    temp_f: day * 100 + h + 0.5,
    precip_mm: 0,
    precip_in: 0,
    wind_kph: 0,
    wind_mph: 0,
    condition: { text: 'Clear', icon: '', code: 1000 },
  }
}

const DATES = ['2026-12-09', '2026-12-10', '2026-12-11']
const forecast = {
  forecastday: DATES.map((date, d) => ({
    date,
    hour: Array.from({ length: 24 }, (_, h) => hour(date, h, d)),
  })) as unknown as [ForecastDay, ForecastDay, ForecastDay],
} satisfies Forecast

describe('nextHours', () => {
  it('starts at the current local hour and runs into the next day', () => {
    const hours = nextHours(forecast, '2026-12-09 22:15', 24)
    expect(hours).toHaveLength(24)
    expect(hours[0].time).toBe('2026-12-09 22:00')
    expect(hours[2].time).toBe('2026-12-10 00:00')
    expect(hours[23].time).toBe('2026-12-10 21:00')
  })

  it('starts at hour 0 of the first day just after midnight', () => {
    const hours = nextHours(forecast, '2026-12-09 00:05', 24)
    expect(hours[0].time).toBe('2026-12-09 00:00')
    expect(hours[23].time).toBe('2026-12-09 23:00')
  })

  // The old UI labelled hour 15 as "Temp @ 07 PM".
  it('shows the 19:00 temperature for the 19:00 slot', () => {
    const hours = nextHours(forecast, '2026-12-09 18:40', 24)
    const seven = hours.find((h) => h.time === '2026-12-09 19:00')
    expect(seven?.temp_c).toBe(19)
  })

  it('reads the local date, not the first forecast day, to find "now"', () => {
    const hours = nextHours(forecast, '2026-12-10 03:00', 3)
    expect(hours.map((h) => h.temp_c)).toEqual([103, 104, 105])
  })

  it('stops at the end of the forecast instead of padding', () => {
    expect(nextHours(forecast, '2026-12-11 20:00', 24)).toHaveLength(4)
  })

  it('accepts a single-digit hour in the local time', () => {
    expect(nextHours(forecast, '2026-12-09 7:05', 1)[0].time).toBe('2026-12-09 07:00')
  })
})

describe('dayLabel', () => {
  it('names today and tomorrow, then the weekday and date', () => {
    expect(dayLabel('2026-12-09', 0)).toBe('Today')
    expect(dayLabel('2026-12-10', 1)).toBe('Tomorrow')
    expect(dayLabel('2026-12-11', 2)).toBe('Fri 11 Dec')
  })
})

describe('rainBands', () => {
  it('keeps the light, moderate and heavy thresholds in each unit', () => {
    expect(rainBands('metric').map((b) => [b.name, b.from])).toEqual([
      ['None', 0],
      ['Light', 0.01],
      ['Moderate', 2.5],
      ['Heavy', 7.6],
    ])
    expect(rainBands('imperial').map((b) => b.from)).toEqual([0, 0.001, 0.1, 0.3])
  })

  it('leaves no gap between neighbouring bands', () => {
    for (const units of ['metric', 'imperial'] as const) {
      const bands = rainBands(units)
      for (let i = 1; i < bands.length; i++) expect(bands[i - 1].to).toBe(bands[i].from)
    }
  })
})
