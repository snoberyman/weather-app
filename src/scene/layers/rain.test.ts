import { describe, it, expect } from 'vitest'
import { maskFromAlpha } from '../textMask'
import { makeBead, makeDrop, stepBead, stepDrop } from './rain'
import { sweepHit } from './collide'

// 100×100 one-pixel cells with a solid 10×10 block at (50, 50).
function blockMask() {
  const alpha = new Uint8ClampedArray(100 * 100)
  for (let y = 50; y < 60; y++) for (let x = 50; x < 60; x++) alpha[y * 100 + x] = 255
  return maskFromAlpha(alpha, 100, 100, 1)
}

describe('stepDrop', () => {
  it('splashes on top of the block', () => {
    const d = makeDrop({ x: 55, y: 0, depth: 1, speed: 900, floor: 100 })
    const mask = blockMask()
    let result = 'falling'
    for (let i = 0; i < 60 && result === 'falling'; i++) result = stepDrop(d, 1 / 60, 0, mask)
    expect(result).toBe('splash')
    expect(d.y).toBeCloseTo(50, 5)
  })

  it('does not skip a thin stroke when moving fast', () => {
    const alpha = new Uint8ClampedArray(100 * 100)
    for (let x = 0; x < 100; x++) alpha[50 * 100 + x] = 255 // one-pixel line at y = 50
    const d = makeDrop({ x: 20, y: 40, depth: 1, speed: 1200, floor: 100 })
    expect(stepDrop(d, 1 / 60, 0, maskFromAlpha(alpha, 100, 100, 1))).toBe('splash')
  })

  it('lets far drops fall behind the letters and leave at the bottom', () => {
    const d = makeDrop({ x: 55, y: 0, depth: 0.35, speed: 900, floor: 100 })
    const mask = blockMask()
    let result = 'falling'
    for (let i = 0; i < 60 && result === 'falling'; i++) result = stepDrop(d, 1 / 60, 0, mask)
    expect(result).toBe('gone')
  })

  it('slants with the wind', () => {
    const d = makeDrop({ x: 10, y: 0, depth: 1, speed: 100, floor: 1e6 })
    for (let i = 0; i < 60; i++) stepDrop(d, 1 / 60, 30, null)
    expect(d.x).toBeCloseTo(10 + 30 * 14, 3)
  })
})

describe('sweepHit', () => {
  it('ignores a path that enters a stroke from the side', () => {
    const mask = blockMask()
    expect(sweepHit(mask, 45, 55, 52, 56)).toBeNull()
  })

  it('ignores a path that starts inside a letter', () => {
    expect(sweepHit(blockMask(), 55, 52, 55, 58)).toBeNull()
  })
})

describe('stepBead', () => {
  it('runs down the side of the letter, then drips off the bottom', () => {
    const b = makeBead({ x: 49.5, y: 51, inward: 1, floor: 100 })
    const mask = blockMask()
    const path: number[] = []
    let result = 'running'
    for (let i = 0; i < 2000 && result === 'running'; i++) {
      result = stepBead(b, 1 / 60, mask)
      if (result === 'running') path.push(b.x)
    }
    expect(result).toBe('dripping')
    expect(path.length).toBeGreaterThan(5)
    expect(path.every((x) => x === 49.5)).toBe(true)
    expect(b.y).toBeGreaterThanOrEqual(59)
    for (let i = 0; i < 2000 && result === 'dripping'; i++) result = stepBead(b, 1 / 60, mask)
    expect(result).toBe('gone')
  })

  it('follows a letter that widens below', () => {
    // A step: 10 wide at rows 50–54, 14 wide (reaching x = 46) at rows 55–59.
    const alpha = new Uint8ClampedArray(100 * 100)
    for (let y = 50; y < 60; y++)
      for (let x = y < 55 ? 50 : 46; x < 60; x++) alpha[y * 100 + x] = 255
    const mask = maskFromAlpha(alpha, 100, 100, 1)
    const b = makeBead({ x: 49.5, y: 51, inward: 1, floor: 100 })
    for (let i = 0; i < 2000 && b.y < 57; i++) stepBead(b, 1 / 60, mask)
    expect(b.x).toBeLessThan(46)
    expect(mask.isSolid(b.x + 1, b.y)).toBe(true)
  })
})
