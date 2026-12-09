import { describe, it, expect } from 'vitest'
import { contrastRatio, mix } from './color'
import { FOG_MAX_ALPHA, PALETTE_FADE_S, createPaletteFade, paletteFor } from './palettes'
import { SCENE_KINDS } from './types'

describe('paletteFor', () => {
  it('covers every scene kind', () => {
    expect(SCENE_KINDS).toHaveLength(7)
  })

  for (const kind of SCENE_KINDS) {
    for (const isDay of [true, false]) {
      describe(`${kind} ${isDay ? 'day' : 'night'}`, () => {
        const p = paletteFor(kind, isDay)

        it('keeps hero ink at 4.5:1 against both sky colours', () => {
          expect(contrastRatio(p.ink, p.skyTop)).toBeGreaterThanOrEqual(4.5)
          expect(contrastRatio(p.ink, p.skyBottom)).toBeGreaterThanOrEqual(4.5)
        })

        it('keeps soft ink readable as body text', () => {
          expect(contrastRatio(p.inkSoft, p.skyTop)).toBeGreaterThanOrEqual(4.5)
          expect(contrastRatio(p.inkSoft, p.skyBottom)).toBeGreaterThanOrEqual(4.5)
        })

        it('keeps hero ink at 4.5:1 across the stepped sky bands', () => {
          expect(contrastRatio(p.ink, mix(p.skyTop, p.skyBottom, 0.5))).toBeGreaterThanOrEqual(4.5)
        })

        it('keeps hero ink at 3:1 over solid cloud', () => {
          expect(contrastRatio(p.ink, p.cloud)).toBeGreaterThanOrEqual(3)
        })

        it('keeps hero ink at 3:1 where fog is thickest', () => {
          const fogged = mix(p.skyBottom, p.mist, FOG_MAX_ALPHA)
          expect(contrastRatio(p.ink, fogged)).toBeGreaterThanOrEqual(3)
        })
      })
    }
  }

  it('gives each scene its own sky, day and night', () => {
    const skies = SCENE_KINDS.flatMap((k) =>
      [true, false].map((d) => `${paletteFor(k, d).skyTop}/${paletteFor(k, d).skyBottom}`),
    )
    expect(new Set(skies).size).toBe(14)
  })

  // Fog is only drawn in the fog scene, and the supporting line can sit inside
  // it, so there the soft ink must still meet the normal-text ratio.
  for (const isDay of [true, false]) {
    it(`keeps fog ${isDay ? 'day' : 'night'} soft ink at 4.5:1 through the thickest fog`, () => {
      const p = paletteFor('fog', isDay)
      const fogged = mix(p.skyBottom, p.mist, FOG_MAX_ALPHA)
      expect(contrastRatio(p.inkSoft, fogged)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(p.inkSoft, mix(p.skyTop, p.mist, FOG_MAX_ALPHA))).toBeGreaterThanOrEqual(4.5)
    })
  }

  it('caps fog below full opacity', () => {
    expect(FOG_MAX_ALPHA).toBeGreaterThan(0)
    expect(FOG_MAX_ALPHA).toBeLessThan(1)
  })
})

describe('createPaletteFade', () => {
  const clearDay = paletteFor('clear', true)
  const rainNight = paletteFor('rain', false)

  it('starts on the first scene without fading in', () => {
    const fade = createPaletteFade()
    expect(fade.update(0.016, 'clear', true, false)).toEqual(clearDay)
  })

  it('cross-fades to a new scene over PALETTE_FADE_S seconds', () => {
    const fade = createPaletteFade()
    fade.update(0.016, 'clear', true, false)
    const mid = fade.update(PALETTE_FADE_S / 2, 'rain', false, false)
    expect(mid.skyTop).not.toBe(clearDay.skyTop)
    expect(mid.skyTop).not.toBe(rainNight.skyTop)
    expect(fade.update(PALETTE_FADE_S / 2, 'rain', false, false)).toEqual(rainNight)
  })

  it('jumps straight to the new scene under reduced motion', () => {
    const fade = createPaletteFade()
    fade.update(0.016, 'clear', true, false)
    expect(fade.update(0, 'rain', false, true)).toEqual(rainNight)
  })

  it('restarts from the colours on screen when interrupted mid-fade', () => {
    const fade = createPaletteFade()
    fade.update(0.016, 'clear', true, false)
    const mid = fade.update(PALETTE_FADE_S / 2, 'rain', false, false)
    const back = fade.update(0, 'clear', true, false)
    expect(back.skyTop).toBe(mid.skyTop)
  })
})
