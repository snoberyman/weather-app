import { describe, it, expect } from 'vitest'
import { easeLevels, targetLevels, ZERO_LEVELS } from './levels'
import { mapCondition } from './conditions'
import type { Levels, SceneParams } from './types'

const params = (code: number, isDay = true): SceneParams => ({
  ...mapCondition(code),
  isDay,
  windKph: 10,
  windDegree: 90,
  sunProgress: isDay ? 0.5 : null,
})

const KEYS = Object.keys(ZERO_LEVELS) as (keyof Levels)[]

describe('targetLevels', () => {
  it('heavy rain is double rain under full cloud', () => {
    const l = targetLevels(params(1195))
    expect(l.rain).toBe(2)
    expect(l.clouds).toBe(1)
  })

  it('clear day shows the sun and no stars', () => {
    const l = targetLevels(params(1000, true))
    expect(l.sun).toBe(1)
    expect(l.stars).toBe(0)
  })

  it('clear night shows stars and no sun', () => {
    const l = targetLevels(params(1000, false))
    expect(l.stars).toBe(1)
    expect(l.sun).toBe(0)
  })

  it('fog is full fog', () => {
    expect(targetLevels(params(1135)).fog).toBe(1)
  })
})

describe('easeLevels', () => {
  const target = targetLevels(params(1195))

  it('does not move with dt = 0', () => {
    expect(easeLevels(ZERO_LEVELS, target, 0)).toEqual(ZERO_LEVELS)
  })

  it('reaches the target with a large dt', () => {
    expect(easeLevels(ZERO_LEVELS, target, 100)).toEqual(target)
  })

  it('never overshoots, going up or down', () => {
    let up = ZERO_LEVELS
    let down = target
    for (let i = 0; i < 200; i++) {
      up = easeLevels(up, target, 0.05)
      down = easeLevels(down, ZERO_LEVELS, 0.05)
      for (const k of KEYS) {
        expect(up[k]).toBeLessThanOrEqual(target[k])
        expect(up[k]).toBeGreaterThanOrEqual(0)
        expect(down[k]).toBeGreaterThanOrEqual(0)
        expect(down[k]).toBeLessThanOrEqual(target[k])
      }
    }
  })
})
