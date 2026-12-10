import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { blurWrapX, createTileSet, driftDirection, driftSpeed, posterise } from './noise'

describe('posterise', () => {
  const steps: [number, number][] = [
    [0.5, 0.5],
    [0.6, 1],
  ]

  it('maps values onto flat steps', () => {
    expect(posterise(0.2, steps)).toBeCloseTo(0, 5)
    expect(posterise(0.55, steps)).toBeCloseTo(0.5, 5)
    expect(posterise(0.9, steps)).toBeCloseTo(1, 5)
  })

  it('ramps briefly across a step edge to anti-alias it', () => {
    const a = posterise(0.5, steps)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(0.5)
  })
})

describe('drift', () => {
  it('follows the brief: 4 px/s plus 2.2 per km/h', () => {
    expect(driftSpeed(0)).toBe(4)
    expect(driftSpeed(10)).toBe(26)
  })

  it('moves clouds away from where the wind comes from', () => {
    expect(driftDirection(270)).toBe(1) // westerly wind blows east
    expect(driftDirection(90)).toBe(-1) // easterly wind blows west
    expect(driftDirection(0)).toBe(1)
  })
})

describe('blurWrapX', () => {
  it('averages neighbours and wraps across the left and right edges', () => {
    // 4×1 row with a spike on the far left; radius 1 spreads it to both
    // horizontal neighbours, including the one across the seam.
    const out = blurWrapX(new Float32Array([3, 0, 0, 0]), 4, 1, 1)
    expect(Array.from(out)).toEqual([1, 1, 0, 1])
  })

  it('clamps at the top and bottom instead of wrapping', () => {
    // 1×3 column; the edge rows reuse themselves rather than the far side.
    const out = blurWrapX(new Float32Array([3, 0, 0]), 1, 3, 1)
    expect(out[0]).toBeCloseTo(2)
    expect(out[2]).toBeCloseTo(0)
  })

  it('keeps a flat field flat', () => {
    const out = blurWrapX(new Float32Array(12).fill(0.5), 4, 3, 2)
    expect(Array.from(out).every((v) => Math.abs(v - 0.5) < 1e-6)).toBe(true)
  })
})

describe('createTileSet', () => {
  const spec = {
    width: 4,
    height: 4,
    freqX: 0.01,
    freqY: 0.01,
    octaves: 1,
    seed: 1,
    shape: () => 1,
  }
  let idle: (() => void)[] = []
  let decodes = 0
  const flushIdle = async () => {
    for (let i = 0; i < 10; i++) {
      const due = idle
      idle = []
      due.forEach((cb) => cb())
      await new Promise((r) => setTimeout(r, 0))
    }
  }

  beforeEach(() => {
    idle = []
    decodes = 0
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => idle.push(cb))
    // decode() fails, so each build ends early with no tile; what matters
    // here is when and whether a build starts.
    vi.stubGlobal(
      'Image',
      class {
        src = ''
        decode() {
          decodes++
          return Promise.reject(new Error('no decoder in tests'))
        }
      },
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('does no work until load() is called', async () => {
    createTileSet([spec, spec])
    await flushIdle()
    expect(decodes).toBe(0)
  })

  it('builds tiles in idle time, not during load()', async () => {
    const set = createTileSet([spec, spec])
    set.load()
    set.load()
    expect(decodes).toBe(0)
    await flushIdle()
    expect(decodes).toBe(2)
  })

  it('builds nothing once disposed', async () => {
    const set = createTileSet([spec, spec])
    set.load()
    set.dispose()
    await flushIdle()
    expect(decodes).toBe(0)
  })
})
