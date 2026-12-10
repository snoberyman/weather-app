import { describe, it, expect } from 'vitest'
import { contrastRatio, mix } from './color'
import { easeLevels, ZERO_LEVELS } from './levels'
import {
  FOG_MAX_ALPHA,
  FOG_TEXT_ALPHA,
  PALETTE_FADE_S,
  createPaletteFade,
  paletteFor,
} from './palettes'

// Fog left over the text once another scene's palette has fully faded in:
// the fog level eases out with the engine's own easing.
const RESIDUAL_FOG =
  easeLevels({ ...ZERO_LEVELS, fog: 1 }, ZERO_LEVELS, PALETTE_FADE_S).fog * FOG_TEXT_ALPHA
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

        // Fog is drawn on the front canvas, over the letters, so the text is
        // fogged as much as what is behind it: both sides are blended with
        // mist before comparing. What sits behind may be open sky or solid
        // cloud. Over the hero text the fog layer thins itself to
        // FOG_TEXT_ALPHA; full fog only happens in the fog scene. Other
        // scenes see fog only while it eases out after a change of scene,
        // so they are checked at what is left once their palette is in.
        const fogOverText = kind === 'fog' ? FOG_TEXT_ALPHA : RESIDUAL_FOG
        const fog = (c: string) => mix(c, p.mist, fogOverText)
        const behind = { skyTop: p.skyTop, skyBottom: p.skyBottom, cloud: p.cloud }

        for (const [name, bg] of Object.entries(behind)) {
          it(`keeps hero ink at 3:1 under fog over ${name}`, () => {
            expect(contrastRatio(fog(p.ink), fog(bg))).toBeGreaterThanOrEqual(3)
          })

          it(`keeps soft ink at 4.5:1 under fog over ${name}`, () => {
            expect(contrastRatio(fog(p.inkSoft), fog(bg))).toBeGreaterThanOrEqual(4.5)
          })
        }

        it('keeps soft ink at 4.5:1 over solid cloud', () => {
          expect(contrastRatio(p.inkSoft, p.cloud)).toBeGreaterThanOrEqual(4.5)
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

  it('caps fog below full opacity, and thinner still over text', () => {
    expect(FOG_MAX_ALPHA).toBeGreaterThan(0)
    expect(FOG_MAX_ALPHA).toBeLessThan(1)
    expect(FOG_TEXT_ALPHA).toBeLessThan(FOG_MAX_ALPHA)
  })

  // A fog scene with no visible fog is not a fog scene: over open sky the
  // thickest mist must clearly lift the sky colour.
  for (const isDay of [true, false]) {
    it(`keeps fog ${isDay ? 'day' : 'night'} visible over open sky`, () => {
      const p = paletteFor('fog', isDay)
      for (const sky of [p.skyTop, p.skyBottom]) {
        expect(contrastRatio(mix(sky, p.mist, FOG_MAX_ALPHA), sky)).toBeGreaterThanOrEqual(1.4)
      }
    })
  }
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
