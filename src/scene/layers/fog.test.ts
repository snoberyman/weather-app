import { describe, it, expect } from 'vitest'
import { maskFromAlpha } from '../textMask'
import { FOG_MAX_ALPHA, FOG_TEXT_ALPHA } from '../palettes'
import { TEXT_THINNING, textStencil } from './fog'

// 20×20 one-pixel cells with a single solid cell at (10, 10).
function dotMask() {
  const alpha = new Uint8ClampedArray(400)
  alpha[10 * 20 + 10] = 255
  return maskFromAlpha(alpha, 20, 20, 1)
}

const at = (s: ReturnType<typeof textStencil>, x: number, y: number) => {
  const col = Math.floor((x - s.x) / s.cell)
  const row = Math.floor((y - s.y) / s.cell)
  return s.alpha[row * s.cols + col]
}

describe('fog thinning over text', () => {
  it('leaves exactly FOG_TEXT_ALPHA of the thickest fog over text', () => {
    expect(FOG_MAX_ALPHA * (1 - TEXT_THINNING)).toBeCloseTo(FOG_TEXT_ALPHA, 10)
  })
})

describe('textStencil', () => {
  it('fully covers solid glyph cells', () => {
    expect(at(textStencil(dotMask(), 2), 10.5, 10.5)).toBeCloseTo(1, 5)
  })

  it('fades to nothing away from the text', () => {
    const s = textStencil(dotMask(), 2)
    expect(at(s, s.x + 0.5, s.y + 0.5)).toBeCloseTo(0, 5)
  })

  it('fully covers supporting-text boxes, even outside the glyph grid', () => {
    const alpha = new Uint8ClampedArray(400)
    const mask = maskFromAlpha(alpha, 20, 20, 1, {
      textBoxes: [{ x: 40, y: 30, width: 30, height: 8 }],
    })
    const s = textStencil(mask, 2)
    expect(at(s, 41, 31)).toBeCloseTo(1, 5)
    expect(at(s, 69, 37)).toBeCloseTo(1, 5)
  })

  it('is placed relative to the mask, so it scrolls with the text', () => {
    const mask = dotMask()
    const before = textStencil(mask, 2)
    mask.setScroll(0, 50)
    const after = textStencil(mask, 2)
    expect(after.y).toBe(before.y - 50)
    expect(at(after, 10.5, -39.5)).toBeCloseTo(1, 5)
  })
})
