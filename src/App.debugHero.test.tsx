// The real HeroType is kept here (App.test.tsx mocks it): the loop this
// guards against ran through the hero's letters callback.
import { describe, it, expect, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import weatherReducer from './app/weatherSlice'
import App from './App'
import * as service from './services/weatherService'

vi.mock('./services/weatherService', async (orig) => ({
  ...(await orig<typeof service>()),
  fetchWeatherData: vi.fn(() => new Promise(() => {})),
}))
vi.mock('./components/WeatherScene', () => ({ default: () => null }))
vi.mock('./features/details/Details', () => ({ default: () => null }))

describe('mask debug hero (?debug=mask&city=…)', () => {
  it('renders the given name without an endless update loop', async () => {
    window.history.replaceState(null, '', '/?debug=mask&city=Montr%C3%A9al&temp=%E2%88%9212%C2%B0')
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const store = configureStore({ reducer: { weather: weatherReducer } })
      render(
        <Provider store={store}>
          <App />
        </Provider>,
      )
      // The loop runs through passive effects, so give it time to show.
      await act(() => new Promise((r) => setTimeout(r, 100)))
      const loops = errors.mock.calls.filter((c) => String(c[0]).includes('Maximum update depth'))
      expect(loops).toHaveLength(0)
    } finally {
      errors.mockRestore()
      window.history.replaceState(null, '', '/')
    }
  })
})
