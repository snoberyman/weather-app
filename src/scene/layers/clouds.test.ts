import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createCloudsLayer } from './clouds'
import { ZERO_LEVELS } from '../levels'
import type { TileSet } from '../noise'
import type { LayerContext } from '../engine'

// A tile set the test fills by hand, standing in for idle-time rasterising.
function fakeTiles(): TileSet {
  const tiles: (CanvasImageSource | null)[] = [null, null, null]
  return {
    tiles,
    ready: new Promise(() => {}),
    get loaded() {
      return tiles.every(Boolean)
    },
    load: () => {},
    dispose: () => {},
  }
}

const ctx = (reducedMotion = false): LayerContext => ({
  width: 400,
  height: 800,
  time: 0,
  params: {
    kind: 'cloudy',
    intensity: 'moderate',
    precip: 'none',
    isDay: true,
    windKph: 0,
    windDegree: 0,
    sunProgress: null,
  },
  levels: { ...ZERO_LEVELS, clouds: 1 },
  mask: null,
  budget: 0,
  reducedMotion,
})

// Records the opacity each fill is drawn with.
let alphas: number[]
function backCanvas() {
  const back = {
    globalAlpha: 1,
    fillStyle: null as unknown,
    createPattern: () => ({ setTransform: () => {} }),
    fillRect: () => alphas.push(back.globalAlpha),
  }
  return back as unknown as CanvasRenderingContext2D
}

beforeEach(() => {
  alphas = []
  vi.stubGlobal('DOMMatrix', class {})
  // The tint canvas only needs to accept the drawing calls.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: () => {},
    fillRect: () => {},
  } as unknown as CanvasRenderingContext2D)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('cloud decks', () => {
  it('fade in when a tile arrives late instead of snapping in at full strength', () => {
    const set = fakeTiles()
    const layer = createCloudsLayer(set)
    const back = backCanvas()
    layer.update(1 / 60, ctx())
    layer.draw(back, back, ctx())
    expect(alphas).toEqual([]) // no tile yet, nothing drawn

    set.tiles[0] = document.createElement('canvas')
    layer.update(1 / 60, ctx())
    layer.draw(back, back, ctx())
    const first = alphas.at(-1)!
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThan(0.05)

    for (let i = 0; i < 120; i++) layer.update(1 / 60, ctx())
    layer.draw(back, back, ctx())
    expect(alphas.at(-1)).toBeCloseTo(0.5) // the far deck's full opacity
  })

  it('shows a tile at once in a still frame (reduced motion)', () => {
    const set = fakeTiles()
    const layer = createCloudsLayer(set)
    const back = backCanvas()
    set.tiles[0] = document.createElement('canvas')
    layer.update(0, ctx(true))
    layer.draw(back, back, ctx(true))
    expect(alphas.at(-1)).toBeCloseTo(0.5)
  })
})
