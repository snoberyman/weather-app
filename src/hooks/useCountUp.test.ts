import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCountUp } from './useCountUp'

describe('useCountUp', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('starts at the first target without counting', () => {
    const { result } = renderHook(() => useCountUp(12))
    expect(result.current).toBe(12)
  })

  it('counts in whole steps and reaches the new target at 700 ms', () => {
    const { result, rerender } = renderHook(({ t }) => useCountUp(t), { initialProps: { t: 0 } })
    rerender({ t: 30 })
    const seen: number[] = []
    for (let ms = 0; ms < 680; ms += 20) {
      act(() => vi.advanceTimersByTime(20))
      seen.push(result.current)
    }
    expect(seen.every(Number.isInteger)).toBe(true)
    expect(seen.some((v) => v > 0 && v < 30)).toBe(true)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1])
    act(() => vi.advanceTimersByTime(40))
    expect(result.current).toBe(30)
  })

  it('counts down through negative values', () => {
    const { result, rerender } = renderHook(({ t }) => useCountUp(t), { initialProps: { t: 5 } })
    rerender({ t: -12 })
    act(() => vi.advanceTimersByTime(720))
    expect(result.current).toBe(-12)
  })

  it('returns the target immediately when disabled', () => {
    const { result, rerender } = renderHook(({ t }) => useCountUp(t, 700, true), {
      initialProps: { t: 3 },
    })
    rerender({ t: 40 })
    expect(result.current).toBe(40)
  })

  it('carries on from the value on screen when the target changes mid-count', () => {
    const { result, rerender } = renderHook(({ t }) => useCountUp(t), { initialProps: { t: 0 } })
    rerender({ t: 100 })
    act(() => vi.advanceTimersByTime(300))
    const mid = result.current
    expect(mid).toBeGreaterThan(0)
    rerender({ t: 50 })
    act(() => vi.advanceTimersByTime(20))
    expect(Math.abs(result.current - mid)).toBeLessThan(25)
    act(() => vi.advanceTimersByTime(720))
    expect(result.current).toBe(50)
  })
})
