import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import HeroType, { fitHeroFontSize } from './HeroType'
import { ZERO_LEVELS } from '../scene/levels'
import type { FrameState } from '../scene/types'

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

describe('HeroType letter effects', () => {
  const frame = (over: Partial<FrameState> = {}): FrameState => ({
    time: 2,
    gust: 1,
    windKph: 40,
    flash: 0,
    sunProgress: 0.3,
    cloudShadowX: 0.25,
    isDay: true,
    levels: { ...ZERO_LEVELS, sun: 1 },
    ...over,
  })

  // A stand-in for SceneEngine.onFrame that lets the test drive frames.
  function frameSource() {
    let cb: ((f: FrameState) => void) | null = null
    const onFrame = vi.fn((next: (f: FrameState) => void) => {
      cb = next
      return () => {
        cb = null
      }
    })
    return { onFrame, emit: (f: FrameState) => act(() => cb?.(f)) }
  }

  function mockReducedMotion(on: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: on && query.includes('reduce'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  }

  afterEach(() => vi.unstubAllGlobals())

  const leans = (container: HTMLElement) =>
    Array.from(container.querySelectorAll<HTMLElement>('.glyph-inner')).map((el) =>
      el.style.getPropertyValue('--lean'),
    )

  it('leans the letters in a gust', () => {
    mockReducedMotion(false)
    const { onFrame, emit } = frameSource()
    const { container } = render(
      <HeroType city="Oslo" temp="3°" line="" onLetters={() => {}} onFrame={onFrame} />,
    )
    emit(frame())
    const values = leans(container)
    expect(values).toHaveLength(6)
    expect(values.some((v) => parseFloat(v) !== 0)).toBe(true)
    expect(values.every((v) => v.endsWith('deg'))).toBe(true)
  })

  it('keeps the letters upright under reduced motion', () => {
    mockReducedMotion(true)
    const { onFrame, emit } = frameSource()
    const { container } = render(
      <HeroType city="Oslo" temp="3°" line="" onLetters={() => {}} onFrame={onFrame} />,
    )
    emit(frame())
    expect(leans(container).every((v) => v === '0deg')).toBe(true)
  })

  it('writes the sun shadow, flash and cloud sweep to the hero root', () => {
    mockReducedMotion(false)
    const { onFrame, emit } = frameSource()
    const { container } = render(
      <HeroType city="Oslo" temp="3°" line="" onLetters={() => {}} onFrame={onFrame} />,
    )
    emit(frame({ flash: 0.5, cloudShadowX: 0.25, sunProgress: 0 }))
    const root = container.querySelector<HTMLElement>('.hero-type')!
    expect(parseFloat(root.style.getPropertyValue('--shadow-x'))).toBeGreaterThan(0)
    expect(root.style.getPropertyValue('--shadow-x')).toMatch(/em$/)
    expect(root.style.getPropertyValue('--shadow-y')).toMatch(/em$/)
    expect(root.style.getPropertyValue('--shadow-blur')).toMatch(/em$/)
    expect(root.style.getPropertyValue('--flash')).toBe('0.5')
    expect(root.style.getPropertyValue('--cloud-x')).toBe('0.25')
  })

  it('never re-renders on a frame', () => {
    mockReducedMotion(false)
    const { onFrame, emit } = frameSource()
    const onLetters = vi.fn()
    render(<HeroType city="Oslo" temp="3°" line="" onLetters={onLetters} onFrame={onFrame} />)
    const calls = onLetters.mock.calls.length
    emit(frame())
    emit(frame({ time: 3 }))
    expect(onLetters.mock.calls.length).toBe(calls)
  })

  it('unsubscribes on unmount', () => {
    mockReducedMotion(false)
    const off = vi.fn()
    const onFrame = vi.fn(() => off)
    const { unmount } = render(
      <HeroType city="Oslo" temp="3°" line="" onLetters={() => {}} onFrame={onFrame} />,
    )
    unmount()
    expect(off).toHaveBeenCalled()
  })
})

describe('HeroType city change', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const ghost = (container: HTMLElement) => container.querySelector('.hero-ghost')
  const cityText = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('.hero-city .glyph'))
      .map((g) => g.textContent)
      .join('')

  it('keeps an accessible name equal to the new city through and after the sequence', () => {
    const { rerender, container } = render(
      <HeroType city="Oslo" temp="3°" line="" onLetters={() => {}} />,
    )
    rerender(<HeroType city="Lima" temp="19°" line="" onLetters={() => {}} />)
    expect(screen.getAllByRole('heading')).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Lima' })).toBeInTheDocument()
    // The outgoing letters stay on screen while they drop, hidden from readers.
    expect(ghost(container)).toHaveAttribute('aria-hidden', 'true')
    expect(ghost(container)).toHaveTextContent('Oslo')

    act(() => vi.advanceTimersByTime(1500))
    expect(ghost(container)).toBeNull()
    expect(screen.getAllByRole('heading')).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Lima' })).toBeInTheDocument()
    expect(cityText(container)).toBe('Lima')
  })

  it('announces the label it is given before the letters change', () => {
    render(<HeroType city="Oslo" label="Lima" temp="3°" line="" onLetters={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Lima' })).toBeInTheDocument()
  })

  it('staggers the incoming letters inside the 600 ms swap', () => {
    const { rerender, container } = render(
      <HeroType city="Oslo" temp="3°" line="" onLetters={() => {}} />,
    )
    rerender(<HeroType city="Reykjavík" temp="3°" line="" onLetters={() => {}} />)
    const delays = Array.from(container.querySelectorAll<HTMLElement>('.hero-city .glyph-in')).map(
      (el) => parseFloat(el.style.animationDelay),
    )
    expect(delays).toHaveLength(9)
    expect(delays[0]).toBe(0)
    expect(Math.max(...delays)).toBeLessThanOrEqual(350)
  })

  it('withholds the letters from the scene until the swap has landed', () => {
    const onLetters = vi.fn()
    const { rerender } = render(<HeroType city="Oslo" temp="3°" line="" onLetters={onLetters} />)
    rerender(<HeroType city="Lima" temp="3°" line="" onLetters={onLetters} />)
    expect(onLetters).toHaveBeenLastCalledWith([], [])
    act(() => vi.advanceTimersByTime(600))
    const els = onLetters.mock.calls.at(-1)![0] as HTMLElement[]
    expect(els.map((el) => el.textContent).join('')).toBe('Lima3°')
  })

  it('cross-fades in 200 ms under reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    const { rerender, container } = render(
      <HeroType city="Oslo" temp="3°" line="" onLetters={() => {}} />,
    )
    rerender(<HeroType city="Lima" temp="3°" line="" onLetters={() => {}} />)
    expect(container.querySelector('.hero-city .glyph-fade-in')).not.toBeNull()
    expect(container.querySelector('.hero-city .glyph-in')).toBeNull()
    act(() => vi.advanceTimersByTime(200))
    expect(ghost(container)).toBeNull()
  })
})

