import { afterEach, describe, expect, it, vi } from 'vitest'
import { WeatherError, errorMessageFor, fetchWeatherData, searchCities } from './weatherService'

const okJson = (body: unknown) => ({ ok: true, status: 200, json: async () => body })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('errorMessageFor', () => {
  it('names the query for a not-found error', () => {
    expect(errorMessageFor(new WeatherError('x', 400, 'Vancuver'))).toBe(
      'We couldn\'t find "Vancuver". Check the spelling or try a nearby city.',
    )
  })
  it('uses the generic copy for an empty query, even with a 400', () => {
    expect(errorMessageFor(new WeatherError('x', 500, ''))).toBe(
      "Couldn't load the weather right now. Try again in a moment.",
    )
  })
  it('uses the generic copy for non-400 statuses on a typed query', () => {
    expect(errorMessageFor(new WeatherError('x', 503, 'Paris'))).toBe(
      "Couldn't load the weather right now. Try again in a moment.",
    )
  })
  it('uses the network copy when there was no response', () => {
    expect(errorMessageFor(new WeatherError('x', null, 'Vancouver'))).toBe(
      "Couldn't reach the weather service. Check your connection and try again.",
    )
  })
})

describe('fetchWeatherData', () => {
  it('posts an empty object when there is no query', async () => {
    const fetchMock = vi.fn().mockResolvedValue(okJson({ ok: 1 }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchWeatherData()
    expect(fetchMock.mock.calls[0][0]).toMatch(/fetchWeather$/)
    expect(fetchMock.mock.calls[0][1].body).toBe('{}')
  })

  it('throws a WeatherError carrying status and query on a non-ok response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: 'nope' }) }),
    )
    await expect(fetchWeatherData('zzz')).rejects.toMatchObject({ status: 400, query: 'zzz' })
  })

  it('throws a WeatherError with null status when the network fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const err = await fetchWeatherData('Paris').catch((e) => e)
    expect(err).toBeInstanceOf(WeatherError)
    expect(err.status).toBeNull()
  })
})

describe('searchCities', () => {
  it('posts the query and maps rows to suggestions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okJson([
        {
          id: 1,
          name: 'Vancouver',
          region: 'British Columbia',
          country: 'Canada',
          lat: 1,
          lon: 2,
          url: 'u',
        },
      ]),
    )
    vi.stubGlobal('fetch', fetchMock)
    const result = await searchCities('va')
    expect(fetchMock.mock.calls[0][0]).toMatch(/searchCities$/)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ query: 'va' })
    expect(result).toEqual([
      { id: 1, name: 'Vancouver', region: 'British Columbia', country: 'Canada' },
    ])
  })
})
