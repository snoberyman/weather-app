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
vi.mock('./features/mainInput/mainInput', () => ({ default: () => null }))
vi.mock('./components/header/header', () => ({ default: () => null }))
vi.mock('./features/mainOutput/mainOutput', () => ({ default: () => null }))
vi.mock('./features/dayForecast/dayForecast', () => ({ default: () => null }))
vi.mock('./features/rainGraph/rainGraph', () => ({ default: () => null }))
vi.mock('./features/windGraph/windGraph', () => ({ default: () => null }))
vi.mock('./components/unitSelector/UnitSelector', () => ({ default: () => null }))
vi.mock('./components/footer/footer', () => ({ default: () => null }))

// jsdom has no FontFaceSet; App waits on document.fonts.ready.
Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() } })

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
