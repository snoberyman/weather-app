import { describe, it, expect } from 'vitest'
import { contrastRatio, mix, rgba } from './color'

describe('contrastRatio', () => {
  it('is 21 for black on white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
  })

  it('is symmetric and 1 for identical colours', () => {
    expect(contrastRatio('#336699', '#ffffff')).toBeCloseTo(contrastRatio('#ffffff', '#336699'), 10)
    expect(contrastRatio('#336699', '#336699')).toBeCloseTo(1, 10)
  })

  it('matches a known WCAG value', () => {
    // #767676 on white is the classic 4.54:1 grey.
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2)
  })
})

describe('mix', () => {
  it('blends halfway', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
  })

  it('returns the ends at 0 and 1', () => {
    expect(mix('#123456', '#abcdef', 0)).toBe('#123456')
    expect(mix('#123456', '#abcdef', 1)).toBe('#abcdef')
  })

  it('clamps t outside 0..1', () => {
    expect(mix('#000000', '#ffffff', 2)).toBe('#ffffff')
  })
})

describe('rgba', () => {
  it('formats a hex colour with alpha for canvas fills', () => {
    expect(rgba('#ff8000', 0.5)).toBe('rgba(255, 128, 0, 0.5)')
  })
})