describe('HeroType temperature', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const tempGlyphs = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('.hero-temp .glyph'))
      .map((g) => g.textContent)
      .join('')

  it('counts the visible digits while readers get the new value at once', () => {
    const { rerender, container } = render(
      <HeroType city="Oslo" temp="3°" tempValue={3} line="" onLetters={() => {}} />,
    )
    rerender(<HeroType city="Oslo" temp="37°" tempValue={37} line="" onLetters={() => {}} />)
    expect(screen.getByText('37°', { selector: '.sr-only' })).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(300))
    const mid = tempGlyphs(container)
    expect(mid).not.toBe('37°')
    expect(mid).not.toBe('3°')
    act(() => vi.advanceTimersByTime(500))
    expect(tempGlyphs(container)).toBe('37°')
  })

  it('counts below zero with a real minus sign', () => {
    const { rerender, container } = render(
      <HeroType city="Oslo" temp="2°" tempValue={2} line="" onLetters={() => {}} />,
    )
    rerender(<HeroType city="Oslo" temp="−4°" tempValue={-4} line="" onLetters={() => {}} />)
    act(() => vi.advanceTimersByTime(800))
    expect(tempGlyphs(container)).toBe('−4°')
  })

  it('reports the temperature glyphs to the scene once the count settles', () => {
    const onLetters = vi.fn()
    const { rerender } = render(
      <HeroType city="Oslo" temp="3°" tempValue={3} line="" onLetters={onLetters} />,
    )
    rerender(<HeroType city="Oslo" temp="48°" tempValue={48} line="" onLetters={onLetters} />)
    const during = onLetters.mock.calls.length
    act(() => vi.advanceTimersByTime(300))
    expect(onLetters.mock.calls.length).toBe(during)
    act(() => vi.advanceTimersByTime(500))
    const els = onLetters.mock.calls.at(-1)![0] as HTMLElement[]
    expect(els.map((el) => el.textContent).join('')).toBe('Oslo48°')
  })
})
