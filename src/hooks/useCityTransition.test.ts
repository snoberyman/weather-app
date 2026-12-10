import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCityTransition } from './useCityTransition'
import type { HeroText } from '../app/selectors'
import type { SceneParams } from '../scene/types'

const hero = (city: string, tempValue = 10): HeroText => ({
  city,
  temp: `${tempValue}°`,
  tempValue,
  line: `${city} line`,
})
const params = (kind: SceneParams['kind']): SceneParams => ({
  kind,
  intensity: 'moderate',
  precip: kind === 'snow' ? 'snow' : kind === 'rain' ? 'rain' : 'none',
  isDay: true,
  windKph: 0,
  windDegree: 0,
  sunProgress: null,
})

// Stands in for the engine: a clear takes its full duration in timer time.
function fakeEngine() {
  return {
    clearWeather: vi.fn((ms = 500) => new Promise<void>((r) => setTimeout(r, ms))),
  }
}

type Props = { h: HeroText | null; p: SceneParams | null; reduced?: boolean }

function setup(engine = fakeEngine()) {
  const seen: { city?: string; kind?: string }[] = []
  const r = renderHook(
    ({ h, p, reduced = false }: Props) => {
      const out = useCityTransition(engine, h, p, reduced)
      seen.push({ city: out.hero?.city, kind: out.params?.kind })
      return out
    },
    { initialProps: { h: hero('Oslo'), p: params('snow') } as Props },
  )
  return { ...r, engine, seen }
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('useCityTransition', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows the first city at once, with nothing to clear', () => {
    const { result, engine } = setup()
    expect(result.current.hero?.city).toBe('Oslo')
    expect(result.current.label).toBe('Oslo')
    expect(result.current.params?.kind).toBe('snow')
    expect(engine.clearWeather).not.toHaveBeenCalled()
  })

  it('clears, swaps the letters, then brings the new weather, inside 1.5 s', async () => {
    const { result, rerender, engine } = setup()
    rerender({ h: hero('Lima'), p: params('rain') })
    // Readers hear the new city straight away; the old weather and name stay
    // on screen while it clears.
    expect(result.current.label).toBe('Lima')
    expect(result.current.hero?.city).toBe('Oslo')
    expect(result.current.params?.kind).toBe('snow')
    expect(engine.clearWeather).toHaveBeenCalledWith(500)

    await advance(500)
    expect(result.current.hero?.city).toBe('Lima')
    expect(result.current.params?.kind).toBe('snow')

    await advance(600)
    expect(result.current.params?.kind).toBe('rain')
  })

  it('lets the last of several quick searches win, never showing the ones in between', async () => {
    const { result, rerender, seen } = setup()
    rerender({ h: hero('Lima'), p: params('rain') })
    await advance(200)
    rerender({ h: hero('Cairo'), p: params('clear') })
    await advance(300)
    rerender({ h: hero('Quito'), p: params('fog') })
    await advance(1500)
    expect(result.current.label).toBe('Quito')
    expect(result.current.hero?.city).toBe('Quito')
    expect(result.current.params?.kind).toBe('fog')
    expect(seen.some((s) => s.city === 'Lima' || s.city === 'Cairo')).toBe(false)
    expect(seen.some((s) => s.kind === 'rain' || s.kind === 'clear')).toBe(false)
  })

  it('interrupts a run mid-swap and finishes on the newest city', async () => {
    const { result, rerender, seen } = setup()
    rerender({ h: hero('Lima'), p: params('rain') })
    await advance(700) // Lima's letters are landing
    rerender({ h: hero('Quito'), p: params('fog') })
    await advance(1500)
    expect(result.current.hero?.city).toBe('Quito')
    expect(result.current.params?.kind).toBe('fog')
    expect(seen.some((s) => s.kind === 'rain')).toBe(false)
  })

  it('updates the same city in place, without clearing (unit toggle, refresh)', () => {
    const { result, rerender, engine } = setup()
    rerender({ h: hero('Oslo', 50), p: params('snow') })
    expect(result.current.hero?.tempValue).toBe(50)
    expect(engine.clearWeather).not.toHaveBeenCalled()
  })

  it('picks up a unit change that arrives mid-run', async () => {
    const { result, rerender } = setup()
    rerender({ h: hero('Lima', 20), p: params('rain') })
    await advance(100)
    rerender({ h: hero('Lima', 68), p: params('rain') })
    await advance(1200)
    expect(result.current.hero?.tempValue).toBe(68)
  })

  it('cross-fades quickly under reduced motion', async () => {
    const engine = {
      clearWeather: vi.fn(() => Promise.resolve()),
    }
    const { result, rerender } = setup(engine)
    rerender({ h: hero('Lima'), p: params('rain'), reduced: true })
    await advance(0)
    expect(result.current.hero?.city).toBe('Lima')
    await advance(200)
    expect(result.current.params?.kind).toBe('rain')
  })
})
