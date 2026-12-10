import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Footer from './Footer'

describe('Footer', () => {
  it('credits WeatherAPI and says the starting city is not saved', () => {
    render(<Footer />)
    expect(screen.getByRole('link', { name: 'WeatherAPI' })).toHaveAttribute(
      'href',
      'https://www.weatherapi.com/',
    )
    expect(
      screen.getByText("Your starting city is estimated from your connection and isn't saved."),
    ).toBeInTheDocument()
  })
})
