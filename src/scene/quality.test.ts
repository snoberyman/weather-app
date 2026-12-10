import { describe, it, expect } from 'vitest'
import { canvasDpr, particleBudget, QualityMonitor } from './quality'

// Feeds `ms`-long frames back to back for `seconds`, returning the final tier.
function run(m: QualityMonitor, ms: number, seconds: number, start = 0) {
  let now = start
  while (now < start + seconds * 1000) {
    now += ms
    m.sample(ms, now)
  }
  return now
}

describe('QualityMonitor', () => {
  it('starts at full quality', () => {
    expect(new QualityMonitor().tier).toBe(2)
  })

  it('drops a tier after 2.1 s of 25 ms frames once warmed up', () => {
    const m = new QualityMonitor()
    run(m, 25, 5.1)
    expect(m.tier).toBe(1)
  })

  it('does not judge the warm-up: slow load frames cost no tier', () => {
    const m = new QualityMonitor()
    let now = run(m, 60, 2.9) // page load: ~17 fps
    now = run(m, 16, 2.5, now)
    expect(m.tier).toBe(2)
    run(m, 25, 2.1, now) // the scene itself is slow: that still counts
    expect(m.tier).toBe(1)
  })

  it('ignores a single 40 ms spike', () => {
    const m = new QualityMonitor()
    let now = run(m, 16, 4)
    now += 40
    m.sample(40, now)
    run(m, 16, 2, now)
    expect(m.tier).toBe(2)
  })

  it('keeps the tier at a steady 16 ms', () => {
    const m = new QualityMonitor()
    run(m, 16, 10)
    expect(m.tier).toBe(2)
  })

  it('never goes below tier 0', () => {
    const m = new QualityMonitor()
    run(m, 50, 30)
    expect(m.tier).toBe(0)
  })
})

describe('canvasDpr', () => {
  it('caps at 1.5', () => {
    expect(canvasDpr(3)).toBe(1.5)
    expect(canvasDpr(1)).toBe(1)
  })
})

describe('particleBudget', () => {
  it('is one particle per 1500 px² at full quality', () => {
    expect(particleBudget(1500 * 1000, 2)).toBe(1000)
  })

  it('shrinks with the tier', () => {
    expect(particleBudget(1500 * 1000, 1)).toBe(600)
    expect(particleBudget(1500 * 1000, 0)).toBe(350)
  })
})
