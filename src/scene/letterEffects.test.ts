import { describe, expect, it } from 'vitest'
import { contrastRatio, mix } from './color'
import {
  EDGE_LIGHT_ALPHA,
  EDGE_LIGHT_COLOR,
  FLASH_OVERLAY_OPACITY,
  letterLean,
  MOONLIGHT_ALPHA,
  MOONLIGHT_COLOR,
  SUN_SHADOW_ALPHA,
} from './letterEffects'
import { paletteFor } from './palettes'

describe('letterLean', () => {
  it('stays within ±4 degrees for any wind up to 120 km/h', () => {
    for (let wind = 0; wind <= 120; wind += 10) {
      for (const gust of [-1, -0.5, 0, 0.5, 1]) {
        for (let i = 0; i < 12; i++) {
          for (let t = 0; t < 20; t += 0.7) {
            expect(Math.abs(letterLean(gust, wind, i, t))).toBeLessThanOrEqual(4)
            expect(Math.abs(letterLean(gust, -wind, i, t))).toBeLessThanOrEqual(4)
          }
        }
      }
    }
  })

  it('is still with no wind', () => {
    for (let i = 0; i < 8; i++) expect(letterLean(1, 0, i, 3.1)).toBe(0)
  })

  it('leans each letter on its own', () => {
    expect(letterLean(1, 40, 0, 2)).not.toBeCloseTo(letterLean(1, 40, 1, 2), 2)
  })

  it('leans with the wind: the opposite way when it blows from the other side', () => {
    expect(letterLean(1, 40, 0, 2)).toBeCloseTo(-letterLean(1, -40, 0, 2))
  })

  it('leans further in a gust than in a lull, on average', () => {
    const avg = (gust: number) => {
      let sum = 0
      for (let i = 0; i < 10; i++)
        for (let t = 0; t < 10; t += 0.5) sum += letterLean(gust, 40, i, t)
      return sum
    }
    expect(avg(1)).toBeGreaterThan(avg(-1))
  })
})

// The overlay brightens text and background alike, the way a translucent white
// layer above both composites.
const flashed = (c: string) => mix(c, '#ffffff', FLASH_OVERLAY_OPACITY)

describe('lightning edge light', () => {
  for (const isDay of [true, false]) {
    const p = paletteFor('storm', isDay)
    for (const [name, bg] of Object.entries({
      skyTop: p.skyTop,
      skyBottom: p.skyBottom,
      cloud: p.cloud,
    })) {
      it(`keeps storm ${isDay ? 'day' : 'night'} hero ink at 3:1 at the peak of a strike, over ${name}`, () => {
        const lit = mix(bg, EDGE_LIGHT_COLOR, EDGE_LIGHT_ALPHA)
        expect(contrastRatio(flashed(p.ink), flashed(lit))).toBeGreaterThanOrEqual(3)
      })
    }
  }

  it('keeps the page flash below a full white-out', () => {
    expect(FLASH_OVERLAY_OPACITY).toBeLessThanOrEqual(0.2)
  })
})

describe('moonlight', () => {
  for (const kind of ['clear', 'partlyCloudy'] as const) {
    const p = paletteFor(kind, false)
    for (const [name, bg] of Object.entries({
      skyTop: p.skyTop,
      skyBottom: p.skyBottom,
      cloud: p.cloud,
    })) {
      it(`keeps ${kind} night hero ink at 3:1 inside the glow, over ${name}`, () => {
        expect(
          contrastRatio(p.ink, mix(bg, MOONLIGHT_COLOR, MOONLIGHT_ALPHA)),
        ).toBeGreaterThanOrEqual(3)
      })
    }
  }
})

describe('sun shadow', () => {
  for (const kind of ['clear', 'partlyCloudy'] as const) {
    const p = paletteFor(kind, true)
    it(`keeps ${kind} day hero ink at 3:1 where the shadow falls behind a letter`, () => {
      for (const bg of [p.skyTop, p.skyBottom, p.cloud]) {
        expect(contrastRatio(p.ink, mix(bg, p.ink, SUN_SHADOW_ALPHA))).toBeGreaterThanOrEqual(3)
      }
    })
  }
})
