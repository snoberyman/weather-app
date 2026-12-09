import { beforeEach, describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import store from '../app/store'
import { clearPreview } from '../app/weatherSlice'
import PreviewMenu from './PreviewMenu'

beforeEach(() => {
  store.dispatch(clearPreview())
})

const setup = () => {
  const user = userEvent.setup()
  render(
    <Provider store={store}>
      <PreviewMenu />
    </Provider>,
  )
  return user
}

describe('PreviewMenu', () => {
  it('previews Snow at night and reports it on the button', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Preview other weather' }))
    await user.click(screen.getByRole('button', { name: 'Night' }))
    await user.click(screen.getByRole('button', { name: 'Snow' }))
    expect(store.getState().weather.preview).toEqual({ kind: 'snow', isDay: false })
    expect(screen.getByRole('button', { name: 'Previewing: Snow (night)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Snow' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('changes day or night on the previewed scene', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Preview other weather' }))
    await user.click(screen.getByRole('button', { name: 'Fog' }))
    await user.click(screen.getByRole('button', { name: 'Night' }))
    expect(store.getState().weather.preview).toEqual({ kind: 'fog', isDay: false })
  })

  it('returns to live weather', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Preview other weather' }))
    await user.click(screen.getByRole('button', { name: 'Rain' }))
    await user.click(screen.getByRole('button', { name: 'Back to live weather' }))
    expect(store.getState().weather.preview).toBeNull()
    expect(screen.getByRole('button', { name: 'Preview other weather' })).toBeInTheDocument()
  })

  it('closes on Escape and returns focus to the button', async () => {
    const user = setup()
    const toggle = screen.getByRole('button', { name: 'Preview other weather' })
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
  })

  it('closes when clicking outside', async () => {
    const user = setup()
    const toggle = screen.getByRole('button', { name: 'Preview other weather' })
    await user.click(toggle)
    await user.click(document.body)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('reaches every scene button by Tab', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Preview other weather' }))
    const names = ['Sunny', 'Partly cloudy', 'Cloudy', 'Fog', 'Rain', 'Snow', 'Thunderstorm']
    for (const n of names) {
      await user.tab()
      expect(screen.getByRole('button', { name: n })).toHaveFocus()
    }
  })
})
