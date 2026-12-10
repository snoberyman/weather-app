import { describe, it, expect, vi } from 'vitest'
import { StrictMode } from 'react'
import { render } from '@testing-library/react'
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
vi.mock('./components/HeroType', () => ({ default: () => null }))
// The details render nothing until weather arrives, and this test never lets
// it arrive; mocking them keeps ApexCharts out of jsdom altogether.
vi.mock('./features/details/Details', () => ({ default: () => null }))

describe('first load', () => {
  it('requests the IP-based city once, even under StrictMode', () => {
    const store = configureStore({ reducer: { weather: weatherReducer } })
    render(
      <StrictMode>
        <Provider store={store}>
          <App />
        </Provider>
      </StrictMode>,
    )
    expect(service.fetchWeatherData).toHaveBeenCalledTimes(1)
    expect(service.fetchWeatherData).toHaveBeenCalledWith(undefined)
  })
})
