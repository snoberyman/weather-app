import { describe, expect, it } from 'vitest'
import { selectHero, selectSceneParams } from './selectors'
import type { RootState } from './store'
import type { WeatherData } from '../types/weatherTypes'
import type { WeatherState } from './weatherSlice'

const data = {
  location: { name: 'Vancouver', localtime: '2026-12-09 12:00' },
  current: {
    temp_c: 9,
    temp_f: 48.2,
    feelslike_c: 7,
    feelslike_f: 44.6,
    wind_kph: 12,
    wind_mph: 7.5,
    wind_degree: 225,
    wind_dir: 'SW',
    is_day: 1,
    condition: { text: 'Light rain', icon: '', code: 1183 },
  },
  forecast: { forecastday: [{ astro: { sunrise: '07:30 AM', sunset: '04:20 PM' } }] },
} as unknown as WeatherData

const state = (over: Partial<WeatherState> = {}): RootState =>
  ({
    weather: {
      data,
      status: 'ready',
      error: null,
      lastQuery: undefined,
      units: 'metric',
      preview: null,
      ...over,
    },
  }) as RootState

describe('selectSceneParams', () => {
  it('derives scene params from the live data', () => {
    const p = selectSceneParams(state())
    expect(p).toMatchObject({
      kind: 'rain',
      intensity: 'light',
      precip: 'rain',
      isDay: true,
      windKph: 12,
      windDegree: 225,
    })
    expect(typeof p?.sunProgress).toBe('number')
  })

  it('overrides condition and time of day with a preview but keeps real wind', () => {
    const p = selectSceneParams(state({ preview: { kind: 'snow', isDay: false } }))
    expect(p).toMatchObject({
      kind: 'snow',
      precip: 'snow',
      isDay: false,
      sunProgress: null,
      windKph: 12,
    })
  })

  it('maps a storm preview to storm with rain', () => {
    expect(selectSceneParams(state({ preview: { kind: 'storm', isDay: true } }))).toMatchObject({
      kind: 'storm',
      precip: 'rain',
    })
  })

  it('is null with no data', () => {
    expect(selectSceneParams(state({ data: null }))).toBeNull()
  })
})

describe('memoisation', () => {
  it('returns the same reference for the same state', () => {
    const s = state()
    expect(selectSceneParams(s)).toBe(selectSceneParams(s))
    expect(selectHero(s)).toBe(selectHero(s))
  })
})

describe('selectHero', () => {
  it('builds the city, temperature and one-line summary', () => {
    expect(selectHero(state())).toEqual({
      city: 'Vancouver',
      temp: '9°',
      tempValue: 9,
      line: 'Light rain, feels like 7°. Wind 12 km/h from the SW',
    })
  })

  it('follows the selected units', () => {
    expect(selectHero(state({ units: 'imperial' }))?.line).toBe(
      'Light rain, feels like 45°. Wind 8 mph from the SW',
    )
  })

  it('gives the rounded number in the chosen unit, for counting', () => {
    expect(selectHero(state({ units: 'imperial' }))?.tempValue).toBe(48)
  })

  it('is null with no data', () => {
    expect(selectHero(state({ data: null }))).toBeNull()
  })
})
