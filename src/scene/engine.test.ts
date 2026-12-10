import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createSceneEngine, type SceneEngine } from './engine'
import { buildTextMask } from './textMask'
import type { FrameState, SceneParams } from './types'

// jsdom cannot draw glyphs, so the builder is a stub the tests count calls to.
vi.mock('./textMask', () => ({ buildTextMask: vi.fn(() => null) }))

const RAIN: SceneParams = {
  kind: 'rain',
  intensity: 'moderate',
  precip: 'rain',
  isDay: true,
  windKph: 0,
  windDegree: 0,
  sunProgress: null,
}

// A hand-cranked animation loop: each pump() runs one frame `ms` later.
let queue: FrameRequestCallback[] = []
let now = 0
function pump(frames = 1, ms = 100) {
  for (let i = 0; i < frames; i++) {
    now += ms
    const due = queue
    queue = []
    for (const cb of due) cb(now)
  }
}

let hidden = false
function setHidden(on: boolean) {
  hidden = on
  document.dispatchEvent(new Event('visibilitychange'))
}

let engine: SceneEngine
let last: FrameState | null
beforeEach(() => {
  queue = []
  now = 0
  hidden = false
  last = null
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb))
  vi.stubGlobal('cancelAnimationFrame', () => (queue = []))
  engine = createSceneEngine(document.createElement('canvas'), document.createElement('canvas'), {
    reducedMotion: false,
    layers: [],
  })
  engine.onFrame((f) => (last = f))
  engine.setParams(RAIN)
  pump(150) // 15 s: rain has eased in
})

afterEach(() => {
  engine.destroy()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('clearWeather', () => {
  it('fades the levels to zero over its duration', async () => {
    const full = last!.levels.rain
    expect(full).toBeGreaterThan(0.9)
    const done = engine.clearWeather(500)
    pump(2)
    expect(last!.levels.rain).toBeCloseTo(full * 0.6, 1)
    pump(4)
    await done
    expect(last!.levels.rain).toBe(0)
  })

  it('keeps what is on screen when a clear is interrupted by new weather', async () => {
    const first = engine.clearWeather(500)
    pump(2)
    const mid = last!.levels.rain
    engine.setParams(RAIN)
    await first
    pump(1, 16)
    expect(last!.levels.rain).toBeGreaterThan(mid * 0.9)
  })

  it('keeps what is on screen when a clear is interrupted by another clear', async () => {
    const first = engine.clearWeather(500)
    pump(2)
    const mid = last!.levels.rain
    const second = engine.clearWeather(500)
    await first
    pump(1, 16)
    expect(last!.levels.rain).toBeGreaterThan(mid * 0.9)
    pump(6)
    await second
    expect(last!.levels.rain).toBe(0)
  })

  it('resolves at once when the weather is already clear', async () => {
    const first = engine.clearWeather(500)
    pump(6)
    await first
    const again = vi.fn()
    void engine.clearWeather(500).then(again)
    await Promise.resolve()
    expect(again).toHaveBeenCalled()
  })

  it('resolves when the tab is hidden mid-clear, without waiting for frames', async () => {
    const done = vi.fn()
    void engine.clearWeather(500).then(done)
    pump(1)
    setHidden(true)
    await Promise.resolve()
    expect(done).toHaveBeenCalled()
  })

  // Turning on reduced motion stops the loop, so a clear in flight would never
  // reach its end; the city change waiting on it must not stall.
  it('resolves and jumps to clear when reduced motion turns on mid-clear', async () => {
    const done = vi.fn()
    void engine.clearWeather(500).then(done)
    pump(1)
    engine.setReducedMotion(true)
    await Promise.resolve()
    expect(done).toHaveBeenCalled()
    expect(last!.levels.rain).toBe(0)
  })

  it('resolves immediately while the tab is hidden', async () => {
    setHidden(true)
    const done = vi.fn()
    void engine.clearWeather(500).then(done)
    await Promise.resolve()
    expect(done).toHaveBeenCalled()
  })
})

describe('createPerfLog', () => {
  it('reports frame rate, script time percentiles and tier once a second', async () => {
    const { createPerfLog } = await import('./engine')
    const lines: string[] = []
    const log = createPerfLog((m) => lines.push(m))
    for (let i = 0; i <= 60; i++) log.frame(i * (1000 / 60), i < 57 ? 2 : 10, 2)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/fps=60\.0 script p50=2\.00ms p95=10\.00ms tier=2/)
    log.tierDrop(2, 1)
    expect(lines[1]).toBe('[perf] tier drop 2 -> 1')
  })
})

describe('mask rebuilds', () => {
  // A glyph whose layout box the test controls.
  function glyph(rect: { left: number; top: number; width: number; height: number }) {
    const el = document.createElement('span')
    el.textContent = 'A'
    el.getBoundingClientRect = () =>
      ({
        ...rect,
        x: rect.left,
        y: rect.top,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
      }) as DOMRect
    return el
  }
  const builds = () => vi.mocked(buildTextMask).mock.calls.length

  beforeEach(() => vi.mocked(buildTextMask).mockClear())

  it('skips the rebuild when a resize leaves the canvas and the letters where they were', () => {
    engine.setLetters([glyph({ left: 100, top: 100, width: 40, height: 60 })])
    pump(1)
    expect(builds()).toBe(1)
    window.dispatchEvent(new Event('resize'))
    pump(1)
    expect(builds()).toBe(1)
  })

  it('rebuilds when a letter moves', () => {
    const rect = { left: 100, top: 100, width: 40, height: 60 }
    engine.setLetters([glyph(rect)])
    pump(1)
    rect.left = 120
    window.dispatchEvent(new Event('resize'))
    pump(1)
    expect(builds()).toBe(2)
  })

  it('rebuilds when the canvas changes size', () => {
    engine.setLetters([glyph({ left: 100, top: 100, width: 40, height: 60 })])
    pump(1)
    vi.stubGlobal('innerHeight', window.innerHeight + 80)
    window.dispatchEvent(new Event('resize'))
    pump(1)
    expect(builds()).toBe(2)
  })

  it('always rebuilds when asked to, e.g. once the web font has loaded', () => {
    engine.setLetters([glyph({ left: 100, top: 100, width: 40, height: 60 })])
    pump(1)
    engine.refreshMask()
    pump(1)
    expect(builds()).toBe(2)
  })
})
