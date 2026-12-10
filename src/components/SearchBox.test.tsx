import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import weatherReducer from '../app/weatherSlice'
import SearchBox from './SearchBox'
import * as service from '../services/weatherService'

vi.mock('../services/weatherService', async (orig) => ({
  ...(await orig<typeof service>()),
  searchCities: vi.fn(),
  fetchWeatherData: vi.fn(),
}))

const searchCities = vi.mocked(service.searchCities)
const fetchWeatherData = vi.mocked(service.fetchWeatherData)

const VAN = [
  { id: 11, name: 'Vancouver', region: 'British Columbia', country: 'Canada' },
  { id: 12, name: 'Vancouver', region: 'Washington', country: 'United States' },
]

function setup() {
  const store = configureStore({ reducer: { weather: weatherReducer } })
  render(
    <Provider store={store}>
      <SearchBox />
    </Provider>,
  )
  return { store, input: screen.getByRole('combobox') }
}

const type = (input: HTMLElement, value: string) =>
  fireEvent.change(input, { target: { value } })
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  searchCities.mockReset().mockResolvedValue(VAN)
  fetchWeatherData.mockReset()
})
afterEach(() => vi.useRealTimers())

describe('SearchBox', () => {
  it('waits for two characters and 250 ms before searching', async () => {
    const { input } = setup()
    type(input, 'v')
    await tick(400)
    expect(searchCities).not.toHaveBeenCalled()
    type(input, 'va')
    await tick(200)
    expect(searchCities).not.toHaveBeenCalled()
    await tick(60)
    expect(searchCities).toHaveBeenCalledTimes(1)
    expect(searchCities.mock.calls[0][0]).toBe('va')
  })

  it('lists suggestions and loads the keyboard-selected city by id', async () => {
    fetchWeatherData.mockResolvedValue({} as never)
    const { input } = setup()
    type(input, 'van')
    await tick(300)
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(input).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    const first = screen.getAllByRole('option')[0]
    expect(input).toHaveAttribute('aria-activedescendant', first.id)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(fetchWeatherData).toHaveBeenCalledWith('id:11')
    expect(screen.queryByRole('option')).toBeNull()
    expect(input).toHaveValue('Vancouver')
  })

  it('closes on Escape without loading anything', async () => {
    const { input } = setup()
    type(input, 'van')
    await tick(300)
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('option')).toBeNull()
    expect(fetchWeatherData).not.toHaveBeenCalled()
  })

  it('searches the typed text on Enter when nothing is highlighted', async () => {
    fetchWeatherData.mockResolvedValue({} as never)
    const { input } = setup()
    type(input, 'Oslo')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(fetchWeatherData).toHaveBeenCalledWith('Oslo')
  })

  it('shows the not-found copy for a misspelt city', async () => {
    fetchWeatherData.mockRejectedValue(new service.WeatherError('x', 400, 'Vancuver'))
    const { input } = setup()
    type(input, 'Vancuver')
    fireEvent.keyDown(input, { key: 'Enter' })
    await tick(0)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(
      'We couldn\'t find "Vancuver". Check the spelling or try a nearby city.',
    )
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('offers Try again on a network failure and repeats the last query', async () => {
    fetchWeatherData.mockRejectedValue(new service.WeatherError('x', null, 'Oslo'))
    const { input } = setup()
    type(input, 'Oslo')
    fireEvent.keyDown(input, { key: 'Enter' })
    await tick(0)
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Couldn't reach the weather service. Check your connection and try again.",
    )
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(fetchWeatherData).toHaveBeenCalledTimes(2)
    expect(fetchWeatherData).toHaveBeenLastCalledWith('Oslo')
  })

  it('searches again after picking a city whose name equals the typed text', async () => {
    fetchWeatherData.mockResolvedValue({} as never)
    searchCities.mockResolvedValue([{ id: 5, name: 'Oslo', region: '', country: 'Norway' }])
    const { input } = setup()
    type(input, 'Oslo')
    await tick(300)
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })
    await tick(300)
    searchCities.mockClear()
    type(input, 'Oslo2')
    await tick(300)
    expect(searchCities).toHaveBeenCalledTimes(1)
    expect(searchCities.mock.calls[0][0]).toBe('Oslo2')
  })

  it('ignores a suggestions answer that arrives after a pick', async () => {
    fetchWeatherData.mockResolvedValue({} as never)
    const { input } = setup()
    type(input, 'van')
    await tick(300)
    // The next query's answer is held back until after the pick.
    let answer!: (rows: typeof VAN) => void
    let signal: AbortSignal | undefined
    searchCities.mockImplementationOnce((_q, s) => {
      signal = s
      return new Promise((resolve) => (answer = resolve))
    })
    type(input, 'vanc')
    await tick(300)
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(signal?.aborted).toBe(true)
    await act(async () => answer(VAN))
    expect(screen.queryByRole('option')).toBeNull()
    expect(input).toHaveAttribute('aria-expanded', 'false')
  })
})
