import { describe, it, expect } from 'vitest'
import { maskFromAlpha } from './textMask'

// 4×4 alpha grid with a single opaque pixel at (2, 1).
function onePixel() {
  const alpha = new Uint8ClampedArray(16)
  alpha[1 * 4 + 2] = 255
  return alpha
}

describe('maskFromAlpha', () => {
  it('marks opaque pixels solid', () => {
    const mask = maskFromAlpha(onePixel(), 4, 4, 1)
    expect(mask.isSolid(2, 1)).toBe(true)
    expect(mask.isSolid(0, 0)).toBe(false)
  })

  it('treats out-of-bounds points as empty', () => {
    const mask = maskFromAlpha(onePixel(), 4, 4, 1)
    expect(mask.isSolid(-1, 1)).toBe(false)
    expect(mask.isSolid(2, 4)).toBe(false)
    expect(mask.isSolid(99, 99)).toBe(false)
  })

  it('ignores faint alpha below the threshold', () => {
    const alpha = new Uint8ClampedArray(16)
    alpha[0] = 40
    expect(maskFromAlpha(alpha, 4, 4, 1).isSolid(0, 0)).toBe(false)
  })

  it('divides coordinates by the scale', () => {
    const mask = maskFromAlpha(onePixel(), 4, 4, 2)
    expect(mask.width).toBe(8)
    expect(mask.height).toBe(8)
    expect(mask.isSolid(4, 2)).toBe(true)
    expect(mask.isSolid(5, 3)).toBe(true)
    expect(mask.isSolid(2, 1)).toBe(false)
  })

  it('markSolid adds solid cells and reset restores the original', () => {
    const mask = maskFromAlpha(onePixel(), 4, 4, 1)
    mask.markSolid(0, 0, 1)
    expect(mask.isSolid(0, 0)).toBe(true)
    mask.reset()
    expect(mask.isSolid(0, 0)).toBe(false)
    expect(mask.isSolid(2, 1)).toBe(true)
  })

  it('topEdgeAt finds the first solid cell below a point', () => {
    const mask = maskFromAlpha(onePixel(), 4, 4, 1)
    expect(mask.topEdgeAt(2, 0)).toBe(1)
    expect(mask.topEdgeAt(2, 2)).toBeNull()
    expect(mask.topEdgeAt(0, 0)).toBeNull()
  })
})

describe('maskFromAlpha in document coordinates', () => {
  // Grid whose top-left cell sits at document (100, 500).
  const placed = () => maskFromAlpha(onePixel(), 4, 4, 1, { originX: 100, originY: 500 })

  it('looks up viewport points through the current scroll offset', () => {
    const mask = placed()
    expect(mask.isSolid(102, 501)).toBe(true)
    mask.setScroll(0, 300)
    expect(mask.isSolid(102, 501)).toBe(false)
    expect(mask.isSolid(102, 201)).toBe(true)
  })

  it('reports where the grid sits in the viewport', () => {
    const mask = placed()
    mask.setScroll(10, 300)
    expect(mask.left).toBe(90)
    expect(mask.top).toBe(200)
  })

  it('returns top edges and marks cells in viewport coordinates', () => {
    const mask = placed()
    mask.setScroll(0, 300)
    expect(mask.topEdgeAt(102, 150)).toBe(201)
    mask.markSolid(100.5, 200.5, 0.5)
    expect(mask.isSolid(100, 200)).toBe(true)
    mask.setScroll(0, 0)
    expect(mask.isSolid(100, 500)).toBe(true)
  })
})

describe('text boxes', () => {
  it('reports supporting-text boxes in viewport coordinates as the page scrolls', () => {
    const mask = maskFromAlpha(onePixel(), 4, 4, 1, {
      originX: 100,
      originY: 500,
      textBoxes: [{ x: 120, y: 560, width: 300, height: 20 }],
    })
    expect(mask.textBoxes).toEqual([{ x: 120, y: 560, width: 300, height: 20 }])
    mask.setScroll(0, 300)
    expect(mask.textBoxes).toEqual([{ x: 120, y: 260, width: 300, height: 20 }])
  })

  it('has none by default', () => {
    expect(maskFromAlpha(onePixel(), 4, 4, 1).textBoxes).toEqual([])
  })
})
