import { describe, it, expect } from 'vitest'
import { maskFromAlpha, type TextMask } from '../textMask'
import { ZERO_LEVELS } from '../levels'
import type { LayerContext } from '../engine'
import type { SceneParams } from '../types'
import { MELT_SECONDS, MELT_THRESHOLD, createSnowLayer, makeFlake, pileAlpha, stepFlake } from './snow'

// 100×100 one-pixel cells with a solid 10×10 block at (50, 50).
function blockMask() {
  const alpha = new Uint8ClampedArray(100 * 100)
  for (let y = 50; y < 60; y++) for (let x = 50; x < 60; x++) alpha[y * 100 + x] = 255
  return maskFromAlpha(alpha, 100, 100, 1)
}

// A slab across the whole width, so every near flake eventually lands on it.
function slabMask() {
  const alpha = new Uint8ClampedArray(300 * 200)
  for (let y = 150; y < 160; y++) for (let x = 0; x < 300; x++) alpha[y * 300 + x] = 255
  return maskFromAlpha(alpha, 300, 200, 1)
}

const SNOW: SceneParams = {
  kind: 'snow',
  intensity: 'heavy',
  precip: 'snow',
  isDay: true,
  windKph: 0,
  windDegree: 0,
  sunProgress: null,
}

const ctx = (mask: TextMask, snow: number): LayerContext => ({
  width: 300,
  height: 200,
  time: 0,
  params: SNOW,
  levels: { ...ZERO_LEVELS, snow },
  mask,
  budget: 400,
  reducedMotion: false,
})

function fallUntilDone(f: ReturnType<typeof makeFlake>, mask: TextMask | null) {
  for (let i = 0; i < 2000; i++) {
    const r = stepFlake(f, 1 / 60, 0, mask)
    if (r !== 'falling') return r
  }
  return 'falling'
}

describe('stepFlake', () => {
  it('settles on top of a solid block', () => {
    const f = makeFlake({ x: 55, y: 10, depth: 1, floor: 100 })
    expect(fallUntilDone(f, blockMask())).toBe('settled')
    expect(f.y).toBeGreaterThanOrEqual(48)
    expect(f.y).toBeLessThan(50)
  })

  it('falls past the block and leaves at the bottom', () => {
    const f = makeFlake({ x: 5, y: 10, depth: 1, floor: 100 })
    expect(fallUntilDone(f, blockMask())).toBe('gone')
    expect(f.y).toBeGreaterThan(100)
  })

  it('lets far flakes pass behind the letters', () => {
    const f = makeFlake({ x: 55, y: 10, depth: 0.3, floor: 100 })
    expect(fallUntilDone(f, blockMask())).toBe('gone')
  })

  it('bounces a pellet once instead of settling', () => {
    const f = makeFlake({ x: 55, y: 30, depth: 1, floor: 100, pellet: true, fall: 300, vy: 300 })
    const mask = blockMask()
    let result = 'falling'
    for (let i = 0; i < 20 && !f.bounced; i++) result = stepFlake(f, 1 / 60, 0, mask)
    expect(result).toBe('falling')
    expect(f.bounced).toBe(true)
    expect(f.vy).toBeLessThan(0)
  })

  it('drifts with the wind', () => {
    const f = makeFlake({ x: 10, y: 0, depth: 1, floor: 1e6 })
    for (let i = 0; i < 60; i++) stepFlake(f, 1 / 60, 30, null)
    expect(f.x).toBeGreaterThan(10)
  })
})

describe('snow layer settle and melt cycle', () => {
  it('melts the pile after MELT_THRESHOLD settles and then resets the mask', () => {
    const mask = slabMask()
    const layer = createSnowLayer()
    const c = ctx(mask, 2)
    for (let i = 0; i < 5000 && layer.settled < MELT_THRESHOLD; i++) layer.update(1 / 30, c)
    expect(layer.settled).toBeGreaterThanOrEqual(MELT_THRESHOLD)
    expect(layer.melting).toBe(false)

    // Cells the settled flakes added above the slab.
    const marked: [number, number][] = []
    for (let y = 100; y < 150; y++)
      for (let x = 0; x < 300; x++) if (mask.isSolid(x + 0.5, y + 0.5)) marked.push([x + 0.5, y + 0.5])
    expect(marked.length).toBeGreaterThan(0)

    layer.update(1 / 30, c)
    expect(layer.melting).toBe(true)

    let elapsed = 1 / 30
    for (let i = 0; i < 200 && layer.melting; i++) {
      layer.update(1 / 30, c)
      elapsed += 1 / 30
    }
    expect(layer.melting).toBe(false)
    expect(elapsed).toBeCloseTo(MELT_SECONDS, 1)
    expect(MELT_SECONDS).toBe(2)
    expect(marked.every(([x, y]) => !mask.isSolid(x, y))).toBe(true)
    expect(mask.isSolid(10, 155)).toBe(true) // the letters themselves stay
    expect(layer.settled).toBe(0)
  })

  it('melts what has settled once the snow stops', () => {
    const mask = slabMask()
    const layer = createSnowLayer()
    for (let i = 0; i < 5000 && layer.settled < 5; i++) layer.update(1 / 30, ctx(mask, 2))
    layer.update(1 / 30, ctx(mask, 0))
    expect(layer.melting).toBe(true)
  })

  it('drops the pile when the mask is rebuilt', () => {
    const layer = createSnowLayer()
    const first = slabMask()
    for (let i = 0; i < 5000 && layer.settled < 5; i++) layer.update(1 / 30, ctx(first, 2))
    expect(layer.settled).toBeGreaterThanOrEqual(5)
    layer.update(0, ctx(slabMask(), 2))
    expect(layer.settled).toBe(0)
    expect(layer.melting).toBe(false)
  })
})

describe('pileAlpha', () => {
  it('shows a settled pile in full while snow is falling', () => {
    expect(pileAlpha(1, 0)).toBe(1)
    expect(pileAlpha(2, 0)).toBe(1)
  })

  it('fades the pile with the snow level when the weather clears', () => {
    expect(pileAlpha(0.25, 0)).toBeCloseTo(0.5)
    expect(pileAlpha(0, 0)).toBe(0)
  })

  it('follows the melt when that is further along', () => {
    expect(pileAlpha(1, 0.75)).toBeCloseTo(0.25)
    expect(pileAlpha(0.1, 0.5)).toBeCloseTo(0.2)
  })
})
