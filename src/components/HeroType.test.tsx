import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import HeroType, { fitHeroFontSize } from './HeroType'

describe('HeroType', () => {
  it('splits the city into one glyph per letter with an accessible name', () => {
    const { container } = render(
      <HeroType city="Montréal" temp="−12°" line="Light snow" onLetters={() => {}} />,
    )
    const heading = screen.getByRole('heading', { name: 'Montréal' })
    expect(heading).toHaveAttribute('aria-label', 'Montréal')
    const glyphs = heading.querySelectorAll('.glyph')
    expect(glyphs).toHaveLength(8)
    glyphs.forEach((g) => {
      expect(g).toHaveAttribute('aria-hidden', 'true')
      expect(g.querySelector('.glyph-inner')).not.toBeNull()
    })
    expect(container).toHaveTextContent('Light snow')
  })

  it('keeps the temperature readable and its glyphs hidden', () => {
    render(<HeroType city="Oslo" temp="−12°" line="" onLetters={() => {}} />)
    expect(screen.getByText('−12°', { selector: '.sr-only' })).toBeInTheDocument()
  })

  it('reports every glyph, city then temperature, to onLetters', () => {
    const onLetters = vi.fn()
    render(<HeroType city="São Paulo" temp="21°" line="" onLetters={onLetters} />)
    const els = onLetters.mock.calls.at(-1)![0] as HTMLElement[]
    expect(els).toHaveLength(8 + 3)
    expect(els.every((el) => el.classList.contains('glyph'))).toBe(true)
    expect(els.map((el) => el.textContent).join('')).toBe('SãoPaulo21°')
  })
})

describe('fitHeroFontSize', () => {
  it('fits an 8-letter name inside a 375 px viewport', () => {
    expect(fitHeroFontSize(8, 375)).toBeLessThanOrEqual(375 / (8 * 0.62))
  })

  it('scales longer names down', () => {
    expect(fitHeroFontSize(20, 1440)).toBeLessThan(fitHeroFontSize(8, 1440))
  })

  it('never exceeds 220 px', () => {
    expect(fitHeroFontSize(1, 4000)).toBe(220)
    expect(fitHeroFontSize(0, 1440)).toBe(220)
  })
})

describe('HeroType unmount', () => {
  it('tells the scene its letters are gone', () => {
    const onLetters = vi.fn()
    const { unmount } = render(<HeroType city="Oslo" temp="3°" line="" onLetters={onLetters} />)
    unmount()
    expect(onLetters).toHaveBeenLastCalledWith([], [])
  })
})

describe('HeroType text boxes', () => {
  it('reports the supporting line so effects can keep it readable', () => {
    const onLetters = vi.fn()
    render(<HeroType city="Oslo" temp="3°" line="Light snow" onLetters={onLetters} />)
    const boxes = onLetters.mock.calls.at(-1)![1] as HTMLElement[]
    expect(boxes).toHaveLength(1)
    expect(boxes[0]).toHaveTextContent('Light snow')
  })

  it('reports no boxes when there is no supporting line', () => {
    const onLetters = vi.fn()
    render(<HeroType city="Oslo" temp="3°" line="" onLetters={onLetters} />)
    expect(onLetters.mock.calls.at(-1)![1]).toEqual([])
  })
})
