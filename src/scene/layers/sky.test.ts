import { describe, it, expect, vi, afterEach } from 'vitest'
import { createSkyLayer, INK_STEP_S } from './sky'
import { paletteFor } from '../palettes'
import { ZERO_LEVELS } from '../levels'
import type { LayerContext } from '../engine'
import type { SceneKind } from '../types'

const ctx = (kind: SceneKind): LayerContext => ({
  width: 100,
  height: 100,
  time: 0,
  params: {
    kind,
    intensity: 'moderate',
    precip: 'none',
    isDay: true,
    windKph: 0,
    windDegree: 0,
    sunProgress: null,
  },
  levels: ZERO_LEVELS,
  mask: null,
  budget: 0,
  reducedMotion: false,
})

afterEach(() => vi.restoreAllMocks())

describe('sky layer ink', () => {
  it('writes the root colours about ten times a second during a fade, then the exact final colour', () => {
    const sky = createSkyLayer()
    sky.update(0.016, ctx('clear'))
    const set = vi.spyOn(document.documentElement.style, 'setProperty')
    // 2 s of 60 fps frames: the whole 1.8 s fade to the storm palette.
    for (let i = 0; i < 120; i++) sky.update(1 / 60, ctx('storm'))
    const inkWrites = set.mock.calls.filter(([name]) => name === '--ink').length
    expect(inkWrites).toBeGreaterThan(5)
    expect(inkWrites).toBeLessThanOrEqual(Math.ceil(2 / INK_STEP_S) + 1)
    expect(document.documentElement.style.getPropertyValue('--ink')).toBe(
      paletteFor('storm', true).ink,
    )
    sky.clear?.()
  })
})
