import { beforeEach, describe, it, expect } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import store from '../app/store'
import { setUnits } from '../app/weatherSlice'
import UnitToggle from './UnitToggle'

beforeEach(() => {
  store.dispatch(setUnits('metric'))
})

describe('UnitToggle', () => {
  it('shows the active unit as pressed and persists a change', () => {
    render(
      <Provider store={store}>
        <UnitToggle />
      </Provider>,
    )
    expect(screen.getByRole('button', { name: '°C' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '°F' })).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(screen.getByRole('button', { name: '°F' }))
    expect(store.getState().weather.units).toBe('imperial')
    expect(localStorage.getItem('lw-units')).toBe('imperial')
    expect(screen.getByRole('button', { name: '°F' })).toHaveAttribute('aria-pressed', 'true')
  })
})
