import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { Forecast, ForecastDay, HourData } from '../../types/weatherTypes'
import HourlyStrip from './HourlyStrip'
import ThreeDay from './ThreeDay'

const hour = (date: string, h: number): HourData => ({
  time: `${date} ${String(h).padStart(2, '0')}:00`,
  temp_c: h - 5,
  temp_f: h + 40,
  precip_mm: 0,
  precip_in: 0,
  wind_kph: 0,
  wind_mph: 0,
  condition: { text: 'Light rain', icon: '', code: 1183 },
})

const day = (date: string, max: number): ForecastDay => ({
  date,
  day: {
    avgtemp_c: 0,
    avgtemp_f: 32,
    maxtemp_c: max,
    maxtemp_f: max + 30,
    mintemp_c: -3.4,
    mintemp_f: 26,
    daily_chance_of_rain: 40,
    condition: { text: 'Patchy rain nearby', icon: '' },
  },
  astro: { sunrise: '07:30 AM', sunset: '04:20 PM' },
  hour: Array.from({ length: 24 }, (_, h) => hour(date, h)),
})

const forecast: Forecast = {
  forecastday: [day('2026-12-09', 7), day('2026-12-10', 8), day('2026-12-11', 9)],
}

describe('HourlyStrip', () => {
  it('lists 24 hours from now, in the chosen unit', () => {
    const { rerender } = render(<HourlyStrip forecast={forecast} localtime="2026-12-09 19:10" units="metric" />)
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items).toHaveLength(24)
    expect(items[0]).toHaveTextContent('Now')
    expect(items[0]).toHaveTextContent('14°')
    expect(items[5]).toHaveTextContent('00:00')
    expect(items[5]).toHaveTextContent('−5°')

    rerender(<HourlyStrip forecast={forecast} localtime="2026-12-09 19:10" units="imperial" />)
    expect(within(screen.getByRole('list')).getAllByRole('listitem')[0]).toHaveTextContent('59°')
  })

  it('can be scrolled from the keyboard', () => {
    render(<HourlyStrip forecast={forecast} localtime="2026-12-09 19:10" units="metric" />)
    expect(screen.getByRole('region', { name: 'Hourly forecast, scrolls sideways' })).toHaveAttribute('tabindex', '0')
  })

  it('is named apart from its section, so the landmark list stays unambiguous', () => {
    render(<HourlyStrip forecast={forecast} localtime="2026-12-09 19:10" units="metric" />)
    expect(screen.queryByRole('region', { name: 'Next 24 hours' })).toBeNull()
  })
})

describe('ThreeDay', () => {
  it('shows each day with its high, low and chance of rain', () => {
    render(<ThreeDay forecast={forecast} units="metric" />)
    const items = screen.getAllByRole('listitem')
    expect(items.map((li) => within(li).getByRole('heading').textContent)).toEqual([
      'Today',
      'Tomorrow',
      'Fri 11 Dec',
    ])
    expect(items[0]).toHaveTextContent('High 7°')
    expect(items[0]).toHaveTextContent('Low −3°')
    expect(items[0]).toHaveTextContent('40% chance of rain')
    expect(items[0]).toHaveTextContent('Patchy rain nearby')
  })
})
